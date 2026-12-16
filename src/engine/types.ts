export type AspectRatio = '9:16' | '16:9' | '1:1';
export type ExportResolution = '480p' | '720p' | '1080p';
export type ExportFps = 24 | 30 | 60;
export type EditingIntensity = 'light' | 'balanced' | 'dynamic';

export type MediaKind = 'video' | 'image' | 'audio';
export type MediaSource = 'upload' | 'sample' | 'recording' | 'tts';

export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaKind;
  url: string;
  thumbnailUrl?: string;
  duration: number;
  width?: number;
  height?: number;
  fps?: number;
  hasAudio?: boolean;
  waveform?: number[];
  beats?: number[];
  source: MediaSource;
  sizeBytes?: number;
  mimeType?: string;
}

export interface BlueprintScene {
  id: string;
  startTime: number;
  endTime: number;
  label: string;
  cameraMovement: 'static' | 'push-in' | 'pull-out' | 'pan-left' | 'pan-right' | 'handheld';
  transition: TransitionType;
  zoomPattern: 'none' | 'slow-zoom-in' | 'punch-zoom' | 'zoom-out';
  speedFactor: number;
  textOverlaySuggested?: string;
  brollSuggested?: boolean;
}

export interface ColorGrade {
  exposure: number; // -100 to 100
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  temperature: number; // -100 to 100
  tint: number; // -100 to 100
  highlights: number; // -100 to 100
  shadows: number; // -100 to 100
  lutName: string;
}

export interface ReferenceBlueprint {
  id: string;
  name: string;
  sourceVideoName: string;
  duration: number;
  bpm: number;
  beatPositions: number[];
  avgShotDuration: number;
  cutFrequency: 'slow' | 'moderate' | 'fast' | 'rapid';
  scenes: BlueprintScene[];
  colorProfile: {
    palette: string[];
    grade: ColorGrade;
    mood: string;
  };
  textStyle: {
    animation: 'none' | 'fade' | 'pop' | 'slide-up' | 'typewriter';
    placement: 'bottom' | 'center' | 'top';
    description: string;
  };
  brollDensity: 'low' | 'medium' | 'high';
  summary: string;
  analyzedAt: string;
  analysisSource: 'gemini-multimodal' | 'ffprobe-heuristic';
}

export type TrackType = 'video' | 'broll' | 'text' | 'audio';

export interface TimelineTrack {
  id: string;
  name: string;
  type: TrackType;
  muted: boolean;
  locked: boolean;
  visible: boolean;
}

export type EasingType = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
export type KeyframeProperty = 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'volume';

export interface Keyframe {
  id: string;
  time: number; // relative to clip start (seconds)
  property: KeyframeProperty;
  value: number;
  easing: EasingType;
}

export type TransitionType =
  | 'none'
  | 'fade'
  | 'dissolve'
  | 'slide-left'
  | 'slide-right'
  | 'zoom-in'
  | 'zoom-out'
  | 'blur'
  | 'spin'
  | 'wipe';

export type SpeedRampPreset =
  | 'uniform'
  | 'hero-slowmo'
  | 'flash-ramp'
  | 'smooth-decel'
  | 'ramp-up';

export interface MaskConfig {
  type: 'none' | 'rectangle' | 'circle';
  x: number; // -0.5 to 0.5 normalized offset
  y: number;
  width: number; // 0.1 to 1.0
  height: number;
  feather: number; // 0 to 60 px
  invert: boolean;
  opacity: number; // 0 to 1
}

export interface TextConfig {
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  align: 'left' | 'center' | 'right';
  strokeColor: string;
  strokeWidth: number;
  shadowBlur: number;
  backgroundColor: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  animation: 'none' | 'fade' | 'pop' | 'slide-up' | 'typewriter';
}

export interface TimelineClip {
  id: string;
  assetId: string;
  trackId: string;
  name: string;
  startTime: number; // timeline start in seconds
  duration: number; // timeline duration in seconds
  sourceStart: number; // source in-point in seconds
  speed: number; // 0.25 to 4.0
  speedRamp: SpeedRampPreset;
  volume: number; // 0 to 1.5
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  x: number; // normalized offset -1..1
  y: number;
  scale: number; // 0.1 to 4.0
  rotation: number; // degrees
  opacity: number; // 0 to 1
  keyframes: Keyframe[];
  transitionIn: TransitionType;
  transitionInDuration: number;
  transitionOut: TransitionType;
  transitionOutDuration: number;
  colorGrade: ColorGrade;
  mask: MaskConfig;
  textConfig?: TextConfig;
}

export interface CaptionSegment {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
  highlightWord?: string;
  position: 'bottom' | 'center' | 'top';
}

export interface BrollSuggestion {
  id: string;
  sentence: string;
  startTime: number;
  endTime: number;
  keywords: string[];
  recommendedAssetId?: string;
  reason: string;
}

export interface Project {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  fps: ExportFps;
  resolution: ExportResolution;
  createdAt: string;
  updatedAt: string;
  thumbnailUrl?: string;
  referenceBlueprint?: ReferenceBlueprint;
  intensity: EditingIntensity;
  assets: MediaAsset[];
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  captions: CaptionSegment[];
  scriptText: string;
}

export interface ExportSettings {
  resolution: ExportResolution;
  fps: ExportFps;
  aspectRatio: AspectRatio;
  format: 'mp4';
  includeCaptions: boolean;
}

export interface RenderJobStatus {
  jobId: string;
  status: 'queued' | 'rendering' | 'verifying' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  stage: string;
  outputUrl?: string;
  fileSizeBytes?: number;
  verifiedWidth?: number;
  verifiedHeight?: number;
  verifiedDuration?: number;
  error?: string;
}

export interface StudioSettings {
  defaultResolution: ExportResolution;
  defaultFps: ExportFps;
  defaultAspectRatio: AspectRatio;
  autoSaveIntervalSec: number;
  allowCloudAiAnalysis: boolean;
}
