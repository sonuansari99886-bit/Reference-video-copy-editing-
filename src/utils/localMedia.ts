import { buildTimelineFromBlueprint } from '../engine/timelineMath';
import type {
  BrollSuggestion,
  CaptionSegment,
  EditingIntensity,
  MediaAsset,
  MediaKind,
  ReferenceBlueprint,
  TimelineClip,
} from '../engine/types';

export const BUNDLED_SAMPLE_ASSETS: MediaAsset[] = [
  {
    id: 'sample-tokyo-night',
    name: 'Tokyo Rain Reference.mp4',
    kind: 'video',
    url: './samples/tokyo_rain_reference.mp4',
    thumbnailUrl: './src/assets/images/sample_urban_tech_1797433909195.jpg',
    duration: 4,
    width: 960,
    height: 540,
    fps: 25,
    hasAudio: true,
    waveform: [0.92, 0.56, 0.41, 0.95, 0.87, 0.52, 0.39, 0.96, 0.81, 0.51, 0.38, 0.97, 0.74, 0.48, 0.37, 0.98],
    beats: [0.48, 0.96, 1.44, 1.92, 2.4, 2.88, 3.36, 3.84],
    source: 'sample',
    mimeType: 'video/mp4',
  },
  {
    id: 'sample-creator-desk',
    name: 'Director Studio Clip.mp4',
    kind: 'video',
    url: './samples/director_studio_clip.mp4',
    thumbnailUrl: './src/assets/images/sample_creator_studio_1797433909274.jpg',
    duration: 4,
    width: 960,
    height: 540,
    fps: 25,
    hasAudio: true,
    waveform: [0.88, 0.54, 0.38, 0.91, 0.79, 0.49, 0.36, 0.93, 0.74, 0.45, 0.34, 0.95, 0.71, 0.44, 0.33, 0.94],
    beats: [0.55, 1.1, 1.65, 2.2, 2.75, 3.3, 3.85],
    source: 'sample',
    mimeType: 'video/mp4',
  },
  {
    id: 'sample-alpine-ridge',
    name: 'Alpine Aerial Footage.mp4',
    kind: 'video',
    url: './samples/alpine_aerial_footage.mp4',
    thumbnailUrl: './src/assets/images/sample_mountain_action_1797433909701.jpg',
    duration: 4,
    width: 960,
    height: 540,
    fps: 25,
    hasAudio: true,
    waveform: [0.84, 0.51, 0.37, 0.89, 0.72, 0.46, 0.35, 0.9, 0.69, 0.44, 0.33, 0.91, 0.67, 0.42, 0.32, 0.88],
    beats: [0.65, 1.3, 1.95, 2.6, 3.25, 3.9],
    source: 'sample',
    mimeType: 'video/mp4',
  },
  {
    id: 'sample-audio-gear',
    name: 'Studio Gear B-Roll.mp4',
    kind: 'video',
    url: './samples/studio_gear_broll.mp4',
    thumbnailUrl: './src/assets/images/sample_product_macro_1797433912016.jpg',
    duration: 4,
    width: 960,
    height: 540,
    fps: 25,
    hasAudio: true,
    waveform: [0.95, 0.59, 0.42, 0.96, 0.89, 0.55, 0.41, 0.97, 0.85, 0.52, 0.39, 0.96, 0.79, 0.5, 0.38, 0.94],
    beats: [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5],
    source: 'sample',
    mimeType: 'video/mp4',
  },
  {
    id: 'sample-beat-124',
    name: 'Pulse Beat 124 BPM (Royalty-Free).m4a',
    kind: 'audio',
    url: './samples/reference_pulse_124bpm.m4a',
    duration: 8,
    hasAudio: true,
    waveform: [0.9, 0.78, 0.64, 0.91, 0.72, 0.56, 0.89, 0.75, 0.61, 0.94, 0.71, 0.55, 0.88, 0.74, 0.6, 0.92],
    beats: [0.48, 0.96, 1.45, 1.93, 2.42, 2.9, 3.39, 3.87, 4.35, 4.84, 5.32, 5.81, 6.29, 6.77, 7.26, 7.74],
    source: 'sample',
    mimeType: 'audio/mp4',
  },
];

function inferMediaKind(file: File | Blob, name: string): MediaKind {
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('audio/')) return 'audio';
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('video/')) return 'video';
  const lower = name.toLowerCase();
  if (/\.(mp3|wav|m4a|ogg|aac|flac)$/.test(lower)) return 'audio';
  if (/\.(jpg|jpeg|png|webp|gif)$/.test(lower)) return 'image';
  return 'video';
}

export async function inspectLocalMediaFile(
  file: File | Blob,
  filename?: string,
  source: MediaAsset['source'] = 'upload',
): Promise<MediaAsset> {
  const name = filename || (file instanceof File ? file.name : 'recording.webm');
  const kind = inferMediaKind(file, name);
  const objectUrl = URL.createObjectURL(file);

  let duration = 5;
  let width = 1280;
  let height = 720;
  let thumbnailUrl: string | undefined;

  if (kind === 'image') {
    thumbnailUrl = objectUrl;
    await new Promise<void>((resolve) => {
      const img = new Image();
      const timer = window.setTimeout(resolve, 2500);
      img.onload = () => {
        window.clearTimeout(timer);
        if (img.naturalWidth > 0) width = img.naturalWidth;
        if (img.naturalHeight > 0) height = img.naturalHeight;
        resolve();
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve();
      };
      img.src = objectUrl;
    });
  } else if (kind === 'audio') {
    await new Promise<void>((resolve) => {
      const audio = document.createElement('audio');
      const timer = window.setTimeout(resolve, 2500);
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          duration = Number(audio.duration.toFixed(2));
        }
        resolve();
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        resolve();
      };
      audio.src = objectUrl;
    });
  } else {
    await new Promise<void>((resolve) => {
      const video = document.createElement('video');
      const timer = window.setTimeout(resolve, 3500);
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        if (Number.isFinite(video.duration) && video.duration > 0) {
          duration = Number(video.duration.toFixed(2));
        }
        if (video.videoWidth > 0) width = video.videoWidth;
        if (video.videoHeight > 0) height = video.videoHeight;
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 320;
          canvas.height = Math.max(180, Math.round((320 * height) / Math.max(1, width)));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            thumbnailUrl = canvas.toDataURL('image/jpeg', 0.72);
          }
        } catch {
          // Ignore canvas frame capture error
        }
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.src = objectUrl;
    });
  }

  return {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    kind,
    url: objectUrl,
    thumbnailUrl,
    duration,
    width: kind === 'audio' ? undefined : width,
    height: kind === 'audio' ? undefined : height,
    fps: kind === 'video' ? 30 : undefined,
    hasAudio: kind === 'audio' || kind === 'video',
    waveform:
      kind === 'audio' || kind === 'video'
        ? Array.from({ length: 32 }, (_, i) => Number((0.25 + 0.55 * Math.abs(Math.sin(i * 0.55))).toFixed(2)))
        : undefined,
    source,
    sizeBytes: file.size,
    mimeType: file.type || undefined,
  };
}

export async function analyzeReferenceLocally(params: {
  assetUrl: string;
  assetName: string;
}): Promise<{ blueprint: ReferenceBlueprint; warning: string }> {
  let duration = 6;
  await new Promise<void>((resolve) => {
    const video = document.createElement('video');
    const timer = window.setTimeout(resolve, 2500);
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      if (Number.isFinite(video.duration) && video.duration > 0) {
        duration = Number(video.duration.toFixed(2));
      }
      resolve();
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      resolve();
    };
    video.src = params.assetUrl;
  });

  const segmentCount = 4;
  const segLen = Number(Math.max(0.8, duration / segmentCount).toFixed(2));
  const transitions = ['none', 'dissolve', 'zoom-in', 'slide-left'] as const;
  const zooms = ['slow-zoom-in', 'none', 'zoom-out', 'punch-zoom'] as const;
  const movements = ['push-in', 'static', 'pan-right', 'handheld'] as const;
  const labels = ['Hook Opening', 'Main Rhythm Cut', 'B-Roll Accent', 'Closing Beat'];

  const scenes: ReferenceBlueprint['scenes'] = Array.from({ length: segmentCount }, (_, idx) => {
    const startTime = Number((idx * segLen).toFixed(2));
    const endTime = Number(Math.min(duration, (idx + 1) * segLen).toFixed(2));
    return {
      id: `local-sc-${idx + 1}`,
      label: labels[idx] || `Scene ${idx + 1}`,
      startTime,
      endTime: endTime > startTime ? endTime : Number((startTime + 1).toFixed(2)),
      transition: transitions[idx % transitions.length],
      zoomPattern: zooms[idx % zooms.length],
      cameraMovement: movements[idx % movements.length],
      speedFactor: idx === 2 ? 0.85 : 1,
      brollSuggested: idx === 2,
      textOverlaySuggested: idx === 0 ? 'Key Hook' : undefined,
    };
  });

  const bpm = 120;
  const beatCount = Math.max(4, Math.floor(duration * 2));
  const beatPositions = Array.from({ length: beatCount }, (_, i) => Number(((i + 1) * 0.5).toFixed(2)));

  return {
    blueprint: {
      id: `bp-local-${Date.now()}`,
      name: `${params.assetName.replace(/\.[^.]+$/, '')} Style`,
      sourceVideoName: params.assetName,
      duration,
      bpm,
      beatPositions,
      avgShotDuration: segLen,
      cutFrequency: segLen < 1.6 ? 'fast' : 'moderate',
      scenes,
      colorProfile: {
        mood: 'Studio Contrast',
        palette: ['#0E1424', '#2563EB', '#F59E0B', '#1F2937'],
        grade: {
          exposure: 4,
          brightness: 2,
          contrast: 16,
          saturation: 10,
          temperature: -4,
          tint: 0,
          highlights: 6,
          shadows: -8,
          lutName: 'Studio Clean',
        },
      },
      textStyle: {
        animation: 'pop',
        placement: 'bottom',
        description: 'Bold bottom pop captions synced to beat cuts.',
      },
      brollDensity: 'medium',
      summary: `On-device pacing blueprint derived from ${params.assetName} (${duration.toFixed(1)}s, ${bpm} BPM rhythmic pacing).`,
      analyzedAt: new Date().toISOString(),
      analysisSource: 'ffprobe-heuristic',
    },
    warning:
      'Running in standalone on-device mode (no backend server connected). Configure an HTTPS Backend URL in Studio Settings for cloud Gemini Vision + FFmpeg analysis.',
  };
}

export function suggestBrollLocally(params: {
  scriptText: string;
  availableAssets: Array<{ id: string; name: string; kind: string }>;
}): { suggestions: BrollSuggestion[]; source: string } {
  const sentences = params.scriptText
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const suggestions = sentences.slice(0, 5).map((sentence, idx) => {
    const words = sentence
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter((w) => w.length > 3);
    const match = params.availableAssets.find((a) =>
      words.some((w) => a.name.toLowerCase().includes(w)),
    );
    return {
      id: `br-sug-${idx + 1}`,
      sentence,
      startTime: idx * 3,
      endTime: (idx + 1) * 3,
      keywords: words.slice(0, 3),
      recommendedAssetId:
        match?.id || params.availableAssets[idx % Math.max(1, params.availableAssets.length)]?.id,
      reason: 'Matched topic keywords locally on device.',
    };
  });
  return { suggestions, source: 'on-device-keywords' };
}

export function assembleTimelineLocally(params: {
  blueprint: ReferenceBlueprint;
  mainAssets: MediaAsset[];
  brollAssets: MediaAsset[];
  voiceAsset?: MediaAsset;
  musicAsset?: MediaAsset;
  scriptText: string;
  intensity: EditingIntensity;
  targetDuration?: number;
}): { clips: TimelineClip[]; captions: CaptionSegment[]; editingNote?: string } {
  const assembled = buildTimelineFromBlueprint(params);
  return {
    clips: assembled.clips,
    captions: assembled.captions,
    editingNote: 'Assembled locally on device using your reference blueprint, beat markers, and clips.',
  };
}
