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
import type { TutorialAvailability } from '../engine/tutorials';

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

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchCapabilities(): Promise<ServerCapabilities> {
  const res = await fetch('/api/health');
  return handleJson<ServerCapabilities>(res);
}

export async function fetchTutorialManifest(): Promise<TutorialManifestResponse> {
  const res = await fetch('/api/tutorials/manifest');
  return handleJson<TutorialManifestResponse>(res);
}

export async function fetchSamples(): Promise<MediaAsset[]> {
  const res = await fetch('/api/samples');
  const data = await handleJson<{ samples: MediaAsset[] }>(res);
  return data.samples;
}

export async function uploadMediaFile(
  file: File | Blob,
  filename?: string,
  source: MediaAsset['source'] = 'upload',
): Promise<MediaAsset> {
  const form = new FormData();
  form.append('file', file, filename || (file instanceof File ? file.name : 'recording.webm'));
  form.append('source', source);
  const res = await fetch('/api/media/upload', {
    method: 'POST',
    body: form,
  });
  const data = await handleJson<{ asset: MediaAsset }>(res);
  return data.asset;
}

export async function deleteUploadedMedia(url: string): Promise<void> {
  if (!url.startsWith('/api/media/file/')) return;
  const filename = url.split('/').pop();
  if (!filename) return;
  await fetch(`/api/media/file/${encodeURIComponent(filename)}`, { method: 'DELETE' });
}

export async function analyzeReferenceVideo(params: {
  assetUrl: string;
  assetName: string;
  useAi: boolean;
}): Promise<{ blueprint: ReferenceBlueprint; warning?: string }> {
  const res = await fetch('/api/analyze/reference', {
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
  const res = await fetch('/api/ai/assemble', {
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
  const res = await fetch('/api/ai/broll-suggest', {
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
  const res = await fetch(`/api/stock/search?q=${encodeURIComponent(query)}`);
  return handleJson(res);
}

export async function transcribeAudioAsset(assetUrl: string): Promise<string> {
  const res = await fetch('/api/audio/transcribe', {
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
  const res = await fetch('/api/audio/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await handleJson<{ asset: MediaAsset }>(res);
  return data.asset;
}

export async function startExportRender(
  project: Project,
  settings: ExportSettings,
): Promise<{ jobId: string; status: RenderJobStatus }> {
  const res = await fetch('/api/export/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project, settings }),
  });
  return handleJson(res);
}

export async function getExportStatus(jobId: string): Promise<RenderJobStatus> {
  const res = await fetch(`/api/export/status/${encodeURIComponent(jobId)}`);
  return handleJson(res);
}

export async function cancelExportRender(jobId: string): Promise<RenderJobStatus> {
  const res = await fetch(`/api/export/cancel/${encodeURIComponent(jobId)}`, {
    method: 'POST',
  });
  return handleJson(res);
}

export async function clearServerTempCache(): Promise<void> {
  const res = await fetch('/api/cache/clear', { method: 'POST' });
  await handleJson(res);
}
