import type { MediaAsset, Project, ReferenceBlueprint, StudioSettings } from '../engine/types';
import { DEFAULT_TRACKS, SAVED_STYLE_TEMPLATES } from '../engine/presets';
import { buildTimelineFromBlueprint } from '../engine/timelineMath';

const PROJECTS_KEY = 'referencecut_projects_v1';
const TEMPLATES_KEY = 'referencecut_templates_v1';
const SETTINGS_KEY = 'referencecut_settings_v1';
const ONBOARDING_KEY = 'referencecut_onboarding_done_v1';
const TUTORIAL_PROGRESS_KEY = 'referencecut_tutorials_done_v1';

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
