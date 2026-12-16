import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  ExportSettings,
  MediaAsset,
  Project,
  TimelineClip,
} from '../src/engine/types.ts';
import { getProjectDuration, getResolutionDimensions } from '../src/engine/timelineMath.ts';
import type { ProbeSummary } from './gemini.ts';

const execFileAsync = promisify(execFile);

export const WORK_ROOT = path.join(os.tmpdir(), 'referencecut_ai');
export const SAMPLES_DIR = path.join(WORK_ROOT, 'samples');
export const UPLOADS_DIR = path.join(WORK_ROOT, 'uploads');
export const EXPORTS_DIR = path.join(WORK_ROOT, 'exports');

const FONT_PATH = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf';

export function ensureDirectories(): void {
  for (const dir of [WORK_ROOT, SAMPLES_DIR, UPLOADS_DIR, EXPORTS_DIR]) {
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

export function cleanupOldTempFiles(maxAgeMs = 4 * 60 * 60 * 1000): void {
  const now = Date.now();
  for (const dir of [UPLOADS_DIR, EXPORTS_DIR]) {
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

    // Simple energy-onset beat detection in 50ms windows
    const winSize = Math.floor(sampleRate * 0.05); // 50ms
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
    zoomExpr: "min(zoom+0.0014,1.18)",
  },
  {
    id: 'sample-creator-desk',
    name: 'Director Studio Clip.mp4',
    imageFile: 'sample_creator_studio_1797433909274.jpg',
    mp4Name: 'director_studio_clip.mp4',
    bpm: 108,
    zoomExpr: "min(zoom+0.0010,1.14)",
  },
  {
    id: 'sample-alpine-ridge',
    name: 'Alpine Aerial Footage.mp4',
    imageFile: 'sample_mountain_action_1797433909701.jpg',
    mp4Name: 'alpine_aerial_footage.mp4',
    bpm: 92,
    zoomExpr: "if(eq(on,1),1.16,max(zoom-0.0010,1.0))",
  },
  {
    id: 'sample-audio-gear',
    name: 'Studio Gear B-Roll.mp4',
    imageFile: 'sample_product_macro_1797433912016.jpg',
    mp4Name: 'studio_gear_broll.mp4',
    bpm: 120,
    zoomExpr: "min(zoom+0.0012,1.15)",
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

  // Generate 1 standalone 12-second 124 BPM synth beat track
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

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/\n/g, ' ');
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
  return filters.join(',');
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
  const { width, height } = getResolutionDimensions(settings.resolution, settings.aspectRatio);
  const fps = settings.fps;

  const assetMap = new Map<string, MediaAsset>();
  for (const a of project.assets) assetMap.set(a.id, a);

  const mainClips = project.clips
    .filter((c) => c.trackId === 'track-main')
    .sort((a, b) => a.startTime - b.startTime);

  const brollClips = project.clips
    .filter((c) => c.trackId === 'track-broll')
    .sort((a, b) => a.startTime - b.startTime);

  const textClips = project.clips.filter((c) => c.trackId === 'track-text' && c.textConfig?.text);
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
      // Render clean dark base canvas if only B-roll/text exists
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
        const gradeFilter = buildEqFilter(clip);

        const vfParts = [
          `setpts=(PTS-STARTPTS)/${speed.toFixed(3)}`,
          `scale=${width}:${height}:force_original_aspect_ratio=increase`,
          `crop=${width}:${height}`,
          'setsar=1',
          `fps=${fps}`,
          gradeFilter,
        ];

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

        // Add silent fallback audio stream for uniform concat
        const hasEmbeddedAudio = asset.kind === 'video' && asset.hasAudio && clip.volume > 0.01;
        const args = [
          '-y',
          ...inputArgs,
          '-f',
          'lavfi',
          '-i',
          `anullsrc=r=44100:cl=stereo:d=${clipDur.toFixed(2)}`,
          '-filter_complex',
          hasEmbeddedAudio
            ? `[0:v]${vfParts.join(',')}[v];[0:a]atrim=0:${(clipDur * speed).toFixed(2)},asetpts=PTS-STARTPTS,volume=${clip.volume.toFixed(2)},aresample=44100[a]`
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

    // Concatenate main track segments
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

    // Composite B-Roll, Text Overlays, Captions, and Audio Mix in final pass
    onProgress(62, 'Compositing overlays, captions, and audio');
    const finalInputs: string[] = ['-y', '-i', baseTrackPath];
    const filterSteps: string[] = [];
    let currentVideoLabel = '[0:v]';
    let nextInputIdx = 1;

    // B-roll overlays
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
      filterSteps.push(
        `[${idx}:v]setpts=PTS-STARTPTS+${bClip.startTime.toFixed(2)}/TB,scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},${buildEqFilter(bClip)}${bScaled}`,
      );
      filterSteps.push(
        `${currentVideoLabel}${bScaled}overlay=0:0:enable='between(t,${bClip.startTime.toFixed(2)},${endT})':eof_action=pass${outLabel}`,
      );
      currentVideoLabel = outLabel;
    }

    // Text overlays and captions (no app watermark!)
    const drawTextClauses: string[] = [];
    if (fs.existsSync(FONT_PATH)) {
      for (const tc of textClips) {
        const cfg = tc.textConfig!;
        const txt = escapeDrawtext(cfg.text);
        const start = tc.startTime.toFixed(2);
        const end = (tc.startTime + tc.duration).toFixed(2);
        const fontSize = Math.max(18, Math.round((cfg.fontSize / 1080) * height * 1.1));
        const xExpr = `(w-text_w)*${Math.max(0.05, Math.min(0.95, cfg.x)).toFixed(2)}`;
        const yExpr = `(h-text_h)*${Math.max(0.08, Math.min(0.92, cfg.y)).toFixed(2)}`;
        drawTextClauses.push(
          `drawtext=fontfile='${FONT_PATH}':text='${txt}':fontsize=${fontSize}:fontcolor=${cfg.color || 'white'}:borderw=${Math.max(1, Math.round(cfg.strokeWidth / 2))}:bordercolor=${cfg.strokeColor || 'black'}:x=${xExpr}:y=${yExpr}:enable='between(t,${start},${end})'`,
        );
      }

      if (settings.includeCaptions && project.captions.length > 0) {
        const capSize = Math.max(20, Math.round(height * 0.036));
        for (const cap of project.captions) {
          const txt = escapeDrawtext(cap.text);
          const yPos = cap.position === 'top' ? 'h*0.12' : cap.position === 'center' ? '(h-text_h)/2' : 'h*0.84';
          drawTextClauses.push(
            `drawtext=fontfile='${FONT_PATH}':text='${txt}':fontsize=${capSize}:fontcolor=white:box=1:boxcolor=black@0.58:boxborderw=10:x=(w-text_w)/2:y=${yPos}:enable='between(t,${cap.startTime.toFixed(2)},${cap.endTime.toFixed(2)})'`,
          );
        }
      }
    }

    if (drawTextClauses.length > 0) {
      const txtOut = '[v_txt]';
      filterSteps.push(`${currentVideoLabel}${drawTextClauses.join(',')}${txtOut}`);
      currentVideoLabel = txtOut;
    }

    // Audio mix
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
      filterSteps.push(
        `[${idx}:a]atrim=${aClip.sourceStart.toFixed(2)}:${(aClip.sourceStart + aClip.duration).toFixed(2)},asetpts=PTS-STARTPTS,volume=${aClip.volume.toFixed(2)}${fadeInFilter}${fadeOutFilter},adelay=${delayMs}|${delayMs},aresample=44100${aLbl}`,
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
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      outPath,
    ];

    await runFfmpeg(args, totalDuration, 'Encoding final MP4 (H.264 + AAC)', 62, 33);

    onProgress(96, 'Verifying rendered MP4 integrity');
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
