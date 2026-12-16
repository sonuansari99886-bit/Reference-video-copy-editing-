import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  ExportSettings,
  MediaAsset,
  Project,
  StorageQuotaInfo,
  TimelineClip,
} from '../src/engine/types.ts';
import { getProjectDuration, getResolutionDimensions } from '../src/engine/timelineMath.ts';
import { MASTER_TUTORIAL_CHAPTERS, MASTER_TUTORIAL_META } from '../src/engine/tutorials.ts';
import type { ProbeSummary } from './gemini.ts';

const execFileAsync = promisify(execFile);

export const WORK_ROOT = path.join(os.tmpdir(), 'referencecut_ai');
export const SAMPLES_DIR = path.join(WORK_ROOT, 'samples');
export const UPLOADS_DIR = path.join(WORK_ROOT, 'uploads');
export const EXPORTS_DIR = path.join(WORK_ROOT, 'exports');
export const CHUNKS_DIR = path.join(WORK_ROOT, 'chunks');
export const DB_DIR = path.join(WORK_ROOT, 'db');

const FONT_PATH = fs.existsSync('/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf')
  ? '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf'
  : '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf';

const HINDI_FONT_PATH = fs.existsSync('/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf')
  ? '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf'
  : FONT_PATH;

export function ensureDirectories(): void {
  for (const dir of [WORK_ROOT, SAMPLES_DIR, UPLOADS_DIR, EXPORTS_DIR, CHUNKS_DIR, DB_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export async function checkFfmpegCapabilities(): Promise<{
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  ffmpegVersion?: string;
}> {
  let ffmpegAvailable = false;
  let ffprobeAvailable = false;
  let ffmpegVersion: string | undefined;

  try {
    const { stdout } = await execFileAsync('ffmpeg', ['-version']);
    ffmpegAvailable = true;
    ffmpegVersion = stdout.split('\n')[0]?.trim();
  } catch {
    ffmpegAvailable = false;
  }

  try {
    await execFileAsync('ffprobe', ['-version']);
    ffprobeAvailable = true;
  } catch {
    ffprobeAvailable = false;
  }

  return { ffmpegAvailable, ffprobeAvailable, ffmpegVersion };
}

function getDirStats(dir: string): { bytes: number; files: number } {
  if (!fs.existsSync(dir)) return { bytes: 0, files: 0 };
  let bytes = 0;
  let files = 0;
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    try {
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        const sub = getDirStats(full);
        bytes += sub.bytes;
        files += sub.files;
      } else {
        bytes += stat.size;
        files += 1;
      }
    } catch {
      // Ignore vanished temp files
    }
  }
  return { bytes, files };
}

export function getStorageQuotaInfo(): StorageQuotaInfo {
  ensureDirectories();
  const uploadsStats = getDirStats(UPLOADS_DIR);
  const exportsStats = getDirStats(EXPORTS_DIR);
  const dbStats = getDirStats(DB_DIR);
  const chunksStats = getDirStats(CHUNKS_DIR);

  const usedBytes = uploadsStats.bytes + exportsStats.bytes + dbStats.bytes + chunksStats.bytes;
  const fileCount = uploadsStats.files + exportsStats.files;

  let diskTotalBytes = 10 * 1024 * 1024 * 1024;
  let diskFreeBytes = 8 * 1024 * 1024 * 1024;
  try {
    const fsStats = fs.statfsSync(WORK_ROOT);
    diskTotalBytes = Number(fsStats.blocks) * Number(fsStats.bsize);
    diskFreeBytes = Number(fsStats.bavail) * Number(fsStats.bsize);
  } catch {
    // Fallback if statfsSync unsupported
  }

  const envCapGb = Math.max(1, Number(process.env.MAX_PROJECT_STORAGE_GB || 100));
  const theoreticalCapBytes = envCapGb * 1024 * 1024 * 1024;
  const configuredCapBytes = Math.min(theoreticalCapBytes, diskFreeBytes + usedBytes);
  const availableBytes = Math.max(0, configuredCapBytes - usedBytes);

  return {
    usedBytes,
    diskTotalBytes,
    diskFreeBytes,
    configuredCapBytes,
    availableBytes,
    fileCount,
    breakdown: {
      uploadsBytes: uploadsStats.bytes,
      exportsBytes: exportsStats.bytes,
      dbBytes: dbStats.bytes,
    },
  };
}

export function cleanupOldTempFiles(maxAgeMs = 4 * 60 * 60 * 1000): void {
  const now = Date.now();
  for (const dir of [UPLOADS_DIR, EXPORTS_DIR, CHUNKS_DIR]) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) {
      const full = path.join(dir, entry);
      try {
        const stat = fs.statSync(full);
        if (now - stat.mtimeMs > maxAgeMs) {
          fs.rmSync(full, { recursive: true, force: true });
        }
      } catch {
        // Ignore transient cleanup errors
      }
    }
  }
}

export function extractDocumentText(filePath: string, originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  const rawBuf = fs.readFileSync(filePath);
  if (ext === '.pdf') {
    const latin = rawBuf.toString('latin1');
    const chunks: string[] = [];
    const tjMatches = latin.match(/\(([^()]{3,160})\)/g) || [];
    for (const m of tjMatches) {
      const inner = m.slice(1, -1).replace(/\\([()\\])/g, '$1').replace(/[^\x20-\x7E\n]/g, ' ').trim();
      if (/[a-zA-Z]{2,}/.test(inner)) chunks.push(inner);
    }
    const extracted = chunks.join(' ').replace(/\s+/g, ' ').trim();
    if (extracted.length > 20) return extracted.slice(0, 12000);
    // Fallback printable runs
    const printable = rawBuf.toString('utf8').replace(/[^\x20-\x7E\u0900-\u097F\n]/g, ' ').replace(/\s+/g, ' ').trim();
    return printable.slice(0, 8000);
  }
  return rawBuf.toString('utf8').slice(0, 16000);
}

export async function probeMedia(filePath: string): Promise<ProbeSummary & { sizeBytes: number; codec: string }> {
  const stat = fs.statSync(filePath);
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);
  const info = JSON.parse(stdout || '{}');
  const streams: Array<Record<string, unknown>> = Array.isArray(info.streams) ? info.streams : [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');

  let fps = 30;
  if (videoStream && typeof videoStream.r_frame_rate === 'string') {
    const [num, den] = videoStream.r_frame_rate.split('/').map(Number);
    if (num && den) fps = Math.round(num / den);
  }

  const duration =
    Number(info.format?.duration) ||
    Number(videoStream?.duration) ||
    Number(audioStream?.duration) ||
    (videoStream && !audioStream ? 5 : 0);

  return {
    duration: Number(Math.max(0.1, duration).toFixed(2)),
    width: Number(videoStream?.width) || 1280,
    height: Number(videoStream?.height) || 720,
    fps: Math.max(1, Math.min(120, fps)),
    hasAudio: Boolean(audioStream),
    sizeBytes: stat.size,
    codec: String(videoStream?.codec_name || audioStream?.codec_name || 'unknown'),
  };
}

export async function extractThumbnail(filePath: string, outPath: string, seekSec = 0.5): Promise<boolean> {
  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-ss',
      String(Math.max(0, seekSec)),
      '-i',
      filePath,
      '-frames:v',
      '1',
      '-vf',
      'scale=480:-2',
      '-q:v',
      '4',
      outPath,
    ]);
    return fs.existsSync(outPath);
  } catch {
    return false;
  }
}

export async function analyzeAudioWaveformAndBeats(
  filePath: string,
): Promise<{ waveform: number[]; beats: number[]; bpm: number }> {
  try {
    const sampleRate = 4000;
    const { stdout } = await execFileAsync(
      'ffmpeg',
      ['-i', filePath, '-vn', '-ac', '1', '-ar', String(sampleRate), '-f', 'f32le', 'pipe:1'],
      { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 },
    );

    const buf = stdout as unknown as Buffer;
    const floatCount = Math.floor(buf.byteLength / 4);
    if (floatCount < 100) {
      return { waveform: Array(48).fill(0.25), beats: [0, 0.5, 1.0, 1.5, 2.0, 2.5], bpm: 120 };
    }

    const samples = new Float32Array(buf.buffer, buf.byteOffset, floatCount);
    const bins = 48;
    const binSize = Math.max(1, Math.floor(floatCount / bins));
    const waveform: number[] = [];
    let maxPeak = 0.001;
    for (let i = 0; i < bins; i++) {
      let peak = 0;
      const start = i * binSize;
      const end = Math.min(floatCount, start + binSize);
      for (let j = start; j < end; j++) {
        const abs = Math.abs(samples[j]);
        if (abs > peak) peak = abs;
      }
      if (peak > maxPeak) maxPeak = peak;
      waveform.push(peak);
    }
    const normalizedWaveform = waveform.map((v) => Number((v / maxPeak).toFixed(3)));

    const winSize = Math.floor(sampleRate * 0.05);
    const energies: number[] = [];
    for (let i = 0; i + winSize <= floatCount; i += winSize) {
      let sum = 0;
      for (let j = 0; j < winSize; j++) {
        const s = samples[i + j];
        sum += s * s;
      }
      energies.push(Math.sqrt(sum / winSize));
    }

    const beats: number[] = [];
    const avgEnergy = energies.reduce((a, b) => a + b, 0) / Math.max(1, energies.length);
    let lastBeatSec = -0.4;
    for (let i = 1; i < energies.length - 1; i++) {
      const t = i * 0.05;
      if (
        energies[i] > avgEnergy * 1.25 &&
        energies[i] >= energies[i - 1] &&
        energies[i] >= energies[i + 1] &&
        t - lastBeatSec >= 0.35
      ) {
        beats.push(Number(t.toFixed(2)));
        lastBeatSec = t;
      }
    }

    let bpm = 120;
    if (beats.length >= 3) {
      const intervals: number[] = [];
      for (let i = 1; i < beats.length; i++) {
        const diff = beats[i] - beats[i - 1];
        if (diff >= 0.3 && diff <= 1.2) intervals.push(diff);
      }
      if (intervals.length > 0) {
        const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        bpm = Math.max(70, Math.min(170, Math.round(60 / avgInterval)));
      }
    }

    return {
      waveform: normalizedWaveform,
      beats: beats.length > 0 ? beats : [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5],
      bpm,
    };
  } catch {
    return {
      waveform: Array.from({ length: 48 }, (_, i) => Number((0.25 + 0.55 * Math.abs(Math.sin(i * 0.45))).toFixed(3))),
      beats: [0, 0.48, 0.97, 1.45, 1.94, 2.42, 2.9, 3.39, 3.87, 4.35, 4.84, 5.32],
      bpm: 124,
    };
  }
}

export async function detectScenesAndFrames(
  filePath: string,
  duration: number,
): Promise<{ sceneTimes: number[]; framesBase64: string[] }> {
  const sceneTimes: number[] = [];
  try {
    const { stderr } = await execFileAsync('ffmpeg', [
      '-i',
      filePath,
      '-vf',
      "select='gt(scene,0.22)',showinfo",
      '-f',
      'null',
      '-',
    ]);
    const regex = /pts_time:([0-9.]+)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(stderr)) !== null) {
      const t = Number(Number(match[1]).toFixed(2));
      if (t > 0.3 && t < duration - 0.3) sceneTimes.push(t);
    }
  } catch {
    // Ignore if single-shot clip has no hard cuts
  }

  const framesBase64: string[] = [];
  const sampleCount = 4;
  for (let i = 0; i < sampleCount; i++) {
    const ts = Math.min(Math.max(0.1, duration - 0.1), (duration * (i + 0.5)) / sampleCount);
    const framePath = path.join(WORK_ROOT, `frame_${Date.now()}_${i}.jpg`);
    try {
      await execFileAsync('ffmpeg', [
        '-y',
        '-ss',
        String(ts.toFixed(2)),
        '-i',
        filePath,
        '-frames:v',
        '1',
        '-vf',
        'scale=640:-2',
        '-q:v',
        '5',
        framePath,
      ]);
      if (fs.existsSync(framePath)) {
        framesBase64.push(fs.readFileSync(framePath).toString('base64'));
        fs.unlinkSync(framePath);
      }
    } catch {
      if (fs.existsSync(framePath)) fs.unlinkSync(framePath);
    }
  }

  return { sceneTimes: sceneTimes.slice(0, 12), framesBase64 };
}

interface SampleDefinition {
  id: string;
  name: string;
  imageFile: string;
  mp4Name: string;
  bpm: number;
  zoomExpr: string;
}

const SAMPLE_DEFS: SampleDefinition[] = [
  {
    id: 'sample-tokyo-night',
    name: 'Tokyo Rain Reference.mp4',
    imageFile: 'sample_urban_tech_1797433909195.jpg',
    mp4Name: 'tokyo_rain_reference.mp4',
    bpm: 124,
    zoomExpr: 'min(zoom+0.0014,1.18)',
  },
  {
    id: 'sample-creator-desk',
    name: 'Director Studio Clip.mp4',
    imageFile: 'sample_creator_studio_1797433909274.jpg',
    mp4Name: 'director_studio_clip.mp4',
    bpm: 108,
    zoomExpr: 'min(zoom+0.0010,1.14)',
  },
  {
    id: 'sample-alpine-ridge',
    name: 'Alpine Aerial Footage.mp4',
    imageFile: 'sample_mountain_action_1797433909701.jpg',
    mp4Name: 'alpine_aerial_footage.mp4',
    bpm: 92,
    zoomExpr: 'if(eq(on,1),1.16,max(zoom-0.0010,1.0))',
  },
  {
    id: 'sample-audio-gear',
    name: 'Studio Gear B-Roll.mp4',
    imageFile: 'sample_product_macro_1797433912016.jpg',
    mp4Name: 'studio_gear_broll.mp4',
    bpm: 120,
    zoomExpr: 'min(zoom+0.0012,1.15)',
  },
];

let cachedSamples: MediaAsset[] | null = null;

export async function ensureSampleAssets(): Promise<MediaAsset[]> {
  ensureDirectories();
  if (cachedSamples && cachedSamples.every((s) => fs.existsSync(resolveAssetPath(s.url) || ''))) {
    return cachedSamples;
  }

  const assetsDir = path.resolve(process.cwd(), 'src/assets/images');
  const results: MediaAsset[] = [];

  for (const def of SAMPLE_DEFS) {
    const imgPath = path.join(assetsDir, def.imageFile);
    const outMp4 = path.join(SAMPLES_DIR, def.mp4Name);

    if (!fs.existsSync(outMp4) && fs.existsSync(imgPath)) {
      const beatFreq = (def.bpm / 60).toFixed(3);
      await execFileAsync('ffmpeg', [
        '-y',
        '-loop',
        '1',
        '-i',
        imgPath,
        '-f',
        'lavfi',
        '-i',
        `aevalsrc=0.18*sin(2*PI*110*t)*exp(-6*mod(t\\,1/${beatFreq}))+0.06*sin(2*PI*220*t):s=44100:d=6`,
        '-t',
        '6',
        '-vf',
        `scale=1280:720,zoompan=z='${def.zoomExpr}':d=150:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1280x720:fps=25,format=yuv420p`,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '22',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-shortest',
        outMp4,
      ]);
    }

    if (fs.existsSync(outMp4)) {
      const probe = await probeMedia(outMp4);
      const audioAnalysis = await analyzeAudioWaveformAndBeats(outMp4);
      results.push({
        id: def.id,
        name: def.name,
        kind: 'video',
        url: `/api/samples/${def.mp4Name}`,
        thumbnailUrl: `/src/assets/images/${def.imageFile}`,
        duration: probe.duration,
        width: probe.width,
        height: probe.height,
        fps: probe.fps,
        hasAudio: probe.hasAudio,
        waveform: audioAnalysis.waveform,
        beats: audioAnalysis.beats,
        source: 'sample',
        sizeBytes: probe.sizeBytes,
        mimeType: 'video/mp4',
      });
    }
  }

  const beatFile = 'reference_pulse_124bpm.wav';
  const beatPath = path.join(SAMPLES_DIR, beatFile);
  if (!fs.existsSync(beatPath)) {
    const beatHz = (124 / 60).toFixed(4);
    await execFileAsync('ffmpeg', [
      '-y',
      '-f',
      'lavfi',
      '-i',
      `aevalsrc=0.35*sin(2*PI*95*t)*exp(-8*mod(t\\,1/${beatHz}))+0.12*sin(2*PI*260*t)*exp(-14*mod(t+0.24\\,1/${beatHz})):s=44100:d=12`,
      beatPath,
    ]);
  }
  if (fs.existsSync(beatPath)) {
    const probe = await probeMedia(beatPath);
    const audioAnalysis = await analyzeAudioWaveformAndBeats(beatPath);
    results.push({
      id: 'sample-beat-124',
      name: 'Pulse Beat 124 BPM (Royalty-Free).wav',
      kind: 'audio',
      url: `/api/samples/${beatFile}`,
      duration: probe.duration,
      hasAudio: true,
      waveform: audioAnalysis.waveform,
      beats: audioAnalysis.beats,
      source: 'sample',
      sizeBytes: probe.sizeBytes,
      mimeType: 'audio/wav',
    });
  }

  cachedSamples = results;
  return results;
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/\n/g, ' ');
}

function formatVttTs(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `00:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

let masterGenPromise: Promise<boolean> | null = null;

export async function ensureMasterTutorialVideo(tutorialsDir: string): Promise<{
  available: boolean;
  durationSec: number;
  videoUrl?: string;
  posterUrl?: string;
  vttUrl?: string;
}> {
  fs.mkdirSync(tutorialsDir, { recursive: true });
  const mp4Path = path.join(tutorialsDir, `${MASTER_TUTORIAL_META.slug}.mp4`);
  const jpgPath = path.join(tutorialsDir, `${MASTER_TUTORIAL_META.slug}.jpg`);
  const vttPath = path.join(tutorialsDir, `${MASTER_TUTORIAL_META.slug}.vtt`);

  // Always write fresh WebVTT chapters track
  const vttLines = ['WEBVTT', ''];
  MASTER_TUTORIAL_CHAPTERS.forEach((ch, idx) => {
    vttLines.push(String(idx + 1));
    vttLines.push(`${formatVttTs(ch.startSec)} --> ${formatVttTs(ch.endSec)}`);
    vttLines.push(`${String(ch.number).padStart(2, '0')}. ${ch.title} — ${ch.summaryHi}`);
    vttLines.push('');
  });
  fs.writeFileSync(vttPath, vttLines.join('\n'), 'utf8');

  if (fs.existsSync(mp4Path) && fs.statSync(mp4Path).size > 25000) {
    return {
      available: true,
      durationSec: MASTER_TUTORIAL_META.durationSec,
      videoUrl: MASTER_TUTORIAL_META.videoUrl,
      posterUrl: fs.existsSync(jpgPath) ? MASTER_TUTORIAL_META.posterUrl : undefined,
      vttUrl: MASTER_TUTORIAL_META.vttUrl,
    };
  }

  if (!masterGenPromise) {
    masterGenPromise = (async () => {
      try {
        const totalDur = MASTER_TUTORIAL_META.durationSec;
        const drawClauses: string[] = [
          `drawbox=x=0:y=0:w=iw:h=86:color=#111827@0.92:t=fill`,
          `drawbox=x=0:y=ih-76:w=iw:h=76:color=#090D16@0.9:t=fill`,
          `drawbox=x=48:y=118:w=iw-96:h=ih-228:color=#161B29@0.9:t=fill`,
          `drawbox=x=48:y=118:w=8:h=ih-228:color=#3B82F6@1.0:t=fill`,
          `drawtext=fontfile='${FONT_PATH}':text='ReferenceCut AI — Complete Studio Masterclass':fontsize=28:fontcolor=#F8FAFC:x=48:y=28`,
          `drawtext=fontfile='${FONT_PATH}':text='18 Interactive Chapters · Zero Watermark Workflow':fontsize=16:fontcolor=#93C5FD:x=w-450:y=34`,
        ];

        for (const ch of MASTER_TUTORIAL_CHAPTERS) {
          const st = ch.startSec;
          const en = ch.endSec;
          const chapLabel = escapeDrawtext(`CHAPTER ${String(ch.number).padStart(2, '0')} OF 18`);
          const titleEn = escapeDrawtext(ch.title);
          const titleHi = escapeDrawtext(ch.titleHi);
          const summaryHi = escapeDrawtext(ch.summaryHi);
          const navTarget = escapeDrawtext(`Open Tool: ${ch.targetScreen.toUpperCase()} Studio`);
          const progressW = Math.max(40, Math.round((ch.number / 18) * 1180));

          drawClauses.push(
            `drawtext=fontfile='${FONT_PATH}':text='${chapLabel}':fontsize=20:fontcolor=#60A5FA:x=84:y=154:enable='between(t,${st},${en})'`,
            `drawtext=fontfile='${FONT_PATH}':text='${titleEn}':fontsize=44:fontcolor=#FFFFFF:x=84:y=204:enable='between(t,${st},${en})'`,
            `drawtext=fontfile='${HINDI_FONT_PATH}':text='${titleHi}':fontsize=30:fontcolor=#E2E8F0:x=84:y=278:enable='between(t,${st},${en})'`,
            `drawtext=fontfile='${HINDI_FONT_PATH}':text='${summaryHi}':fontsize=22:fontcolor=#CBD5E1:x=84:y=350:enable='between(t,${st},${en})'`,
            `drawtext=fontfile='${FONT_PATH}':text='${navTarget}':fontsize=18:fontcolor=#34D399:x=84:y=430:enable='between(t,${st},${en})'`,
            `drawbox=x=48:y=ih-16:w=${progressW}:h=6:color=#3B82F6@1.0:t=fill:enable='between(t,${st},${en})'`,
          );
        }

        await execFileAsync('ffmpeg', [
          '-y',
          '-f',
          'lavfi',
          '-i',
          `color=c=#0B0E17:s=1280x720:r=12:d=${totalDur}`,
          '-f',
          'lavfi',
          '-i',
          `aevalsrc=0.14*sin(2*PI*220*t)*exp(-4*mod(t\\,6))+0.05*sin(2*PI*330*t)*exp(-6*mod(t\\,2)):s=44100:d=${totalDur}`,
          '-vf',
          `${drawClauses.join(',')},format=yuv420p`,
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-crf',
          '26',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          '-movflags',
          '+faststart',
          mp4Path,
        ]);

        await extractThumbnail(mp4Path, jpgPath, 2);
        return fs.existsSync(mp4Path);
      } catch (err) {
        console.warn('[MasterTutorial] Generation skipped:', err);
        return false;
      } finally {
        masterGenPromise = null;
      }
    })();
  }

  const ok = await masterGenPromise;
  return ok
    ? {
        available: true,
        durationSec: MASTER_TUTORIAL_META.durationSec,
        videoUrl: MASTER_TUTORIAL_META.videoUrl,
        posterUrl: fs.existsSync(jpgPath) ? MASTER_TUTORIAL_META.posterUrl : undefined,
        vttUrl: MASTER_TUTORIAL_META.vttUrl,
      }
    : { available: false, durationSec: 0 };
}

export function resolveAssetPath(url: string): string | null {
  if (!url) return null;
  let pathname = url.trim();
  if (pathname.startsWith('http://') || pathname.startsWith('https://')) {
    try {
      pathname = new URL(pathname).pathname;
    } catch {
      return null;
    }
  }
  pathname = pathname.replace(/^\.\//, '/');
  if (pathname.startsWith('/api/samples/')) {
    const name = path.basename(pathname);
    const candidate = path.join(SAMPLES_DIR, name);
    if (fs.existsSync(candidate)) return candidate;
    const bundled = path.resolve(process.cwd(), 'public/samples', name);
    return fs.existsSync(bundled) ? bundled : null;
  }
  if (pathname.startsWith('/samples/')) {
    const name = path.basename(pathname);
    const bundled = path.resolve(process.cwd(), 'public/samples', name);
    if (fs.existsSync(bundled)) return bundled;
    const candidate = path.join(SAMPLES_DIR, name);
    return fs.existsSync(candidate) ? candidate : null;
  }
  if (pathname.startsWith('/api/media/file/')) {
    const name = path.basename(pathname);
    const candidate = path.join(UPLOADS_DIR, name);
    return fs.existsSync(candidate) ? candidate : null;
  }
  if (pathname.startsWith('/src/assets/images/')) {
    const name = path.basename(pathname);
    const candidate = path.resolve(process.cwd(), 'src/assets/images', name);
    return fs.existsSync(candidate) ? candidate : null;
  }
  return null;
}

function buildEqFilter(clip: TimelineClip): string {
  const g = clip.colorGrade;
  const brightness = Math.max(-0.5, Math.min(0.5, (g.brightness + g.exposure * 0.5) / 150));
  const contrast = Math.max(0.4, Math.min(2.2, 1 + g.contrast / 100));
  const saturation = Math.max(0, Math.min(2.5, 1 + g.saturation / 100));
  const filters: string[] = [
    `eq=brightness=${brightness.toFixed(3)}:contrast=${contrast.toFixed(3)}:saturation=${saturation.toFixed(3)}`,
  ];
  if (Math.abs(g.temperature) > 3 || Math.abs(g.tint) > 3) {
    const rs = (g.temperature / 250).toFixed(3);
    const bs = (-g.temperature / 250).toFixed(3);
    const gs = (-g.tint / 250).toFixed(3);
    filters.push(`colorbalance=rs=${rs}:gs=${gs}:bs=${bs}`);
  }
  if ((g.sharpen || 0) > 5) {
    const amt = Math.min(1.5, ((g.sharpen || 0) / 100) * 1.3).toFixed(2);
    filters.push(`unsharp=5:5:${amt}:5:5:0.0`);
  }
  return filters.join(',');
}

function buildClipTransformAndEffects(clip: TimelineClip, width: number, height: number, fps: number): string[] {
  const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
  const parts: string[] = [];

  if (clip.reversed) {
    parts.push('reverse');
  }
  parts.push(`setpts=(PTS-STARTPTS)/${speed.toFixed(3)}`);

  if (clip.crop && (clip.crop.width < 0.99 || clip.crop.height < 0.99)) {
    const cw = Math.max(0.2, Math.min(1, clip.crop.width));
    const ch = Math.max(0.2, Math.min(1, clip.crop.height));
    const cx = Math.max(0, Math.min(1 - cw, clip.crop.x));
    const cy = Math.max(0, Math.min(1 - ch, clip.crop.y));
    parts.push(`crop=iw*${cw.toFixed(2)}:ih*${ch.toFixed(2)}:iw*${cx.toFixed(2)}:ih*${cy.toFixed(2)}`);
  }

  parts.push(`scale=${width}:${height}:force_original_aspect_ratio=increase`, `crop=${width}:${height}`, 'setsar=1', `fps=${fps}`);

  if (clip.flipX) parts.push('hflip');
  if (clip.flipY) parts.push('vflip');
  if (Math.abs(clip.rotation) > 1) {
    const rad = ((clip.rotation * Math.PI) / 180).toFixed(4);
    parts.push(`rotate=${rad}:fillcolor=black@0`);
  }

  parts.push(buildEqFilter(clip));

  if (clip.effectPreset === 'blur') {
    const r = Math.max(2, Math.round(((clip.effectIntensity ?? 45) / 100) * 10));
    parts.push(`boxblur=${r}:1`);
  } else if (clip.effectPreset === 'film-grain') {
    const str = Math.max(5, Math.round(((clip.effectIntensity ?? 45) / 100) * 28));
    parts.push(`noise=alls=${str}:allf=t+u`);
  } else if (clip.effectPreset === 'glow') {
    parts.push('eq=brightness=0.05:saturation=1.18');
  } else if (clip.effectPreset === 'motion-blur') {
    parts.push('tmix=frames=3:weights="1 2 1"');
  }

  return parts;
}

export async function renderProjectToMp4(params: {
  project: Project;
  settings: ExportSettings;
  outPath: string;
  onProgress: (progress: number, stage: string) => void;
  abortSignal?: AbortSignal;
}): Promise<{ sizeBytes: number; width: number; height: number; duration: number }> {
  ensureDirectories();
  const { project, settings, outPath, onProgress, abortSignal } = params;
  const { width, height } = getResolutionDimensions(
    settings.resolution,
    settings.aspectRatio,
    settings.customWidth ?? project.customWidth,
    settings.customHeight ?? project.customHeight,
  );
  const fps = settings.fps;
  const format = settings.format === 'mov' ? 'mov' : 'mp4';

  const assetMap = new Map<string, MediaAsset>();
  for (const a of project.assets) assetMap.set(a.id, a);

  const mainClips = project.clips
    .filter((c) => c.trackId === 'track-main')
    .sort((a, b) => a.startTime - b.startTime);

  const brollClips = project.clips
    .filter((c) => c.trackId === 'track-broll')
    .sort((a, b) => a.startTime - b.startTime);

  const textClips = project.clips.filter((c) => c.trackId === 'track-text' && (c.textConfig?.text || c.motionGraphic));
  const audioClips = project.clips.filter(
    (c) => (c.trackId === 'track-voice' || c.trackId === 'track-music') && assetMap.has(c.assetId),
  );

  const totalDuration = Math.max(2, getProjectDuration(project.clips, project.captions));
  const tempJobDir = path.join(WORK_ROOT, `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  fs.mkdirSync(tempJobDir, { recursive: true });

  const runFfmpeg = (args: string[], expectedSec: number, stageLabel: string, basePct: number, spanPct: number) =>
    new Promise<void>((resolve, reject) => {
      const proc = spawn('ffmpeg', args);
      let stderrTail = '';

      const onAbort = () => {
        proc.kill('SIGKILL');
        reject(new Error('Export cancelled by user.'));
      };
      if (abortSignal) {
        if (abortSignal.aborted) {
          proc.kill('SIGKILL');
          return reject(new Error('Export cancelled by user.'));
        }
        abortSignal.addEventListener('abort', onAbort, { once: true });
      }

      proc.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString();
        stderrTail = (stderrTail + text).slice(-2000);
        const m = text.match(/time=(\d+):(\d+):([0-9.]+)/);
        if (m && expectedSec > 0) {
          const cur = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
          const ratio = Math.max(0, Math.min(1, cur / expectedSec));
          onProgress(Math.round(basePct + ratio * spanPct), stageLabel);
        }
      });

      proc.on('close', (code) => {
        abortSignal?.removeEventListener('abort', onAbort);
        if (code === 0) resolve();
        else reject(new Error(`FFmpeg render failed (code ${code}): ${stderrTail.slice(-300)}`));
      });

      proc.on('error', (err) => {
        abortSignal?.removeEventListener('abort', onAbort);
        reject(err);
      });
    });

  try {
    onProgress(5, 'Preparing timeline segments');
    const segmentPaths: string[] = [];

    if (mainClips.length === 0) {
      const baseBlank = path.join(tempJobDir, 'base_blank.mp4');
      await runFfmpeg(
        [
          '-y',
          '-f',
          'lavfi',
          '-i',
          `color=c=#0B0C10:s=${width}x${height}:r=${fps}:d=${totalDuration.toFixed(2)}`,
          '-f',
          'lavfi',
          '-i',
          `anullsrc=r=44100:cl=stereo:d=${totalDuration.toFixed(2)}`,
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-shortest',
          baseBlank,
        ],
        totalDuration,
        'Generating base canvas',
        5,
        25,
      );
      segmentPaths.push(baseBlank);
    } else {
      for (let i = 0; i < mainClips.length; i++) {
        const clip = mainClips[i];
        const asset = assetMap.get(clip.assetId);
        const filePath = asset ? resolveAssetPath(asset.url) : null;
        if (!asset || !filePath) continue;

        const segOut = path.join(tempJobDir, `seg_${i}.mp4`);
        const clipDur = Math.max(0.3, clip.duration);
        const speed = Math.max(0.25, Math.min(4, clip.speed || 1));

        const vfParts = buildClipTransformAndEffects(clip, width, height, fps);

        if (clip.transitionIn === 'fade' || clip.fadeIn > 0) {
          const fd = Math.min(clipDur / 2, Math.max(clip.fadeIn, clip.transitionInDuration || 0.35));
          if (fd > 0.05) vfParts.push(`fade=t=in:st=0:d=${fd.toFixed(2)}`);
        }
        if (clip.transitionOut === 'fade' || clip.fadeOut > 0) {
          const fd = Math.min(clipDur / 2, Math.max(clip.fadeOut, clip.transitionOutDuration || 0.35));
          if (fd > 0.05) vfParts.push(`fade=t=out:st=${Math.max(0, clipDur - fd).toFixed(2)}:d=${fd.toFixed(2)}`);
        }
        vfParts.push('format=yuv420p');

        const inputArgs: string[] =
          asset.kind === 'image'
            ? ['-loop', '1', '-t', clipDur.toFixed(2), '-i', filePath]
            : [
                '-stream_loop',
                '-1',
                '-ss',
                Math.max(0, clip.sourceStart).toFixed(2),
                '-t',
                (clipDur * speed).toFixed(2),
                '-i',
                filePath,
              ];

        const hasEmbeddedAudio = asset.kind === 'video' && asset.hasAudio && clip.volume > 0.01 && !clip.reversed;
        const audioCleanupFilters: string[] = [];
        if (clip.audioCleanup?.highpass) audioCleanupFilters.push('highpass=f=85');
        if (clip.audioCleanup?.noiseReduction) audioCleanupFilters.push('afftdn=nf=-24');
        if (clip.audioCleanup?.voiceEnhance) audioCleanupFilters.push('equalizer=f=3000:width_type=o:width=2:g=3');
        const audioExtra = audioCleanupFilters.length > 0 ? `,${audioCleanupFilters.join(',')}` : '';

        const args = [
          '-y',
          ...inputArgs,
          '-f',
          'lavfi',
          '-i',
          `anullsrc=r=44100:cl=stereo:d=${clipDur.toFixed(2)}`,
          '-filter_complex',
          hasEmbeddedAudio
            ? `[0:v]${vfParts.join(',')}[v];[0:a]atrim=0:${(clipDur * speed).toFixed(2)},asetpts=PTS-STARTPTS,volume=${clip.volume.toFixed(2)}${audioExtra},aresample=44100[a]`
            : `[0:v]${vfParts.join(',')}[v];[1:a]atrim=0:${clipDur.toFixed(2)}[a]`,
          '-map',
          '[v]',
          '-map',
          '[a]',
          '-t',
          clipDur.toFixed(2),
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-crf',
          '21',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          segOut,
        ];

        const basePct = 10 + Math.round((i / mainClips.length) * 35);
        const spanPct = Math.max(5, Math.round(35 / mainClips.length));
        await runFfmpeg(args, clipDur, `Rendering clip ${i + 1} of ${mainClips.length}`, basePct, spanPct);
        segmentPaths.push(segOut);
      }
    }

    if (segmentPaths.length === 0) {
      throw new Error('No playable media clips could be resolved on the timeline.');
    }

    onProgress(48, 'Assembling video track');
    const baseTrackPath = path.join(tempJobDir, 'base_track.mp4');
    if (segmentPaths.length === 1) {
      fs.copyFileSync(segmentPaths[0], baseTrackPath);
    } else {
      const concatListPath = path.join(tempJobDir, 'concat.txt');
      fs.writeFileSync(
        concatListPath,
        segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      );
      await runFfmpeg(
        ['-y', '-f', 'concat', '-safe', '0', '-i', concatListPath, '-c', 'copy', baseTrackPath],
        totalDuration,
        'Concatenating timeline scenes',
        48,
        12,
      );
    }

    onProgress(62, 'Compositing overlays, chroma key, motion graphics, and audio');
    const finalInputs: string[] = ['-y', '-i', baseTrackPath];
    const filterSteps: string[] = [];
    let currentVideoLabel = '[0:v]';
    let nextInputIdx = 1;

    for (let i = 0; i < brollClips.length; i++) {
      const bClip = brollClips[i];
      const bAsset = assetMap.get(bClip.assetId);
      const bPath = bAsset ? resolveAssetPath(bAsset.url) : null;
      if (!bAsset || !bPath) continue;

      const idx = nextInputIdx++;
      if (bAsset.kind === 'image') {
        finalInputs.push('-loop', '1', '-t', bClip.duration.toFixed(2), '-i', bPath);
      } else {
        finalInputs.push('-stream_loop', '-1', '-t', bClip.duration.toFixed(2), '-i', bPath);
      }

      const bScaled = `[br_s_${i}]`;
      const outLabel = `[v_br_${i}]`;
      const endT = (bClip.startTime + bClip.duration).toFixed(2);
      const chromaClause =
        bClip.chromaKey?.enabled
          ? `,colorkey=${(bClip.chromaKey.color || '#00FF00').replace('#', '0x')}:${(bClip.chromaKey.similarity ?? 0.22).toFixed(2)}:${(bClip.chromaKey.blend ?? 0.08).toFixed(2)}`
          : '';
      filterSteps.push(
        `[${idx}:v]setpts=PTS-STARTPTS+${bClip.startTime.toFixed(2)}/TB,scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},${buildEqFilter(bClip)}${chromaClause}${bScaled}`,
      );
      filterSteps.push(
        `${currentVideoLabel}${bScaled}overlay=0:0:enable='between(t,${bClip.startTime.toFixed(2)},${endT})':eof_action=pass${outLabel}`,
      );
      currentVideoLabel = outLabel;
    }

    const drawTextClauses: string[] = [];
    if (fs.existsSync(FONT_PATH)) {
      for (const tc of textClips) {
        const start = tc.startTime.toFixed(2);
        const end = (tc.startTime + tc.duration).toFixed(2);
        if (tc.motionGraphic) {
          const mg = tc.motionGraphic;
          const title = escapeDrawtext(mg.title);
          const sub = escapeDrawtext(mg.subtitle);
          const isLower = mg.templateId === 'lower-third';
          const boxY = isLower ? `h*0.74` : `h*0.36`;
          const boxH = isLower ? Math.round(height * 0.14) : Math.round(height * 0.24);
          const fontSize = Math.max(20, Math.round(height * (isLower ? 0.036 : 0.048)));
          const subSize = Math.max(15, Math.round(height * 0.025));
          drawTextClauses.push(
            `drawbox=x=w*0.08:y=${boxY}:w=w*0.84:h=${boxH}:color=${mg.backgroundColor?.startsWith('#') ? mg.backgroundColor : '#0F172A'}@0.86:t=fill:enable='between(t,${start},${end})'`,
            `drawbox=x=w*0.08:y=${boxY}:w=8:h=${boxH}:color=${mg.accentColor || '#3B82F6'}@1:t=fill:enable='between(t,${start},${end})'`,
            `drawtext=fontfile='${HINDI_FONT_PATH}':text='${title}':fontsize=${fontSize}:fontcolor=${mg.primaryColor || 'white'}:x=w*0.11:y=${boxY}+${Math.round(boxH * 0.24)}:enable='between(t,${start},${end})'`,
            `drawtext=fontfile='${HINDI_FONT_PATH}':text='${sub}':fontsize=${subSize}:fontcolor=#93C5FD:x=w*0.11:y=${boxY}+${Math.round(boxH * 0.62)}:enable='between(t,${start},${end})'`,
          );
        } else if (tc.textConfig?.text) {
          const cfg = tc.textConfig;
          const txt = escapeDrawtext(cfg.text);
          const fontSize = Math.max(18, Math.round((cfg.fontSize / 1080) * height * 1.1));
          const xExpr = `(w-text_w)*${Math.max(0.05, Math.min(0.95, cfg.x)).toFixed(2)}`;
          const yExpr = `(h-text_h)*${Math.max(0.08, Math.min(0.92, cfg.y)).toFixed(2)}`;
          const hasHindi = /[\u0900-\u097F]/.test(cfg.text);
          const fPath = hasHindi ? HINDI_FONT_PATH : FONT_PATH;
          drawTextClauses.push(
            `drawtext=fontfile='${fPath}':text='${txt}':fontsize=${fontSize}:fontcolor=${cfg.color || 'white'}:borderw=${Math.max(1, Math.round(cfg.strokeWidth / 2))}:bordercolor=${cfg.strokeColor || 'black'}:x=${xExpr}:y=${yExpr}:enable='between(t,${start},${end})'`,
          );
        }
      }

      if (settings.includeCaptions && project.captions.length > 0) {
        const capSize = Math.max(20, Math.round(height * 0.036));
        for (const cap of project.captions) {
          const txt = escapeDrawtext(cap.text);
          const yPos = cap.position === 'top' ? 'h*0.12' : cap.position === 'center' ? '(h-text_h)/2' : 'h*0.84';
          const fPath = /[\u0900-\u097F]/.test(cap.text) ? HINDI_FONT_PATH : FONT_PATH;
          drawTextClauses.push(
            `drawtext=fontfile='${fPath}':text='${txt}':fontsize=${capSize}:fontcolor=white:box=1:boxcolor=black@0.58:boxborderw=10:x=(w-text_w)/2:y=${yPos}:enable='between(t,${cap.startTime.toFixed(2)},${cap.endTime.toFixed(2)})'`,
          );
        }
      }
    }

    if (drawTextClauses.length > 0) {
      const txtOut = '[v_txt]';
      filterSteps.push(`${currentVideoLabel}${drawTextClauses.join(',')}${txtOut}`);
      currentVideoLabel = txtOut;
    }

    const audioLabels: string[] = ['[0:a]'];
    for (let i = 0; i < audioClips.length; i++) {
      const aClip = audioClips[i];
      const aAsset = assetMap.get(aClip.assetId);
      const aPath = aAsset ? resolveAssetPath(aAsset.url) : null;
      if (!aAsset || !aPath) continue;

      const idx = nextInputIdx++;
      finalInputs.push('-i', aPath);
      const delayMs = Math.max(0, Math.round(aClip.startTime * 1000));
      const aLbl = `[aud_${i}]`;
      const fadeInFilter = aClip.fadeIn > 0.05 ? `,afade=t=in:st=0:d=${aClip.fadeIn.toFixed(2)}` : '';
      const fadeOutFilter =
        aClip.fadeOut > 0.05
          ? `,afade=t=out:st=${Math.max(0, aClip.duration - aClip.fadeOut).toFixed(2)}:d=${aClip.fadeOut.toFixed(2)}`
          : '';
      const cleanFilters: string[] = [];
      if (aClip.audioCleanup?.highpass) cleanFilters.push(',highpass=f=85');
      if (aClip.audioCleanup?.noiseReduction) cleanFilters.push(',afftdn=nf=-24');
      if (aClip.audioCleanup?.voiceEnhance) cleanFilters.push(',equalizer=f=3000:width_type=o:width=2:g=3');

      filterSteps.push(
        `[${idx}:a]atrim=${aClip.sourceStart.toFixed(2)}:${(aClip.sourceStart + aClip.duration).toFixed(2)},asetpts=PTS-STARTPTS,volume=${aClip.volume.toFixed(2)}${cleanFilters.join('')}${fadeInFilter}${fadeOutFilter},adelay=${delayMs}|${delayMs},aresample=44100${aLbl}`,
      );
      audioLabels.push(aLbl);
    }

    const finalAudioLabel = '[a_mix]';
    if (audioLabels.length === 1) {
      filterSteps.push(`${audioLabels[0]}anull${finalAudioLabel}`);
    } else {
      filterSteps.push(
        `${audioLabels.join('')}amix=inputs=${audioLabels.length}:duration=first:dropout_transition=2:normalize=0${finalAudioLabel}`,
      );
    }

    const args = [
      ...finalInputs,
      '-filter_complex',
      filterSteps.join(';'),
      '-map',
      currentVideoLabel,
      '-map',
      finalAudioLabel,
      '-t',
      totalDuration.toFixed(2),
      '-c:v',
      'libx264',
      '-preset',
      width >= 2560 ? 'ultrafast' : 'veryfast',
      '-crf',
      width >= 2560 ? '22' : '20',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      ...(format === 'mov' ? ['-f', 'mov'] : ['-movflags', '+faststart']),
      outPath,
    ];

    await runFfmpeg(args, totalDuration, `Encoding final ${format.toUpperCase()} (${width}x${height})`, 62, 33);

    onProgress(96, `Verifying rendered ${format.toUpperCase()} integrity`);
    const verified = await probeMedia(outPath);
    if (!fs.existsSync(outPath) || verified.sizeBytes < 1024) {
      throw new Error('Rendered file failed verification check.');
    }

    onProgress(100, 'Export verified and ready');
    return {
      sizeBytes: verified.sizeBytes,
      width: verified.width,
      height: verified.height,
      duration: verified.duration,
    };
  } finally {
    fs.rmSync(tempJobDir, { recursive: true, force: true });
  }
}
