import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  analyzeAudioWaveformAndBeats,
  cleanupOldTempFiles,
  detectScenesAndFrames,
  ensureDirectories,
  ensureSampleAssets,
  EXPORTS_DIR,
  extractThumbnail,
  probeMedia,
  renderProjectToMp4,
  resolveAssetPath,
  SAMPLES_DIR,
  UPLOADS_DIR,
} from './server/mediaEngine.ts';
import {
  analyzeReferenceWithGemini,
  buildHeuristicBlueprint,
  generateSpeechWithGemini,
  isGeminiConfigured,
  planAiEditCopyWithGemini,
  suggestBrollWithGemini,
  transcribeAudioWithGemini,
} from './server/gemini.ts';
import { buildTimelineFromBlueprint } from './src/engine/timelineMath.ts';
import { HINDI_TUTORIALS, type TutorialAvailability } from './src/engine/tutorials.ts';
import type {
  EditingIntensity,
  ExportSettings,
  MediaAsset,
  MediaKind,
  Project,
  ReferenceBlueprint,
  RenderJobStatus,
} from './src/engine/types.ts';

ensureDirectories();
const TUTORIALS_DIR = path.resolve(process.cwd(), 'public', 'tutorials');
fs.mkdirSync(TUTORIALS_DIR, { recursive: true });
const tutorialDurationCache = new Map<string, { mtimeMs: number; durationSec: number }>();

const PORT = 3000;
const app = express();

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

app.use(express.json({ limit: '15mb' }));

// Periodic temp cleanup
setInterval(() => cleanupOldTempFiles(), 30 * 60 * 1000).unref();

// Multer configuration with strict file validation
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
  limits: { fileSize: 150 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.mimetype.startsWith('video/') ||
      file.mimetype.startsWith('audio/') ||
      file.mimetype.startsWith('image/');
    if (!ok) {
      cb(new Error('Unsupported file format. Upload MP4, MOV, WebM, MP3, WAV, PNG, or JPG.'));
      return;
    }
    cb(null, true);
  },
});

// Render job tracking
const renderJobs = new Map<
  string,
  { status: RenderJobStatus; abortController: AbortController; outputPath: string }
>();

// Serve sample, uploaded, and tutorial video files safely without directory-redirect HTML responses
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

    res.json({
      availableCount,
      totalCount: HINDI_TUTORIALS.length,
      items,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to read tutorial manifest.',
    });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    ffmpegAvailable: true,
    geminiConfigured: isGeminiConfigured(),
    pexelsConfigured: Boolean(process.env.PEXELS_API_KEY?.trim()),
    pixabayConfigured: Boolean(process.env.PIXABAY_API_KEY?.trim()),
  });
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

// Serve individual sample media files after /api/samples JSON route so GET /api/samples never redirects to HTML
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
    const filename = path.basename(filePath);
    const mime = req.file.mimetype;
    const kind: MediaKind = mime.startsWith('audio/')
      ? 'audio'
      : mime.startsWith('image/')
        ? 'image'
        : 'video';

    try {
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

      const asset: MediaAsset = {
        id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: req.file.originalname,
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
        source: (req.body?.source as MediaAsset['source']) || 'upload',
        sizeBytes: req.file.size,
        mimeType: mime,
      };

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
        textOverlaySuggested:
          aiCopy?.titles?.[idx] || sc.textOverlaySuggested,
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
      // Deterministic topic keyword extraction when Gemini is not configured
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
        const match = availableAssets.find((a) =>
          words.some((w) => a.name.toLowerCase().includes(w)),
        );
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

  try {
    if (pexelsKey) {
      const r = await fetch(
        `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=6`,
        { headers: { Authorization: pexelsKey } },
      );
      if (!r.ok) throw new Error(`Pexels API returned ${r.status}`);
      const data = (await r.json()) as {
        videos?: Array<{
          id: number;
          duration: number;
          image: string;
          user?: { name?: string };
          video_files?: Array<{ link: string; quality: string; width: number; height: number }>;
        }>;
      };
      const items = (data.videos || []).map((v) => {
        const hd = v.video_files?.find((f) => f.quality === 'hd') || v.video_files?.[0];
        return {
          id: `pexels-${v.id}`,
          title: `${query} · ${v.user?.name || 'Pexels Creator'}`,
          thumbnailUrl: v.image,
          videoUrl: hd?.link || '',
          duration: v.duration,
          attribution: `Video by ${v.user?.name || 'Creator'} on Pexels`,
        };
      });
      res.json({ configured: true, provider: 'Pexels', items });
      return;
    }

    const r = await fetch(
      `https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabayKey!)}&q=${encodeURIComponent(query)}&per_page=6`,
    );
    if (!r.ok) throw new Error(`Pixabay API returned ${r.status}`);
    const data = (await r.json()) as {
      hits?: Array<{
        id: number;
        duration: number;
        user?: string;
        videos?: { medium?: { url: string; thumbnail: string } };
      }>;
    };
    const items = (data.hits || []).map((h) => ({
      id: `pixabay-${h.id}`,
      title: `${query} · ${h.user || 'Pixabay'}`,
      thumbnailUrl: h.videos?.medium?.thumbnail || '',
      videoUrl: h.videos?.medium?.url || '',
      duration: h.duration,
      attribution: `Video by ${h.user || 'Creator'} on Pixabay`,
    }));
    res.json({ configured: true, provider: 'Pixabay', items });
  } catch (err) {
    res.status(502).json({
      configured: true,
      error: err instanceof Error ? err.message : 'Stock search request failed.',
      items: [],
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

  ensureDirectories();
  const jobId = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const outputPath = path.join(EXPORTS_DIR, `${jobId}.mp4`);
  const abortController = new AbortController();

  const initialStatus: RenderJobStatus = {
    jobId,
    status: 'rendering',
    progress: 2,
    stage: 'Initializing render pipeline',
  };

  renderJobs.set(jobId, { status: initialStatus, abortController, outputPath });

  // Run FFmpeg export in background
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
        stage: 'Verified MP4 ready for download',
        outputUrl: `/api/export/download/${jobId}`,
        fileSizeBytes: verified.sizeBytes,
        verifiedWidth: verified.width,
        verifiedHeight: verified.height,
        verifiedDuration: verified.duration,
      };
    })
    .catch((err) => {
      const entry = renderJobs.get(jobId);
      if (!entry) return;
      const isCancelled = abortController.signal.aborted;
      entry.status = {
        jobId,
        status: isCancelled ? 'cancelled' : 'failed',
        progress: entry.status.progress,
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
    res.download(entry.outputPath, `ReferenceCut_${req.params.jobId}.mp4`);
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
  // Pre-warm real sample MP4 assets in background
  ensureSampleAssets().catch((err) => {
    console.warn('Sample MP4 warm-up skipped:', err);
  });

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
    console.log(`ReferenceCut AI server running at http://localhost:${PORT}`);
  });
}

startServer();
