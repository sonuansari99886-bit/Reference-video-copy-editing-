import type {
  BrollSuggestion,
  CaptionSegment,
  DocumentaryPlan,
  DownloadHistoryItem,
  EditingIntensity,
  ExportSettings,
  MediaAsset,
  Project,
  ProjectEditPatch,
  ReferenceBlueprint,
  RenderJobStatus,
  StorageQuotaInfo,
  TimelineClip,
  UploadHistoryItem,
} from '../engine/types';
import { buildLocalChatEditPatch } from '../engine/projectOps';
import { HINDI_TUTORIALS, type TutorialAvailability } from '../engine/tutorials';
import {
  analyzeReferenceLocally,
  assembleTimelineLocally,
  BUNDLED_SAMPLE_ASSETS,
  inspectLocalMediaFile,
  suggestBrollLocally,
} from './localMedia';

export interface MasterTutorialInfo {
  available: boolean;
  durationSec: number;
  videoUrl?: string;
  posterUrl?: string;
  vttUrl?: string;
}

export interface TutorialManifestResponse {
  availableCount: number;
  totalCount: number;
  items: Record<string, TutorialAvailability>;
  masterTutorial?: MasterTutorialInfo;
}

export interface ServerCapabilities {
  ok: boolean;
  ffmpegAvailable: boolean;
  geminiConfigured: boolean;
  pexelsConfigured: boolean;
  pixabayConfigured: boolean;
  chunkedUploadsEnabled?: boolean;
  storageQuotaBytes?: number;
  storageUsedBytes?: number;
}

const API_BASE_STORAGE_KEY = 'referencecut_api_base_url_v1';
const ENV_API_BASE = (
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL || ''
)
  .trim()
  .replace(/\/+$/, '');

export function getApiBaseUrl(): string {
  try {
    const stored = localStorage.getItem(API_BASE_STORAGE_KEY)?.trim().replace(/\/+$/, '');
    if (stored) return stored;
  } catch {
    // Ignore storage access errors
  }
  return ENV_API_BASE;
}

export function setApiBaseUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, '');
  try {
    if (cleaned) {
      localStorage.setItem(API_BASE_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(API_BASE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
  return cleaned || ENV_API_BASE;
}

export function isStandaloneCapacitorWithoutBackend(): boolean {
  if (getApiBaseUrl()) return false;
  if (typeof window === 'undefined') return false;
  const { protocol, hostname, port } = window.location;
  // Capacitor Android serves bundled assets at https://localhost (no port) or file://; iOS uses capacitor://
  return (
    protocol === 'capacitor:' ||
    protocol === 'file:' ||
    (hostname === 'localhost' && !port)
  );
}

export function apiUrl(path: string): string {
  if (!path.startsWith('/')) return path;
  const base = getApiBaseUrl();
  return base ? `${base}${path}` : path;
}

class NonJsonResponseError extends Error {
  constructor(message = 'Expected JSON response from server.') {
    super(message);
    this.name = 'NonJsonResponseError';
  }
}

function isStaticFallbackFailure(err: unknown): boolean {
  if (err instanceof NonJsonResponseError) return true;
  if (err instanceof TypeError) return true; // Network / CORS / offline fetch failure
  return false;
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
    throw new NonJsonResponseError();
  }
}

export async function fetchCapabilities(): Promise<ServerCapabilities> {
  if (isStandaloneCapacitorWithoutBackend()) {
    return {
      ok: false,
      ffmpegAvailable: false,
      geminiConfigured: false,
      pexelsConfigured: false,
      pixabayConfigured: false,
    };
  }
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
      masterTutorial: availableSlugs.size > 0
        ? {
            available: true,
            durationSec: 108,
            videoUrl: './tutorials/master_studio_guide.mp4',
            posterUrl: './tutorials/master_studio_guide.jpg',
            vttUrl: './tutorials/master_studio_guide.vtt',
          }
        : { available: false, durationSec: 0 },
    };
  } catch {
    for (const lesson of HINDI_TUTORIALS) {
      items[lesson.id] = { available: false, durationSec: 0 };
    }
    return {
      availableCount: 0,
      totalCount: HINDI_TUTORIALS.length,
      items,
      masterTutorial: { available: false, durationSec: 0 },
    };
  }
}

export async function fetchTutorialManifest(): Promise<TutorialManifestResponse> {
  if (!isStandaloneCapacitorWithoutBackend()) {
    try {
      const res = await fetch(apiUrl('/api/tutorials/manifest'));
      const data = await handleJson<TutorialManifestResponse>(res);
      if (data && data.items && typeof data.items === 'object') {
        const base = getApiBaseUrl();
        if (base) {
          const rewritten: Record<string, TutorialAvailability> = {};
          for (const [k, v] of Object.entries(data.items)) {
            rewritten[k] = {
              ...v,
              videoUrl: v.videoUrl ? apiUrl(v.videoUrl) : undefined,
              posterUrl: v.posterUrl ? apiUrl(v.posterUrl) : undefined,
              vttUrl: v.vttUrl ? apiUrl(v.vttUrl) : undefined,
            };
          }
          const masterTutorial = data.masterTutorial
            ? {
                ...data.masterTutorial,
                videoUrl: data.masterTutorial.videoUrl ? apiUrl(data.masterTutorial.videoUrl) : undefined,
                posterUrl: data.masterTutorial.posterUrl ? apiUrl(data.masterTutorial.posterUrl) : undefined,
                vttUrl: data.masterTutorial.vttUrl ? apiUrl(data.masterTutorial.vttUrl) : undefined,
              }
            : undefined;
          return { ...data, items: rewritten, masterTutorial };
        }
        return data;
      }
    } catch {
      // Fallback to bundled tutorial manifest when offline or standalone
    }
  }
  return probeBundledTutorialManifest();
}

export async function fetchSamples(): Promise<MediaAsset[]> {
  if (isStandaloneCapacitorWithoutBackend()) {
    return BUNDLED_SAMPLE_ASSETS;
  }
  try {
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
  } catch (err) {
    if (!getApiBaseUrl() && isStaticFallbackFailure(err)) {
      return BUNDLED_SAMPLE_ASSETS;
    }
    throw err;
  }
}

export async function uploadMediaFile(
  file: File | Blob,
  filename?: string,
  source: MediaAsset['source'] = 'upload',
): Promise<MediaAsset> {
  if (isStandaloneCapacitorWithoutBackend()) {
    return inspectLocalMediaFile(file, filename, source);
  }
  const form = new FormData();
  form.append('file', file, filename || (file instanceof File ? file.name : 'recording.webm'));
  form.append('source', source);
  try {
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
  } catch (err) {
    if (!getApiBaseUrl() && isStaticFallbackFailure(err)) {
      return inspectLocalMediaFile(file, filename, source);
    }
    throw err;
  }
}

export async function deleteUploadedMedia(url: string): Promise<void> {
  if (url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
    return;
  }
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
  if (isStandaloneCapacitorWithoutBackend() || params.assetUrl.startsWith('blob:')) {
    return analyzeReferenceLocally({
      assetUrl: params.assetUrl,
      assetName: params.assetName,
    });
  }
  try {
    const res = await fetch(apiUrl('/api/analyze/reference'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return await handleJson<{ blueprint: ReferenceBlueprint; warning?: string }>(res);
  } catch (err) {
    if (!getApiBaseUrl() && isStaticFallbackFailure(err)) {
      return analyzeReferenceLocally({
        assetUrl: params.assetUrl,
        assetName: params.assetName,
      });
    }
    throw err;
  }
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
  if (isStandaloneCapacitorWithoutBackend()) {
    return assembleTimelineLocally(params);
  }
  try {
    const res = await fetch(apiUrl('/api/ai/assemble'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return await handleJson<{ clips: TimelineClip[]; captions: CaptionSegment[]; editingNote?: string }>(res);
  } catch (err) {
    if (!getApiBaseUrl() && isStaticFallbackFailure(err)) {
      return assembleTimelineLocally(params);
    }
    throw err;
  }
}

export async function fetchBrollSuggestions(params: {
  scriptText: string;
  availableAssets: Array<{ id: string; name: string; kind: string }>;
}): Promise<{ suggestions: BrollSuggestion[]; source: string }> {
  if (isStandaloneCapacitorWithoutBackend()) {
    return suggestBrollLocally(params);
  }
  try {
    const res = await fetch(apiUrl('/api/ai/broll-suggest'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return await handleJson<{ suggestions: BrollSuggestion[]; source: string }>(res);
  } catch (err) {
    if (!getApiBaseUrl() && isStaticFallbackFailure(err)) {
      return suggestBrollLocally(params);
    }
    throw err;
  }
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
  if (isStandaloneCapacitorWithoutBackend()) {
    return {
      configured: false,
      message: 'Stock media search requires a connected backend server. Configure your Backend Server URL in Studio Settings.',
      items: [],
    };
  }
  const res = await fetch(apiUrl(`/api/stock/search?q=${encodeURIComponent(query)}`));
  return handleJson(res);
}

export async function importStockMedia(item: StockVideoItem): Promise<MediaAsset> {
  if (isStandaloneCapacitorWithoutBackend()) {
    throw new Error('Importing stock clips requires a connected backend server in Studio Settings.');
  }
  const res = await fetch(apiUrl('/api/stock/import'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ videoUrl: item.videoUrl, title: item.title }),
  });
  const data = await handleJson<{ asset: MediaAsset }>(res);
  return {
    ...data.asset,
    url: apiUrl(data.asset.url),
    thumbnailUrl: data.asset.thumbnailUrl ? apiUrl(data.asset.thumbnailUrl) : data.asset.thumbnailUrl,
  };
}

export async function transcribeAudioAsset(assetUrl: string): Promise<string> {
  if (isStandaloneCapacitorWithoutBackend()) {
    throw new Error('Speech transcription requires a connected backend server with GEMINI_API_KEY configured in Studio Settings.');
  }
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
  if (isStandaloneCapacitorWithoutBackend()) {
    throw new Error('AI Voiceover requires a connected backend server with GEMINI_API_KEY configured in Studio Settings. You can record your own voice on device instead.');
  }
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
  if (isStandaloneCapacitorWithoutBackend()) {
    throw new Error('FFmpeg MP4/MOV export requires a connected backend server. Configure an HTTPS Backend Server URL in Studio Settings.');
  }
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
  if (isStandaloneCapacitorWithoutBackend()) return;
  const res = await fetch(apiUrl('/api/cache/clear'), { method: 'POST' });
  await handleJson(res);
}

export async function fetchStorageQuota(): Promise<{
  quota: StorageQuotaInfo;
  uploadHistory: UploadHistoryItem[];
  downloadHistory: DownloadHistoryItem[];
}> {
  if (isStandaloneCapacitorWithoutBackend()) {
    return {
      quota: {
        usedBytes: 0,
        diskTotalBytes: 0,
        diskFreeBytes: 0,
        configuredCapBytes: 100 * 1024 * 1024 * 1024,
        availableBytes: 0,
        fileCount: 0,
        breakdown: { uploadsBytes: 0, exportsBytes: 0, dbBytes: 0 },
      },
      uploadHistory: [],
      downloadHistory: [],
    };
  }
  const res = await fetch(apiUrl('/api/storage/quota'));
  return handleJson(res);
}

export async function fetchServerProjects(): Promise<Project[]> {
  if (isStandaloneCapacitorWithoutBackend()) return [];
  try {
    const res = await fetch(apiUrl('/api/projects'));
    const data = await handleJson<{ projects?: Project[] }>(res);
    return Array.isArray(data?.projects) ? data.projects : [];
  } catch {
    return [];
  }
}

export async function saveServerProject(project: Project): Promise<boolean> {
  if (isStandaloneCapacitorWithoutBackend()) return false;
  try {
    const res = await fetch(apiUrl(`/api/projects/${encodeURIComponent(project.id)}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteServerProject(id: string): Promise<boolean> {
  if (isStandaloneCapacitorWithoutBackend()) return false;
  try {
    const res = await fetch(apiUrl(`/api/projects/${encodeURIComponent(id)}`), { method: 'DELETE' });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendChatEditPrompt(params: {
  prompt: string;
  project: Project;
  attachmentText?: string;
  historyText?: string;
}): Promise<{ reply: string; patch?: ProjectEditPatch; source: string }> {
  if (isStandaloneCapacitorWithoutBackend()) {
    return { ...buildLocalChatEditPatch(params.prompt, params.project, params.attachmentText), source: 'local-planner' };
  }
  try {
    const res = await fetch(apiUrl('/api/ai/chat-edit'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return await handleJson<{ reply: string; patch?: ProjectEditPatch; source: string }>(res);
  } catch (err) {
    if (!getApiBaseUrl() && isStaticFallbackFailure(err)) {
      return { ...buildLocalChatEditPatch(params.prompt, params.project, params.attachmentText), source: 'local-planner' };
    }
    throw err;
  }
}

export async function generateDocumentaryPlan(params: {
  topic: string;
  templateId: DocumentaryPlan['templateId'];
  sourceText?: string;
  targetMinutes?: number;
  narratorVoice?: string;
}): Promise<{ plan: DocumentaryPlan; source: string }> {
  const buildLocalDocPlan = (): DocumentaryPlan => ({
    id: `docplan-${Date.now()}`,
    templateId: params.templateId,
    title: `${params.topic} — Documentary Story`,
    topic: params.topic,
    historicalTimeline: [
      { year: 'Era I', headline: `Origins of ${params.topic}`, summary: `Early roots and context behind ${params.topic}.`, durationSec: 5 },
      { year: 'Era II', headline: 'Key Turning Point', summary: `Defining breakthroughs and events.`, durationSec: 5 },
      { year: 'Present', headline: 'Modern Legacy', summary: `Lasting human impact today.`, durationSec: 5 },
    ],
    chapters: [
      { id: 'ch-1', title: 'I. Opening Hook', narration: `Every remarkable story of ${params.topic} begins with a quiet spark.`, brollKeyword: `${params.topic} establishing`, durationSec: 5 },
      { id: 'ch-2', title: 'II. Turning Point', narration: `Key breakthroughs transformed ${params.topic} into a global milestone.`, brollKeyword: `${params.topic} detail`, durationSec: 5 },
      { id: 'ch-3', title: 'III. Human Voices', narration: `Firsthand accounts bring clarity to what happened behind closed doors.`, brollKeyword: 'interview portrait', durationSec: 5, includeInterview: true },
      { id: 'ch-4', title: 'IV. Lasting Legacy', narration: `Today, ${params.topic} continues to shape the future.`, brollKeyword: `${params.topic} horizon`, durationSec: 5 },
    ],
    interviewPrompts: [
      `What first sparked interest in ${params.topic}?`,
      `Which moment changed everything?`,
      `What should viewers remember most?`,
    ],
    musicMood: 'Atmospheric Documentary Score',
    narratorVoice: params.narratorVoice || 'Charon',
  });

  if (isStandaloneCapacitorWithoutBackend()) {
    return { plan: buildLocalDocPlan(), source: 'local-planner' };
  }
  try {
    const res = await fetch(apiUrl('/api/ai/documentary'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return await handleJson<{ plan: DocumentaryPlan; source: string }>(res);
  } catch (err) {
    if (!getApiBaseUrl() && isStaticFallbackFailure(err)) {
      return { plan: buildLocalDocPlan(), source: 'local-planner' };
    }
    throw err;
  }
}
