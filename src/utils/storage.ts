import type {
  MediaAsset,
  Project,
  ProjectSnapshot,
  ReferenceBlueprint,
  StudioSettings,
} from '../engine/types';
import { DEFAULT_TRACKS, SAVED_STYLE_TEMPLATES } from '../engine/presets';
import { buildTimelineFromBlueprint } from '../engine/timelineMath';

const PROJECTS_KEY = 'referencecut_projects_v1';
const TEMPLATES_KEY = 'referencecut_templates_v1';
const SETTINGS_KEY = 'referencecut_settings_v1';
const ONBOARDING_KEY = 'referencecut_onboarding_done_v1';
const TUTORIAL_PROGRESS_KEY = 'referencecut_tutorials_done_v1';
const CUSTOM_FONTS_KEY = 'referencecut_custom_fonts_v1';

export interface CustomFontRecord {
  id: string;
  family: string;
  url: string;
  addedAt: string;
}

export function loadCompletedTutorials(): string[] {
  try {
    const raw = localStorage.getItem(TUTORIAL_PROGRESS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCompletedTutorials(ids: string[]): void {
  try {
    localStorage.setItem(TUTORIAL_PROGRESS_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore storage quota errors
  }
}

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  defaultResolution: '1080p',
  defaultFps: 30,
  defaultAspectRatio: '16:9',
  autoSaveIntervalSec: 5,
  allowCloudAiAnalysis: true,
  theme: 'dark',
};

export function loadStudioSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_STUDIO_SETTINGS;
    return { ...DEFAULT_STUDIO_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STUDIO_SETTINGS;
  }
}

export function saveStudioSettings(settings: StudioSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function isOnboardingDone(): boolean {
  return localStorage.getItem(ONBOARDING_KEY) === '1';
}

export function markOnboardingDone(): void {
  localStorage.setItem(ONBOARDING_KEY, '1');
}

export function loadSavedTemplates(): ReferenceBlueprint[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (!raw) return SAVED_STYLE_TEMPLATES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SAVED_STYLE_TEMPLATES;
  } catch {
    return SAVED_STYLE_TEMPLATES;
  }
}

export function saveTemplates(templates: ReferenceBlueprint[]): void {
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
}

export function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects: Project[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // Handle localStorage quota gracefully
  }
}

export function createProjectSnapshot(project: Project, label = 'Manual Recovery Snapshot'): Project {
  const durationSec = Math.max(
    0,
    ...project.clips.map((c) => c.startTime + c.duration),
    ...project.captions.map((c) => c.endTime),
  );
  // Strip nested snapshots before serializing snapshot payload to keep localStorage lean
  const { snapshots: _omit, ...cleanPayload } = project;
  const snap: ProjectSnapshot = {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    label,
    savedAt: new Date().toISOString(),
    clipCount: project.clips.length,
    durationSec: Number(durationSec.toFixed(1)),
    projectJson: JSON.stringify(cleanPayload),
  };
  return {
    ...project,
    snapshots: [snap, ...(project.snapshots || [])].slice(0, 5),
  };
}

export function restoreProjectSnapshot(project: Project, snapshotId: string): Project | null {
  const target = project.snapshots?.find((s) => s.id === snapshotId);
  if (!target) return null;
  try {
    const restored = JSON.parse(target.projectJson) as Project;
    return {
      ...restored,
      snapshots: project.snapshots,
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function loadCustomFonts(): CustomFontRecord[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FONTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomFontRecord(record: CustomFontRecord): CustomFontRecord[] {
  const next = [record, ...loadCustomFonts().filter((f) => f.family !== record.family)].slice(0, 20);
  try {
    localStorage.setItem(CUSTOM_FONTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export async function applyCustomFontFace(family: string, url: string): Promise<boolean> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return false;
  try {
    const face = new FontFace(family, `url(${url})`);
    const loaded = await face.load();
    document.fonts.add(loaded);
    return true;
  } catch {
    return false;
  }
}

export function createSeedProject(samples: MediaAsset[] = []): Project {
  const safeSamples = Array.isArray(samples) ? samples : [];
  const videos = safeSamples.filter((s) => s.kind === 'video');
  const beatTrack = safeSamples.find((s) => s.kind === 'audio');
  const blueprint = SAVED_STYLE_TEMPLATES[0];

  const mainAssets = videos.slice(0, 2);
  const brollAssets = videos.slice(2, 4);
  const scriptText =
    'Every frame carries rhythm. Match any visual pacing and customize every cut on the timeline.';

  const assembled = buildTimelineFromBlueprint({
    blueprint,
    mainAssets,
    brollAssets,
    musicAsset: beatTrack,
    scriptText,
    intensity: 'balanced',
    targetDuration: 10,
  });

  const now = new Date().toISOString();
  return {
    id: 'proj-demo-neon-cut',
    name: 'Tokyo Rain · Demo Cut',
    aspectRatio: '16:9',
    fps: 30,
    resolution: '1080p',
    createdAt: now,
    updatedAt: now,
    thumbnailUrl: mainAssets[0]?.thumbnailUrl || './src/assets/images/sample_urban_tech_1797433909195.jpg',
    referenceBlueprint: blueprint,
    intensity: 'balanced',
    assets: safeSamples,
    tracks: DEFAULT_TRACKS.map((t) => ({ ...t })),
    clips: assembled.clips,
    captions: assembled.captions,
    scriptText,
    chatHistory: [],
    snapshots: [],
  };
}

export function exportProjectJsonFile(project: Project): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${project.name.replace(/[^a-z0-9-_]+/gi, '_')}.rcut.json`;
  a.click();
  URL.revokeObjectURL(url);
}
