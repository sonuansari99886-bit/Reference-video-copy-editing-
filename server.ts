import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  analyzeAudioWaveformAndBeats,
  checkFfmpegCapabilities,
  CHUNKS_DIR,
  cleanupOldTempFiles,
  DB_DIR,
  detectScenesAndFrames,
  ensureDirectories,
  ensureMasterTutorialVideo,
  ensureSampleAssets,
  EXPORTS_DIR,
  extractDocumentText,
  extractThumbnail,
  getStorageQuotaInfo,
  probeMedia,
  renderProjectToMp4,
  resolveAssetPath,
  SAMPLES_DIR,
  UPLOADS_DIR,
} from './server/mediaEngine.ts';
import {
  analyzeReferenceWithGemini,
  buildHeuristicBlueprint,
  chatEditWithGemini,
  generateSpeechWithGemini,
  isGeminiConfigured,
  planAiEditCopyWithGemini,
  planDocumentaryWithGemini,
  suggestBrollWithGemini,
  transcribeAudioWithGemini,
} from './server/gemini.ts';
import { buildTimelineFromBlueprint } from './src/engine/timelineMath.ts';
import { buildLocalChatEditPatch } from './src/engine/projectOps.ts';
import { HINDI_TUTORIALS, type TutorialAvailability } from './src/engine/tutorials.ts';
import type {
  DocumentaryPlan,
  DownloadHistoryItem,
  EditingIntensity,
  ExportSettings,
  MediaAsset,
  MediaKind,
  Project,
  ProjectEditPatch,
  ReferenceBlueprint,
  RenderJobStatus,
  UploadHistoryItem,
} from './src/engine/types.ts';

ensureDirectories();
const TUTORIALS_DIR = path.resolve(process.cwd(), 'public', 'tutorials');
fs.mkdirSync(TUTORIALS_DIR, { recursive: true });
const tutorialDurationCache = new Map<string, { mtimeMs: number; durationSec: number }>();

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.set('trust proxy', 1);

let ffmpegCaps: { ffmpegAvailable: boolean; ffprobeAvailable: boolean; ffmpegVersion?: string } = {
  ffmpegAvailable: false,
  ffprobeAvailable: false,
};

// Lightweight JSON persistence store inside DB_DIR
const PROJECTS_DB_PATH = path.join(DB_DIR, 'projects.json');
const HISTORY_DB_PATH = path.join(DB_DIR, 'history.json');

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureDirectories();
  const tmp = `${filePath}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function recordUploadHistory(item: UploadHistoryItem): void {
  const hist = readJsonFile<{ uploads: UploadHistoryItem[]; downloads: DownloadHistoryItem[] }>(HISTORY_DB_PATH, {
    uploads: [],
    downloads: [],
  });
  hist.uploads = [item, ...hist.uploads.filter((u) => u.id !== item.id)].slice(0, 100);
  writeJsonAtomic(HISTORY_DB_PATH, hist);
}

function recordDownloadHistory(item: DownloadHistoryItem): void {
  const hist = readJsonFile<{ uploads: UploadHistoryItem[]; downloads: DownloadHistoryItem[] }>(HISTORY_DB_PATH, {
    uploads: [],
    downloads: [],
  });
  hist.downloads = [item, ...hist.downloads].slice(0, 100);
  writeJsonAtomic(HISTORY_DB_PATH, hist);
}

// Allow Capacitor Android WebView (https://localhost, capacitor://localhost) and web origins
app.use((req, res, next) => {
  const origin = req.headers.origin;
  res.setHeader('Access-Control-Allow-Origin', origin || '*');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Range');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Structured request logging for /api endpoints
app.use('/api', (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`[API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms)`);
  });
  next();
});

app.use(express.json({ limit: '25mb' }));

// Periodic temp cleanup
setInterval(() => cleanupOldTempFiles(), 30 * 60 * 1000).unref();

function inferKindFromNameAndMime(name: string, mime: string): MediaKind | null {
  const lower = name.toLowerCase();
  const m = (mime || '').toLowerCase();
  if (m.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi|m4v)$/.test(lower)) return 'video';
  if (m.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac|flac)$/.test(lower)) return 'audio';
  if (m.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif|bmp)$/.test(lower)) return 'image';
  if (/\.(ttf|otf|woff2|woff)$/.test(lower) || m.includes('font')) return 'font';
  if (/\.(txt|pdf|srt|vtt|md)$/.test(lower) || m === 'application/pdf' || m.startsWith('text/')) return 'document';
  return null;
}

async function buildAssetFromDiskFile(params: {
  filePath: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  source: MediaAsset['source'];
  uploadId?: string;
}): Promise<MediaAsset> {
  const { filePath, originalName, mimeType, sizeBytes, source, uploadId } = params;
  const filename = path.basename(filePath);
  const kind = inferKindFromNameAndMime(originalName, mimeType) || 'video';

  if (kind === 'font') {
    const fontFamilyName = path.basename(originalName, path.extname(originalName)).replace(/[^a-zA-Z0-9 _-]+/g, '').trim() || 'CustomFont';
    return {
      id: `font-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: originalName,
      kind: 'font',
      url: `/api/media/file/${filename}`,
      duration: 4,
      source,
      sizeBytes,
      mimeType: mimeType || 'font/ttf',
      fontFamilyName,
      uploadId,
      uploadedAt: new Date().toISOString(),
    };
  }

  if (kind === 'document') {
    const extractedText = extractDocumentText(filePath, originalName);
    return {
      id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: originalName,
      kind: 'document',
      url: `/api/media/file/${filename}`,
      duration: 5,
      source,
      sizeBytes,
      mimeType: mimeType || 'text/plain',
      extractedText,
      uploadId,
      uploadedAt: new Date().toISOString(),
    };
  }

  let duration = 5;
  let width = 1280;
  let height = 720;
  let fps = 30;
  let hasAudio = kind === 'audio';
  let thumbnailUrl: string | undefined;
  let waveform: number[] | undefined;
  let beats: number[] | undefined;

  if (kind === 'image') {
    const probe = await probeMedia(filePath).catch(() => null);
    if (probe) {
      width = probe.width;
      height = probe.height;
    }
    thumbnailUrl = `/api/media/file/${filename}`;
  } else {
    const probe = await probeMedia(filePath);
    duration = probe.duration;
    width = probe.width;
    height = probe.height;
    fps = probe.fps;
    hasAudio = probe.hasAudio;

    if (kind === 'video') {
      const thumbName = `${filename}.jpg`;
      const thumbPath = path.join(UPLOADS_DIR, thumbName);
      const created = await extractThumbnail(filePath, thumbPath, Math.min(0.5, duration / 3));
      if (created) thumbnailUrl = `/api/media/file/${thumbName}`;
    }

    if (hasAudio) {
      const audioStats = await analyzeAudioWaveformAndBeats(filePath);
      waveform = audioStats.waveform;
      beats = audioStats.beats;
    }
  }

  return {
    id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: originalName,
    kind,
    url: `/api/media/file/${filename}`,
    thumbnailUrl,
    duration,
    width,
    height,
    fps,
    hasAudio,
    waveform,
    beats,
    source,
    sizeBytes,
    mimeType,
    uploadId,
    uploadedAt: new Date().toISOString(),
  };
}

// Multer configuration for standard single-request uploads (also supports fonts and docs)
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDirectories();
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '') || '.bin';
    cb(null, `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const kind = inferKindFromNameAndMime(file.originalname, file.mimetype);
    if (!kind) {
      cb(new Error('Unsupported file format. Upload MP4, MOV, WebM, MP3, WAV, PNG, JPG, TTF/OTF, TXT, or PDF.'));
      return;
    }
    cb(null, true);
  },
});

// Render job tracking
const renderJobs = new Map<
  string,
  { status: RenderJobStatus; abortController: AbortController; outputPath: string; format: 'mp4' | 'mov'; projectName: string }
>();

const PUBLIC_SAMPLES_DIR = path.resolve(process.cwd(), 'public', 'samples');
const staticOpts = { fallthrough: true, redirect: false, index: false } as const;
app.use('/samples', express.static(PUBLIC_SAMPLES_DIR, staticOpts));
app.use('/api/media/file', express.static(UPLOADS_DIR, staticOpts));
app.use('/tutorials', express.static(TUTORIALS_DIR, staticOpts));

app.get('/api/tutorials/manifest', async (_req, res) => {
  try {
    const items: Record<string, TutorialAvailability> = {};
    let availableCount = 0;

    for (const lesson of HINDI_TUTORIALS) {
      const mp4Path = path.join(TUTORIALS_DIR, `${lesson.slug}.mp4`);
      const jpgPath = path.join(TUTORIALS_DIR, `${lesson.slug}.jpg`);
      const vttPath = path.join(TUTORIALS_DIR, `${lesson.slug}.vtt`);

      if (!fs.existsSync(mp4Path)) {
        items[lesson.id] = { available: false, durationSec: 0 };
        continue;
      }

      const stat = fs.statSync(mp4Path);
      if (stat.size < 2048) {
        items[lesson.id] = { available: false, durationSec: 0 };
        continue;
      }

      let durationSec = 0;
      const cached = tutorialDurationCache.get(lesson.slug);
      if (cached && cached.mtimeMs === stat.mtimeMs) {
        durationSec = cached.durationSec;
      } else {
        try {
          const probed = await probeMedia(mp4Path);
          durationSec = Math.round(probed.duration);
          tutorialDurationCache.set(lesson.slug, { mtimeMs: stat.mtimeMs, durationSec });
        } catch {
          items[lesson.id] = { available: false, durationSec: 0 };
          continue;
        }
      }

      availableCount += 1;
      items[lesson.id] = {
        available: true,
        durationSec,
        videoUrl: `/tutorials/${lesson.slug}.mp4`,
        posterUrl: fs.existsSync(jpgPath) ? `/tutorials/${lesson.slug}.jpg` : undefined,
        vttUrl: fs.existsSync(vttPath) ? `/tutorials/${lesson.slug}.vtt` : undefined,
      };
    }

    const masterTutorial = ffmpegCaps.ffmpegAvailable
      ? await ensureMasterTutorialVideo(TUTORIALS_DIR)
      : { available: false, durationSec: 0 };

    res.json({
      availableCount,
      totalCount: HINDI_TUTORIALS.length,
      items,
      masterTutorial,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to read tutorial manifest.',
    });
  }
});

app.get('/api/health', (_req, res) => {
  const pexelsConfigured = Boolean(process.env.PEXELS_API_KEY?.trim());
  const pixabayConfigured = Boolean(process.env.PIXABAY_API_KEY?.trim());
  const quota = getStorageQuotaInfo();
  res.json({
    ok: true,
    ffmpegAvailable: ffmpegCaps.ffmpegAvailable && ffmpegCaps.ffprobeAvailable,
    ffprobeAvailable: ffmpegCaps.ffprobeAvailable,
    ffmpegVersion: ffmpegCaps.ffmpegVersion || null,
    geminiConfigured: isGeminiConfigured(),
    pexelsConfigured,
    pixabayConfigured,
    stockConfigured: pexelsConfigured || pixabayConfigured,
    chunkedUploadsEnabled: true,
    storageQuotaBytes: quota.configuredCapBytes,
    storageUsedBytes: quota.usedBytes,
    uptimeSec: Math.round(process.uptime()),
  });
});

app.get('/api/storage/quota', (_req, res) => {
  const quota = getStorageQuotaInfo();
  const hist = readJsonFile<{ uploads: UploadHistoryItem[]; downloads: DownloadHistoryItem[] }>(HISTORY_DB_PATH, {
    uploads: [],
    downloads: [],
  });
  res.json({
    quota,
    uploadHistory: hist.uploads,
    downloadHistory: hist.downloads,
  });
});

// Resumable Chunked Upload Protocol
interface ChunkUploadMeta {
  uploadId: string;
  fileName: string;
  totalSize: number;
  mimeType: string;
  chunkSize: number;
  totalChunks: number;
  source: MediaAsset['source'];
  receivedChunks: number[];
  createdAt: string;
}

app.post('/api/uploads/init', (req, res) => {
  try {
    ensureDirectories();
    const {
      fileName,
      totalSize,
      mimeType = 'application/octet-stream',
      chunkSize = 4 * 1024 * 1024,
      source = 'upload',
    } = req.body as {
      fileName?: string;
      totalSize?: number;
      mimeType?: string;
      chunkSize?: number;
      source?: MediaAsset['source'];
    };

    if (!fileName || !totalSize || totalSize <= 0) {
      res.status(400).json({ error: 'fileName and positive totalSize are required.' });
      return;
    }

    const kind = inferKindFromNameAndMime(fileName, mimeType);
    if (!kind) {
      res.status(400).json({ error: 'Unsupported file format for upload.' });
      return;
    }

    const quota = getStorageQuotaInfo();
    if (totalSize > quota.availableBytes) {
      res.status(507).json({
        error: `Insufficient server storage quota (${Math.round(quota.availableBytes / (1024 * 1024))} MB remaining).`,
      });
      return;
    }

    const safeChunkSize = Math.max(256 * 1024, Math.min(16 * 1024 * 1024, Number(chunkSize) || 4 * 1024 * 1024));
    const totalChunks = Math.max(1, Math.ceil(totalSize / safeChunkSize));
    const uploadId = `upl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const sessionDir = path.join(CHUNKS_DIR, uploadId);
    fs.mkdirSync(sessionDir, { recursive: true });

    const meta: ChunkUploadMeta = {
      uploadId,
      fileName,
      totalSize,
      mimeType,
      chunkSize: safeChunkSize,
      totalChunks,
      source,
      receivedChunks: [],
      createdAt: new Date().toISOString(),
    };
    writeJsonAtomic(path.join(sessionDir, 'meta.json'), meta);
    res.json({ uploadId, chunkSize: safeChunkSize, totalChunks, receivedChunks: [] });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to initialize upload.' });
  }
});

app.get('/api/uploads/status/:uploadId', (req, res) => {
  const safeId = path.basename(req.params.uploadId);
  const metaPath = path.join(CHUNKS_DIR, safeId, 'meta.json');
  if (!fs.existsSync(metaPath)) {
    res.status(404).json({ error: 'Upload session not found.' });
    return;
  }
  const meta = readJsonFile<ChunkUploadMeta | null>(metaPath, null);
  if (!meta) {
    res.status(404).json({ error: 'Invalid upload metadata.' });
    return;
  }
  res.json(meta);
});

app.put(
  '/api/uploads/chunk/:uploadId/:chunkIndex',
  express.raw({ type: 'application/octet-stream', limit: '25mb' }),
  (req, res) => {
    try {
      const safeId = path.basename(req.params.uploadId);
      const chunkIndex = Number(req.params.chunkIndex);
      const sessionDir = path.join(CHUNKS_DIR, safeId);
      const metaPath = path.join(sessionDir, 'meta.json');

      if (!fs.existsSync(metaPath) || !Number.isInteger(chunkIndex) || chunkIndex < 0) {
        res.status(404).json({ error: 'Invalid upload session or chunk index.' });
        return;
      }

      const meta = readJsonFile<ChunkUploadMeta>(metaPath, null as unknown as ChunkUploadMeta);
      if (chunkIndex >= meta.totalChunks) {
        res.status(400).json({ error: 'Chunk index out of bounds.' });
        return;
      }

      const bodyBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
      const partPath = path.join(sessionDir, `part_${String(chunkIndex).padStart(6, '0')}`);
      fs.writeFileSync(partPath, bodyBuf);

      if (!meta.receivedChunks.includes(chunkIndex)) {
        meta.receivedChunks.push(chunkIndex);
        meta.receivedChunks.sort((a, b) => a - b);
        writeJsonAtomic(metaPath, meta);
      }

      res.json({
        uploadId: safeId,
        chunkIndex,
        receivedCount: meta.receivedChunks.length,
        totalChunks: meta.totalChunks,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Chunk write failed.' });
    }
  },
);

app.post('/api/uploads/complete/:uploadId', async (req, res) => {
  const safeId = path.basename(req.params.uploadId);
  const sessionDir = path.join(CHUNKS_DIR, safeId);
  const metaPath = path.join(sessionDir, 'meta.json');
  if (!fs.existsSync(metaPath)) {
    res.status(404).json({ error: 'Upload session not found.' });
    return;
  }

  const meta = readJsonFile<ChunkUploadMeta>(metaPath, null as unknown as ChunkUploadMeta);
  const ext = path.extname(meta.fileName).replace(/[^a-zA-Z0-9.]/g, '') || '.bin';
  const finalName = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`;
  const finalPath = path.join(UPLOADS_DIR, finalName);

  try {
    for (let i = 0; i < meta.totalChunks; i++) {
      const partPath = path.join(sessionDir, `part_${String(i).padStart(6, '0')}`);
      if (!fs.existsSync(partPath)) {
        res.status(400).json({ error: `Missing chunk ${i} of ${meta.totalChunks}. Resume upload first.` });
        return;
      }
    }

    // Stream chunks sequentially into final file so memory usage stays constant regardless of file size
    await new Promise<void>((resolve, reject) => {
      const out = fs.createWriteStream(finalPath);
      out.on('error', reject);
      out.on('finish', resolve);
      const appendNext = (idx: number) => {
        if (idx >= meta.totalChunks) {
          out.end();
          return;
        }
        const partPath = path.join(sessionDir, `part_${String(idx).padStart(6, '0')}`);
        const inp = fs.createReadStream(partPath);
        inp.on('error', reject);
        inp.on('end', () => appendNext(idx + 1));
        inp.pipe(out, { end: false });
      };
      appendNext(0);
    });

    const stat = fs.statSync(finalPath);
    const asset = await buildAssetFromDiskFile({
      filePath: finalPath,
      originalName: meta.fileName,
      mimeType: meta.mimeType,
      sizeBytes: stat.size,
      source: meta.source,
      uploadId: safeId,
    });

    recordUploadHistory({
      id: safeId,
      fileName: meta.fileName,
      kind: asset.kind,
      sizeBytes: stat.size,
      status: 'completed',
      uploadedAt: new Date().toISOString(),
      url: asset.url,
    });

    fs.rmSync(sessionDir, { recursive: true, force: true });
    res.json({ asset });
  } catch (err) {
    fs.rmSync(finalPath, { force: true });
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to assemble uploaded file.' });
  }
});

app.delete('/api/uploads/:uploadId', (req, res) => {
  const safeId = path.basename(req.params.uploadId);
  const sessionDir = path.join(CHUNKS_DIR, safeId);
  fs.rmSync(sessionDir, { recursive: true, force: true });
  res.json({ deleted: true });
});

// Server Project Persistence Endpoints
app.get('/api/projects', (_req, res) => {
  const projects = readJsonFile<Project[]>(PROJECTS_DB_PATH, []);
  res.json({ projects });
});

app.put('/api/projects/:id', (req, res) => {
  const project = req.body as Project;
  if (!project || !project.id || project.id !== req.params.id) {
    res.status(400).json({ error: 'Valid project payload matching ID is required.' });
    return;
  }
  const existing = readJsonFile<Project[]>(PROJECTS_DB_PATH, []);
  const next = [project, ...existing.filter((p) => p.id !== project.id)].slice(0, 60);
  writeJsonAtomic(PROJECTS_DB_PATH, next);
  res.json({ saved: true, updatedAt: project.updatedAt });
});

app.delete('/api/projects/:id', (req, res) => {
  const existing = readJsonFile<Project[]>(PROJECTS_DB_PATH, []);
  const next = existing.filter((p) => p.id !== req.params.id);
  writeJsonAtomic(PROJECTS_DB_PATH, next);
  res.json({ deleted: true });
});

app.get('/api/samples', async (_req, res) => {
  try {
    const samples = await ensureSampleAssets();
    res.json({ samples });
  } catch (err) {
    console.error('[API Error] GET /api/samples:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to prepare samples.' });
  }
});

app.use('/api/samples', express.static(SAMPLES_DIR, staticOpts));

app.post('/api/media/upload', (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Upload failed.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No media file provided.' });
      return;
    }

    const filePath = req.file.path;
    try {
      const asset = await buildAssetFromDiskFile({
        filePath,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        source: (req.body?.source as MediaAsset['source']) || 'upload',
      });

      recordUploadHistory({
        id: asset.id,
        fileName: asset.name,
        kind: asset.kind,
        sizeBytes: req.file.size,
        status: 'completed',
        uploadedAt: new Date().toISOString(),
        url: asset.url,
      });

      res.json({ asset });
    } catch (procErr) {
      fs.rmSync(filePath, { force: true });
      res.status(400).json({
        error:
          procErr instanceof Error
            ? `Unsupported or corrupted media file: ${procErr.message}`
            : 'Failed to inspect uploaded media.',
      });
    }
  });
});

app.delete('/api/media/file/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const full = path.join(UPLOADS_DIR, safeName);
  const thumb = path.join(UPLOADS_DIR, `${safeName}.jpg`);
  fs.rmSync(full, { force: true });
  fs.rmSync(thumb, { force: true });
  res.json({ deleted: true });
});

app.post('/api/analyze/reference', async (req, res) => {
  try {
    const { assetUrl, assetName, useAi = true } = req.body as {
      assetUrl?: string;
      assetName?: string;
      useAi?: boolean;
    };

    if (!assetUrl) {
      res.status(400).json({ error: 'Reference video URL is required.' });
      return;
    }

    if (!ffmpegCaps.ffmpegAvailable || !ffmpegCaps.ffprobeAvailable) {
      res.status(503).json({ error: 'FFmpeg/FFprobe binary is not available on this server.' });
      return;
    }

    const filePath = resolveAssetPath(assetUrl);
    if (!filePath) {
      res.status(404).json({ error: 'Reference video file not found on server. Please re-upload.' });
      return;
    }

    const probe = await probeMedia(filePath);
    const { sceneTimes, framesBase64 } = await detectScenesAndFrames(filePath, probe.duration);
    const audioStats = probe.hasAudio
      ? await analyzeAudioWaveformAndBeats(filePath)
      : { waveform: [], beats: [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0], bpm: 120 };

    let blueprint: ReferenceBlueprint;
    let warning: string | undefined;

    if (useAi && isGeminiConfigured() && framesBase64.length > 0) {
      try {
        blueprint = await analyzeReferenceWithGemini({
          videoName: assetName || path.basename(filePath),
          framesBase64,
          probe,
          sceneTimes,
          bpm: audioStats.bpm,
          beatPositions: audioStats.beats,
        });
      } catch (aiErr) {
        warning =
          aiErr instanceof Error
            ? `Gemini analysis fallback (${aiErr.message}). Using FFprobe signal metrics.`
            : 'Gemini analysis fallback. Using FFprobe signal metrics.';
        blueprint = buildHeuristicBlueprint({
          videoName: assetName || path.basename(filePath),
          probe,
          sceneTimes,
          bpm: audioStats.bpm,
          beatPositions: audioStats.beats,
        });
      }
    } else {
      if (useAi && !isGeminiConfigured()) {
        warning = 'GEMINI_API_KEY is not configured; using FFprobe scene and audio beat analysis.';
      }
      blueprint = buildHeuristicBlueprint({
        videoName: assetName || path.basename(filePath),
        probe,
        sceneTimes,
        bpm: audioStats.bpm,
        beatPositions: audioStats.beats,
      });
    }

    res.json({ blueprint, warning, signalMetrics: { sceneTimes, bpm: audioStats.bpm, probe } });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Reference analysis failed.',
    });
  }
});

app.post('/api/ai/assemble', async (req, res) => {
  try {
    const {
      blueprint,
      mainAssets,
      brollAssets,
      voiceAsset,
      musicAsset,
      scriptText = '',
      intensity = 'balanced',
      targetDuration,
    } = req.body as {
      blueprint: ReferenceBlueprint;
      mainAssets: MediaAsset[];
      brollAssets: MediaAsset[];
      voiceAsset?: MediaAsset;
      musicAsset?: MediaAsset;
      scriptText?: string;
      intensity?: EditingIntensity;
      targetDuration?: number;
    };

    if (!blueprint || (!mainAssets?.length && !brollAssets?.length)) {
      res.status(400).json({ error: 'Provide a reference blueprint and at least one media clip.' });
      return;
    }

    const aiCopy = await planAiEditCopyWithGemini({
      blueprintSummary: blueprint.summary,
      scriptText,
      intensity,
      clipNames: mainAssets.map((a) => a.name),
    });

    const enrichedBlueprint: ReferenceBlueprint = {
      ...blueprint,
      scenes: blueprint.scenes.map((sc, idx) => ({
        ...sc,
        textOverlaySuggested: aiCopy?.titles?.[idx] || sc.textOverlaySuggested,
      })),
    };

    const assembled = buildTimelineFromBlueprint({
      blueprint: enrichedBlueprint,
      mainAssets,
      brollAssets: brollAssets || [],
      voiceAsset,
      musicAsset,
      scriptText,
      intensity,
      targetDuration,
    });

    res.json({
      clips: assembled.clips,
      captions: assembled.captions,
      editingNote: aiCopy?.editingNote || 'Timeline assembled from reference pacing, beat markers, and color grade.',
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'AI timeline assembly failed.',
    });
  }
});

// Conversational AI Video Creator Endpoint
app.post('/api/ai/chat-edit', async (req, res) => {
  try {
    const { prompt, project, attachmentText = '', historyText = '' } = req.body as {
      prompt?: string;
      project?: Project;
      attachmentText?: string;
      historyText?: string;
    };

    if (!prompt?.trim() || !project) {
      res.status(400).json({ error: 'Prompt and active project are required.' });
      return;
    }

    const projectSummary = JSON.stringify({
      name: project.name,
      aspectRatio: project.aspectRatio,
      clipCount: project.clips.length,
      tracks: project.tracks.map((t) => t.name),
      captionCount: project.captions.length,
      hasBlueprint: Boolean(project.referenceBlueprint),
    });

    const aiResult = await chatEditWithGemini({
      prompt: prompt.trim(),
      projectSummary,
      attachmentText,
      historyText,
    });

    if (aiResult && Array.isArray(aiResult.operations) && aiResult.operations.length > 0) {
      const patch: ProjectEditPatch = {
        id: `patch-ai-${Date.now()}`,
        summary: aiResult.summary || 'AI Video Copilot Edit Plan',
        diffLines: aiResult.diffLines || ['Apply structured AI edit plan'],
        operations: aiResult.operations as ProjectEditPatch['operations'],
      };
      res.json({ reply: aiResult.reply, patch, source: 'gemini' });
      return;
    }

    const localFallback = buildLocalChatEditPatch(prompt.trim(), project, attachmentText);
    res.json({ ...localFallback, source: 'local-planner' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Chat edit planning failed.' });
  }
});

// AI Documentary Script & Timeline Planner
app.post('/api/ai/documentary', async (req, res) => {
  try {
    const {
      topic,
      templateId = 'history',
      sourceText = '',
      targetMinutes = 2,
      narratorVoice = 'Charon',
    } = req.body as {
      topic?: string;
      templateId?: DocumentaryPlan['templateId'];
      sourceText?: string;
      targetMinutes?: number;
      narratorVoice?: string;
    };

    if (!topic?.trim()) {
      res.status(400).json({ error: 'Documentary topic is required.' });
      return;
    }

    const aiPlan = await planDocumentaryWithGemini({
      topic: topic.trim(),
      templateId,
      sourceText,
      targetMinutes,
    });

    if (aiPlan && Array.isArray(aiPlan.chapters) && aiPlan.chapters.length > 0) {
      const plan: DocumentaryPlan = {
        id: `docplan-${Date.now()}`,
        templateId,
        title: String(aiPlan.title || `${topic} — Documentary`),
        topic: topic.trim(),
        historicalTimeline: Array.isArray(aiPlan.historicalTimeline) ? aiPlan.historicalTimeline : [],
        chapters: aiPlan.chapters.map((c: Record<string, unknown>, idx: number) => ({
          id: `doc-ch-${idx + 1}`,
          title: String(c.title || `Chapter ${idx + 1}`),
          narration: String(c.narration || ''),
          brollKeyword: String(c.brollKeyword || topic),
          durationSec: Math.max(3, Math.min(20, Number(c.durationSec) || 5)),
          includeInterview: idx === 2,
        })),
        interviewPrompts: Array.isArray(aiPlan.interviewPrompts) ? aiPlan.interviewPrompts.map(String) : [],
        musicMood: String(aiPlan.musicMood || 'Atmospheric Documentary Score'),
        narratorVoice,
      };
      res.json({ plan, source: 'gemini' });
      return;
    }

    // Deterministic documentary outline fallback
    const cleanSource = sourceText.trim();
    const snippets = cleanSource
      ? cleanSource.split(/[.!?\n]+/).map((s) => s.trim()).filter(Boolean)
      : [];

    const plan: DocumentaryPlan = {
      id: `docplan-${Date.now()}`,
      templateId,
      title: `${topic.trim()} — Untold Story`,
      topic: topic.trim(),
      historicalTimeline: [
        { year: 'Era I', headline: `Origins of ${topic}`, summary: snippets[0] || `How ${topic} began and shaped early events.`, durationSec: 5 },
        { year: 'Era II', headline: 'The Turning Point', summary: snippets[1] || `Key breakthroughs and challenges surrounding ${topic}.`, durationSec: 5 },
        { year: 'Era III', headline: 'Human Voices & Impact', summary: snippets[2] || `Personal testimonies and lasting cultural influence.`, durationSec: 5 },
        { year: 'Present', headline: 'Legacy Today', summary: snippets[3] || `Why ${topic} matters for the next generation.`, durationSec: 5 },
      ],
      chapters: [
        {
          id: 'doc-ch-1',
          title: 'I. Opening Hook & Context',
          narration: snippets[0] || `Before the world noticed, ${topic} started quietly as a bold idea that changed everything.`,
          brollKeyword: `${topic} wide establishing`,
          durationSec: 5,
        },
        {
          id: 'doc-ch-2',
          title: 'II. Rising Tension & Discovery',
          narration: snippets[1] || `As momentum built, key decisions reshaped the timeline of ${topic} forever.`,
          brollKeyword: `${topic} archival detail`,
          durationSec: 5,
        },
        {
          id: 'doc-ch-3',
          title: 'III. Interview & Deep Perspective',
          narration: snippets[2] || `Eyewitness accounts reveal the human discipline and persistence behind ${topic}.`,
          brollKeyword: 'interview portrait lighting',
          durationSec: 5,
          includeInterview: true,
        },
        {
          id: 'doc-ch-4',
          title: 'IV. Resolution & Legacy',
          narration: snippets[3] || `Today, the story of ${topic} continues to inspire creators and thinkers around the globe.`,
          brollKeyword: `${topic} horizon cinematic`,
          durationSec: 5,
        },
      ],
      interviewPrompts: [
        `What first drew people toward ${topic}?`,
        `What was the biggest turning point or obstacle?`,
        `How does ${topic} continue to influence us today?`,
      ],
      musicMood: templateId === 'investigative' ? 'Minimalist Pulse & Tension Strings' : 'Warm Cinematic Documentary Piano',
      narratorVoice,
    };
    res.json({ plan, source: 'local-planner' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Documentary planner failed.' });
  }
});

app.post('/api/ai/broll-suggest', async (req, res) => {
  try {
    const { scriptText, availableAssets = [] } = req.body as {
      scriptText?: string;
      availableAssets?: Array<{ id: string; name: string; kind: string }>;
    };

    if (!scriptText?.trim()) {
      res.status(400).json({ error: 'Enter a script or voice transcript first to generate B-roll suggestions.' });
      return;
    }

    if (!isGeminiConfigured()) {
      const sentences = scriptText
        .split(/[.!?\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const suggestions = sentences.slice(0, 5).map((sentence, idx) => {
        const words = sentence
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, '')
          .split(/\s+/)
          .filter((w) => w.length > 3);
        const match = availableAssets.find((a) => words.some((w) => a.name.toLowerCase().includes(w)));
        return {
          id: `br-sug-${idx + 1}`,
          sentence,
          startTime: idx * 3,
          endTime: (idx + 1) * 3,
          keywords: words.slice(0, 3),
          recommendedAssetId: match?.id || availableAssets[idx % Math.max(1, availableAssets.length)]?.id,
          reason: 'Extracted topic keywords from script (Gemini key not set).',
        };
      });
      res.json({ suggestions, source: 'local-keywords' });
      return;
    }

    const rawList = await suggestBrollWithGemini({ scriptText, availableAssets });
    const suggestions = (Array.isArray(rawList) ? rawList : []).map((item: Record<string, unknown>, idx: number) => ({
      id: `br-sug-${idx + 1}`,
      sentence: String(item.sentence || ''),
      startTime: Number(item.startTime) || idx * 3,
      endTime: Number(item.endTime) || (idx + 1) * 3,
      keywords: Array.isArray(item.keywords) ? item.keywords.map(String) : [],
      recommendedAssetId: item.recommendedAssetId ? String(item.recommendedAssetId) : undefined,
      reason: String(item.reason || 'Relevant visual cutaway'),
    }));

    res.json({ suggestions, source: 'gemini' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate B-roll suggestions.',
    });
  }
});

app.get('/api/stock/search', async (req, res) => {
  const query = String(req.query.q || '').trim();
  if (!query) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }

  const pexelsKey = process.env.PEXELS_API_KEY?.trim();
  const pixabayKey = process.env.PIXABAY_API_KEY?.trim();

  if (!pexelsKey && !pixabayKey) {
    res.json({
      configured: false,
      message:
        'Free stock search requires a PEXELS_API_KEY or PIXABAY_API_KEY configured in server environment variables. Upload your own B-roll clips or use local studio assets.',
      items: [],
    });
    return;
  }

  const searchPexels = async () => {
    const r = await fetch(
      `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=6`,
      { headers: { Authorization: pexelsKey! } },
    );
    if (!r.ok) throw new Error(`Pexels API returned ${r.status}`);
    const data = (await r.json()) as {
      videos?: Array<{
        id: number;
        duration: number;
        image: string;
        user?: { name?: string };
        video_files?: Array<{ link: string; quality: string; width: number; height: number; file_type?: string }>;
      }>;
    };
    return (data.videos || [])
      .map((v) => {
        const hd =
          v.video_files?.find((f) => f.quality === 'hd' && (!f.file_type || f.file_type.includes('mp4'))) ||
          v.video_files?.find((f) => !f.file_type || f.file_type.includes('mp4')) ||
          v.video_files?.[0];
        return {
          id: `pexels-${v.id}`,
          title: `${query} · ${v.user?.name || 'Pexels Creator'}`,
          thumbnailUrl: v.image,
          videoUrl: hd?.link || '',
          duration: v.duration,
          attribution: `Video by ${v.user?.name || 'Creator'} on Pexels`,
        };
      })
      .filter((item) => Boolean(item.videoUrl));
  };

  const searchPixabay = async () => {
    const r = await fetch(
      `https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabayKey!)}&q=${encodeURIComponent(query)}&per_page=6`,
    );
    if (!r.ok) throw new Error(`Pixabay API returned ${r.status}`);
    const data = (await r.json()) as {
      hits?: Array<{
        id: number;
        duration: number;
        user?: string;
        videos?: { medium?: { url: string; thumbnail: string }; small?: { url: string; thumbnail: string } };
      }>;
    };
    return (data.hits || [])
      .map((h) => ({
        id: `pixabay-${h.id}`,
        title: `${query} · ${h.user || 'Pixabay'}`,
        thumbnailUrl: h.videos?.medium?.thumbnail || h.videos?.small?.thumbnail || '',
        videoUrl: h.videos?.medium?.url || h.videos?.small?.url || '',
        duration: h.duration,
        attribution: `Video by ${h.user || 'Creator'} on Pixabay`,
      }))
      .filter((item) => Boolean(item.videoUrl));
  };

  try {
    if (pexelsKey) {
      try {
        const items = await searchPexels();
        res.json({ configured: true, provider: 'Pexels', items });
        return;
      } catch (pexelsErr) {
        if (!pixabayKey) throw pexelsErr;
        console.warn('[Stock] Pexels search failed, falling back to Pixabay:', pexelsErr);
      }
    }

    const items = await searchPixabay();
    res.json({ configured: true, provider: 'Pixabay', items });
  } catch (err) {
    res.status(502).json({
      configured: true,
      error: err instanceof Error ? err.message : 'Stock search request failed.',
      items: [],
    });
  }
});

const ALLOWED_STOCK_HOSTS = ['pexels.com', 'pixabay.com', 'vimeocdn.com'];

function isAllowedStockUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_STOCK_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

app.post('/api/stock/import', async (req, res) => {
  try {
    const { videoUrl, title = 'Stock Clip' } = req.body as { videoUrl?: string; title?: string };
    if (!videoUrl || !isAllowedStockUrl(videoUrl)) {
      res.status(400).json({ error: 'Valid HTTPS Pexels or Pixabay video URL is required.' });
      return;
    }
    if (!ffmpegCaps.ffmpegAvailable || !ffmpegCaps.ffprobeAvailable) {
      res.status(503).json({ error: 'FFmpeg/FFprobe binary is not available on this server.' });
      return;
    }

    const upstream = await fetch(videoUrl);
    if (!upstream.ok) {
      res.status(502).json({ error: `Failed to download stock video (${upstream.status}).` });
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.byteLength < 1024 || buf.byteLength > 80 * 1024 * 1024) {
      res.status(400).json({ error: 'Stock clip size is out of supported range (1KB - 80MB).' });
      return;
    }

    ensureDirectories();
    const filename = `stock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp4`;
    const filePath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(filePath, buf);

    const probe = await probeMedia(filePath);
    const thumbName = `${filename}.jpg`;
    const thumbPath = path.join(UPLOADS_DIR, thumbName);
    const hasThumb = await extractThumbnail(filePath, thumbPath, Math.min(0.5, probe.duration / 3));
    const audioStats = probe.hasAudio ? await analyzeAudioWaveformAndBeats(filePath) : undefined;

    const safeTitle = title.replace(/[^a-zA-Z0-9 ._-]+/g, '').trim() || 'Stock Clip';
    const asset: MediaAsset = {
      id: `broll-stock-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: safeTitle.endsWith('.mp4') ? safeTitle : `${safeTitle}.mp4`,
      kind: 'video',
      url: `/api/media/file/${filename}`,
      thumbnailUrl: hasThumb ? `/api/media/file/${thumbName}` : undefined,
      duration: probe.duration,
      width: probe.width,
      height: probe.height,
      fps: probe.fps,
      hasAudio: probe.hasAudio,
      waveform: audioStats?.waveform,
      beats: audioStats?.beats,
      source: 'upload',
      sizeBytes: probe.sizeBytes,
      mimeType: 'video/mp4',
      uploadedAt: new Date().toISOString(),
    };

    res.json({ asset });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to import stock clip.',
    });
  }
});

app.post('/api/audio/transcribe', async (req, res) => {
  try {
    const { assetUrl } = req.body as { assetUrl?: string };
    if (!assetUrl) {
      res.status(400).json({ error: 'Audio asset URL is required.' });
      return;
    }
    const filePath = resolveAssetPath(assetUrl);
    if (!filePath) {
      res.status(404).json({ error: 'Audio file not found on server.' });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(400).json({
        error: 'Gemini speech transcription requires GEMINI_API_KEY configured on the server.',
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mimeType =
      ext === '.mp3' ? 'audio/mp3' : ext === '.webm' ? 'audio/webm' : ext === '.ogg' ? 'audio/ogg' : 'audio/wav';
    const b64 = fs.readFileSync(filePath).toString('base64');
    const transcript = await transcribeAudioWithGemini(b64, mimeType);
    res.json({ transcript });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Audio transcription failed.',
    });
  }
});

app.post('/api/audio/tts', async (req, res) => {
  try {
    const { text, voice = 'Kore', style } = req.body as {
      text?: string;
      voice?: string;
      style?: string;
    };
    if (!text?.trim()) {
      res.status(400).json({ error: 'Enter script text before generating AI voiceover.' });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(400).json({
        error: 'AI Voiceover requires GEMINI_API_KEY configured on the server. You can record your own voice or upload an audio file instead.',
      });
      return;
    }

    const { wavBase64 } = await generateSpeechWithGemini({ text: text.trim(), voice, style });
    const filename = `tts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.wav`;
    const outPath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(outPath, Buffer.from(wavBase64, 'base64'));

    const probe = await probeMedia(outPath);
    const audioStats = await analyzeAudioWaveformAndBeats(outPath);

    const asset: MediaAsset = {
      id: `tts-${Date.now()}`,
      name: `AI Voiceover (${voice}).wav`,
      kind: 'audio',
      url: `/api/media/file/${filename}`,
      duration: probe.duration,
      hasAudio: true,
      waveform: audioStats.waveform,
      beats: audioStats.beats,
      source: 'tts',
      sizeBytes: probe.sizeBytes,
      mimeType: 'audio/wav',
      uploadedAt: new Date().toISOString(),
    };

    res.json({ asset });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'AI Voiceover generation failed.',
    });
  }
});

app.post('/api/export/start', (req, res) => {
  const { project, settings } = req.body as {
    project?: Project;
    settings?: ExportSettings;
  };

  if (!project || !settings) {
    res.status(400).json({ error: 'Project and export settings are required.' });
    return;
  }

  if (!ffmpegCaps.ffmpegAvailable || !ffmpegCaps.ffprobeAvailable) {
    res.status(503).json({ error: 'FFmpeg render engine is not installed on this server.' });
    return;
  }

  ensureDirectories();
  const format = settings.format === 'mov' ? 'mov' : 'mp4';
  const jobId = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const outputPath = path.join(EXPORTS_DIR, `${jobId}.${format}`);
  const abortController = new AbortController();

  const initialStatus: RenderJobStatus = {
    jobId,
    status: 'rendering',
    progress: 2,
    stage: 'Initializing render pipeline',
    format,
  };

  renderJobs.set(jobId, {
    status: initialStatus,
    abortController,
    outputPath,
    format,
    projectName: project.name,
  });

  renderProjectToMp4({
    project,
    settings,
    outPath: outputPath,
    abortSignal: abortController.signal,
    onProgress: (progress, stage) => {
      const entry = renderJobs.get(jobId);
      if (entry && entry.status.status !== 'cancelled') {
        entry.status = {
          ...entry.status,
          status: progress >= 96 ? 'verifying' : 'rendering',
          progress,
          stage,
        };
      }
    },
  })
    .then((verified) => {
      const entry = renderJobs.get(jobId);
      if (!entry) return;
      entry.status = {
        jobId,
        status: 'completed',
        progress: 100,
        format,
        stage: `Verified ${format.toUpperCase()} ready for download`,
        outputUrl: `/api/export/download/${jobId}`,
        fileSizeBytes: verified.sizeBytes,
        verifiedWidth: verified.width,
        verifiedHeight: verified.height,
        verifiedDuration: verified.duration,
      };
      recordDownloadHistory({
        id: jobId,
        projectName: project.name,
        format,
        resolution: `${verified.width}x${verified.height}`,
        sizeBytes: verified.sizeBytes,
        downloadedAt: new Date().toISOString(),
        outputUrl: `/api/export/download/${jobId}`,
      });
    })
    .catch((err) => {
      const entry = renderJobs.get(jobId);
      if (!entry) return;
      const isCancelled = abortController.signal.aborted;
      entry.status = {
        jobId,
        status: isCancelled ? 'cancelled' : 'failed',
        progress: entry.status.progress,
        format,
        stage: isCancelled ? 'Export cancelled' : 'Render failed',
        error: err instanceof Error ? err.message : 'Unknown render error',
      };
    });

  res.json({ jobId, status: initialStatus });
});

app.get('/api/export/status/:jobId', (req, res) => {
  const entry = renderJobs.get(req.params.jobId);
  if (!entry) {
    res.status(404).json({ error: 'Export job not found.' });
    return;
  }
  res.json(entry.status);
});

app.post('/api/export/cancel/:jobId', (req, res) => {
  const entry = renderJobs.get(req.params.jobId);
  if (!entry) {
    res.status(404).json({ error: 'Export job not found.' });
    return;
  }
  entry.abortController.abort();
  entry.status = {
    ...entry.status,
    status: 'cancelled',
    stage: 'Cancelled by user',
  };
  fs.rmSync(entry.outputPath, { force: true });
  res.json(entry.status);
});

app.get('/api/export/download/:jobId', (req, res) => {
  const entry = renderJobs.get(req.params.jobId);
  if (!entry || entry.status.status !== 'completed' || !fs.existsSync(entry.outputPath)) {
    res.status(404).json({ error: 'Rendered video file is not available.' });
    return;
  }
  const inline = req.query.inline === '1';
  if (inline) {
    res.sendFile(entry.outputPath);
  } else {
    const ext = entry.format || 'mp4';
    res.download(entry.outputPath, `ReferenceCut_${req.params.jobId}.${ext}`);
  }
});

app.post('/api/cache/clear', (_req, res) => {
  cleanupOldTempFiles(0);
  res.json({ cleared: true });
});

// Guarantee all unmatched /api routes and API errors return JSON, never HTML
app.use('/api', (req, res) => {
  res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
});

app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(`[API Error] ${req.method} ${req.originalUrl}:`, err);
  if (res.headersSent) return;
  res.status(500).json({
    error: err instanceof Error ? err.message : 'Internal server error.',
  });
});

async function startServer() {
  ffmpegCaps = await checkFfmpegCapabilities();
  console.log(
    `[Startup] FFmpeg=${ffmpegCaps.ffmpegAvailable} FFprobe=${ffmpegCaps.ffprobeAvailable} Gemini=${isGeminiConfigured()} Mode=${process.env.NODE_ENV || 'development'}`,
  );

  // Pre-warm real sample MP4s & comprehensive Master Tutorial Video in background
  if (ffmpegCaps.ffmpegAvailable) {
    ensureSampleAssets().catch((err) => {
      console.warn('Sample MP4 warm-up skipped:', err);
    });
    ensureMasterTutorialVideo(TUTORIALS_DIR).catch((err) => {
      console.warn('Master tutorial warm-up skipped:', err);
    });
  }

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ReferenceCut AI server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
