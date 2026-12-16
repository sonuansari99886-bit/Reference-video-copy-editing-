import type {
  BrollSuggestion,
  CaptionSegment,
  EditingIntensity,
  ExportSettings,
  MediaAsset,
  Project,
  ReferenceBlueprint,
  RenderJobStatus,
  TimelineClip,
} from '../engine/types';
import { HINDI_TUTORIALS, type TutorialAvailability } from '../engine/tutorials';

export interface TutorialManifestResponse {
  availableCount: number;
  totalCount: number;
  items: Record<string, TutorialAvailability>;
}

export interface ServerCapabilities {
  ok: boolean;
  ffmpegAvailable: boolean;
  geminiConfigured: boolean;
  pexelsConfigured: boolean;
  pixabayConfigured: boolean;
}

const API_BASE =
  ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (!path.startsWith('/')) return path;
  return API_BASE ? `${API_BASE}${path}` : path;
}

async function handleJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed?.error) errMsg = parsed.error;
    } catch {
      // Response body was not JSON
    }
    throw new Error(errMsg);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Expected JSON response from server.');
  }
}

export async function fetchCapabilities(): Promise<ServerCapabilities> {
  const res = await fetch(apiUrl('/api/health'));
  const data = await handleJson<ServerCapabilities>(res);
  if (typeof data?.ok !== 'boolean') {
    throw new Error('Invalid health payload.');
  }
  return data;
}

async function probeBundledTutorialManifest(): Promise<TutorialManifestResponse> {
  const items: Record<string, TutorialAvailability> = {};
  let availableCount = 0;

  try {
    const res = await fetch('./tutorials/manifest.json');
    const data = await handleJson<{ mp4Slugs?: string[] }>(res);
    const availableSlugs = new Set(Array.isArray(data?.mp4Slugs) ? data.mp4Slugs : []);
    for (const lesson of HINDI_TUTORIALS) {
      if (availableSlugs.has(lesson.slug)) {
        availableCount += 1;
        items[lesson.id] = {
          available: true,
          durationSec: 12,
          videoUrl: `./tutorials/${lesson.slug}.mp4`,
          posterUrl: `./tutorials/${lesson.slug}.jpg`,
          vttUrl: `./tutorials/${lesson.slug}.vtt`,
        };
      } else {
        items[lesson.id] = { available: false, durationSec: 0 };
      }
    }
    return {
      availableCount,
      totalCount: HINDI_TUTORIALS.length,
      items,
    };
  } catch {
    for (const lesson of HINDI_TUTORIALS) {
      items[lesson.id] = { available: false, durationSec: 0 };
    }
    return {
      availableCount: 0,
      totalCount: HINDI_TUTORIALS.length,
      items,
    };
  }
}

export async function fetchTutorialManifest(): Promise<TutorialManifestResponse> {
  try {
    const res = await fetch(apiUrl('/api/tutorials/manifest'));
    const data = await handleJson<TutorialManifestResponse>(res);
    if (data && data.items && typeof data.items === 'object') {
      return data;
    }
  } catch {
    // Offline or Capacitor bundled mode: probe bundled static MP4 assets cleanly
  }
  return probeBundledTutorialManifest();
}

export async function fetchSamples(): Promise<MediaAsset[]> {
  const res = await fetch(apiUrl('/api/samples'));
  const data = await handleJson<{ samples?: MediaAsset[] }>(res);
  if (!Array.isArray(data?.samples)) {
    throw new Error('Invalid samples payload.');
  }
  return data.samples.map((s) => ({
    ...s,
    url: apiUrl(s.url),
    thumbnailUrl: s.thumbnailUrl ? apiUrl(s.thumbnailUrl) : s.thumbnailUrl,
  }));
}

export async function uploadMediaFile(
  file: File | Blob,
  filename?: string,
  source: MediaAsset['source'] = 'upload',
): Promise<MediaAsset> {
  const form = new FormData();
  form.append('file', file, filename || (file instanceof File ? file.name : 'recording.webm'));
  form.append('source', source);
  const res = await fetch(apiUrl('/api/media/upload'), {
    method: 'POST',
    body: form,
  });
  const data = await handleJson<{ asset: MediaAsset }>(res);
  return {
    ...data.asset,
    url: apiUrl(data.asset.url),
    thumbnailUrl: data.asset.thumbnailUrl ? apiUrl(data.asset.thumbnailUrl) : data.asset.thumbnailUrl,
  };
}

export async function deleteUploadedMedia(url: string): Promise<void> {
  if (!url.includes('/api/media/file/')) return;
  const filename = url.split('/').pop();
  if (!filename) return;
  await fetch(apiUrl(`/api/media/file/${encodeURIComponent(filename)}`), { method: 'DELETE' });
}

export async function analyzeReferenceVideo(params: {
  assetUrl: string;
  assetName: string;
  useAi: boolean;
}): Promise<{ blueprint: ReferenceBlueprint; warning?: string }> {
  const res = await fetch(apiUrl('/api/analyze/reference'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJson<{ blueprint: ReferenceBlueprint; warning?: string }>(res);
}

export async function assembleAiTimeline(params: {
  blueprint: ReferenceBlueprint;
  mainAssets: MediaAsset[];
  brollAssets: MediaAsset[];
  voiceAsset?: MediaAsset;
  musicAsset?: MediaAsset;
  scriptText: string;
  intensity: EditingIntensity;
  targetDuration?: number;
}): Promise<{ clips: TimelineClip[]; captions: CaptionSegment[]; editingNote?: string }> {
  const res = await fetch(apiUrl('/api/ai/assemble'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJson<{ clips: TimelineClip[]; captions: CaptionSegment[]; editingNote?: string }>(res);
}

export async function fetchBrollSuggestions(params: {
  scriptText: string;
  availableAssets: Array<{ id: string; name: string; kind: string }>;
}): Promise<{ suggestions: BrollSuggestion[]; source: string }> {
  const res = await fetch(apiUrl('/api/ai/broll-suggest'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJson<{ suggestions: BrollSuggestion[]; source: string }>(res);
}

export interface StockVideoItem {
  id: string;
  title: string;
  thumbnailUrl: string;
  videoUrl: string;
  duration: number;
  attribution: string;
}

export async function searchFreeStockMedia(query: string): Promise<{
  configured: boolean;
  provider?: string;
  message?: string;
  items: StockVideoItem[];
}> {
  const res = await fetch(apiUrl(`/api/stock/search?q=${encodeURIComponent(query)}`));
  return handleJson(res);
}

export async function transcribeAudioAsset(assetUrl: string): Promise<string> {
  const res = await fetch(apiUrl('/api/audio/transcribe'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ assetUrl }),
  });
  const data = await handleJson<{ transcript: string }>(res);
  return data.transcript;
}

export async function generateAiVoiceover(params: {
  text: string;
  voice?: string;
  style?: string;
}): Promise<MediaAsset> {
  const res = await fetch(apiUrl('/api/audio/tts'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await handleJson<{ asset: MediaAsset }>(res);
  return {
    ...data.asset,
    url: apiUrl(data.asset.url),
    thumbnailUrl: data.asset.thumbnailUrl ? apiUrl(data.asset.thumbnailUrl) : data.asset.thumbnailUrl,
  };
}

export async function startExportRender(
  project: Project,
  settings: ExportSettings,
): Promise<{ jobId: string; status: RenderJobStatus }> {
  const res = await fetch(apiUrl('/api/export/start'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project, settings }),
  });
  return handleJson(res);
}

export async function getExportStatus(jobId: string): Promise<RenderJobStatus> {
  const res = await fetch(apiUrl(`/api/export/status/${encodeURIComponent(jobId)}`));
  const status = await handleJson<RenderJobStatus>(res);
  return status.outputUrl ? { ...status, outputUrl: apiUrl(status.outputUrl) } : status;
}

export async function cancelExportRender(jobId: string): Promise<RenderJobStatus> {
  const res = await fetch(apiUrl(`/api/export/cancel/${encodeURIComponent(jobId)}`), {
    method: 'POST',
  });
  return handleJson(res);
}

export async function clearServerTempCache(): Promise<void> {
  const res = await fetch(apiUrl('/api/cache/clear'), { method: 'POST' });
  await handleJson(res);
}
