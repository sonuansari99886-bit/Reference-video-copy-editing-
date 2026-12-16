import type { ColorGrade, MaskConfig, ReferenceBlueprint, TimelineTrack } from './types.ts';

export const DEFAULT_COLOR_GRADE: ColorGrade = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  lutName: 'Natural',
};

export const DEFAULT_MASK: MaskConfig = {
  type: 'none',
  x: 0,
  y: 0,
  width: 0.75,
  height: 0.75,
  feather: 12,
  invert: false,
  opacity: 1,
};

export const COLOR_LUTS: Record<string, ColorGrade> = {
  Natural: { ...DEFAULT_COLOR_GRADE, lutName: 'Natural' },
  'Tokyo Night': {
    exposure: -5,
    brightness: -4,
    contrast: 22,
    saturation: 18,
    temperature: -24,
    tint: 8,
    highlights: -10,
    shadows: -12,
    lutName: 'Tokyo Night',
  },
  'Golden Alpine': {
    exposure: 6,
    brightness: 4,
    contrast: 14,
    saturation: 16,
    temperature: 26,
    tint: -4,
    highlights: -15,
    shadows: 12,
    lutName: 'Golden Alpine',
  },
  'Matte Editorial': {
    exposure: 0,
    brightness: 6,
    contrast: -12,
    saturation: -18,
    temperature: 6,
    tint: 2,
    highlights: -20,
    shadows: 18,
    lutName: 'Matte Editorial',
  },
  'High-Contrast Mono': {
    exposure: 4,
    brightness: 0,
    contrast: 36,
    saturation: -100,
    temperature: 0,
    tint: 0,
    highlights: 8,
    shadows: -14,
    lutName: 'High-Contrast Mono',
  },
};

export const DEFAULT_TRACKS: TimelineTrack[] = [
  { id: 'track-text', name: 'T1 Text & Titles', type: 'text', muted: false, locked: false, visible: true },
  { id: 'track-broll', name: 'V2 B-Roll & Overlay', type: 'broll', muted: false, locked: false, visible: true },
  { id: 'track-main', name: 'V1 Main Video', type: 'video', muted: false, locked: false, visible: true },
  { id: 'track-voice', name: 'A1 Voiceover', type: 'audio', muted: false, locked: false, visible: true },
  { id: 'track-music', name: 'A2 Music & Beats', type: 'audio', muted: false, locked: false, visible: true },
];

export const SAVED_STYLE_TEMPLATES: ReferenceBlueprint[] = [
  {
    id: 'tpl-urban-pacing',
    name: 'Neon Tech Cut (124 BPM)',
    sourceVideoName: 'Tokyo Rain Cut Reference.mp4',
    duration: 12,
    bpm: 124,
    beatPositions: [0, 0.48, 0.97, 1.45, 1.94, 2.42, 2.9, 3.39, 3.87, 4.35, 4.84, 5.32, 5.81, 6.29, 6.77, 7.26, 7.74, 8.23, 8.71, 9.19, 9.68, 10.16, 10.65, 11.13, 11.61],
    avgShotDuration: 2.4,
    cutFrequency: 'fast',
    scenes: [
      { id: 'sc-1', startTime: 0, endTime: 2.4, label: 'Punch-In Hook', cameraMovement: 'push-in', transition: 'zoom-in', zoomPattern: 'punch-zoom', speedFactor: 1.0, textOverlaySuggested: 'THE NEXT SHIFT', brollSuggested: false },
      { id: 'sc-2', startTime: 2.4, endTime: 4.8, label: 'Beat Cut Detail', cameraMovement: 'pan-right', transition: 'slide-left', zoomPattern: 'slow-zoom-in', speedFactor: 1.15, brollSuggested: true },
      { id: 'sc-3', startTime: 4.8, endTime: 7.7, label: 'Hero Slow-Mo', cameraMovement: 'static', transition: 'dissolve', zoomPattern: 'zoom-out', speedFactor: 0.75, textOverlaySuggested: 'PRECISION IN MOTION', brollSuggested: true },
      { id: 'sc-4', startTime: 7.7, endTime: 12.0, label: 'Closing Montage', cameraMovement: 'push-in', transition: 'fade', zoomPattern: 'slow-zoom-in', speedFactor: 1.0, brollSuggested: false },
    ],
    colorProfile: {
      palette: ['#0E1424', '#2563EB', '#F59E0B', '#1F2937'],
      grade: COLOR_LUTS['Tokyo Night'],
      mood: 'Cool cyan shadows with warm amber highlights',
    },
    textStyle: {
      animation: 'slide-up',
      placement: 'center',
      description: 'Bold geometric sans centered titles with crisp slide-up entrance',
    },
    brollDensity: 'high',
    summary: 'Fast beat-synced 124 BPM cut rhythm with punch-in hooks, cool night grade, and high B-roll density.',
    analyzedAt: '2026-12-16T00:00:00.000Z',
    analysisSource: 'gemini-multimodal',
  },
  {
    id: 'tpl-alpine-doc',
    name: 'Editorial Documentary (92 BPM)',
    sourceVideoName: 'Alpine Golden Hour Reference.mp4',
    duration: 14,
    bpm: 92,
    beatPositions: [0, 0.65, 1.3, 1.96, 2.61, 3.26, 3.91, 4.57, 5.22, 5.87, 6.52, 7.17, 7.83, 8.48, 9.13, 9.78, 10.43, 11.09, 11.74, 12.39, 13.04],
    avgShotDuration: 3.5,
    cutFrequency: 'moderate',
    scenes: [
      { id: 'sc-a1', startTime: 0, endTime: 3.9, label: 'Wide Establishing', cameraMovement: 'push-in', transition: 'fade', zoomPattern: 'slow-zoom-in', speedFactor: 1.0, textOverlaySuggested: 'ABOVE THE RIDGE', brollSuggested: false },
      { id: 'sc-a2', startTime: 3.9, endTime: 7.8, label: 'Context B-Roll', cameraMovement: 'pan-left', transition: 'dissolve', zoomPattern: 'none', speedFactor: 0.9, brollSuggested: true },
      { id: 'sc-a3', startTime: 7.8, endTime: 11.1, label: 'Narrative Beat', cameraMovement: 'static', transition: 'dissolve', zoomPattern: 'slow-zoom-in', speedFactor: 1.0, brollSuggested: true },
      { id: 'sc-a4', startTime: 11.1, endTime: 14.0, label: 'Final Resolve', cameraMovement: 'pull-out', transition: 'fade', zoomPattern: 'zoom-out', speedFactor: 0.85, brollSuggested: false },
    ],
    colorProfile: {
      palette: ['#2B2118', '#D97706', '#94A3B8', '#0F172A'],
      grade: COLOR_LUTS['Golden Alpine'],
      mood: 'Warm golden highlights with lifted slate shadows',
    },
    textStyle: {
      animation: 'fade',
      placement: 'bottom',
      description: 'Clean lower-third editorial typography with subtle dissolve fade',
    },
    brollDensity: 'medium',
    summary: 'Measured documentary pacing with smooth dissolves, gentle push-ins, and warm golden-hour color balance.',
    analyzedAt: '2026-12-16T00:00:00.000Z',
    analysisSource: 'gemini-multimodal',
  },
];
