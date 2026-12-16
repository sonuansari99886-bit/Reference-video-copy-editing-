export type AspectRatio = '9:16' | '16:9' | '1:1' | 'custom';
export type ExportResolution = '480p' | '720p' | '1080p' | '2k' | '4k' | 'custom';
export type ExportFormat = 'mp4' | 'mov';
export type ExportFps = 24 | 30 | 60;
export type EditingIntensity = 'light' | 'balanced' | 'dynamic';
export type ThemeMode = 'dark' | 'light';

export type MediaKind = 'video' | 'image' | 'audio' | 'font' | 'document';
export type MediaSource = 'upload' | 'sample' | 'recording' | 'tts' | 'generated';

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
  uploadId?: string;
  extractedText?: string;
  fontFamilyName?: string;
  uploadedAt?: string;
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
  sharpen?: number; // 0 to 100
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

export type EffectPreset =
  | 'none'
  | 'blur'
  | 'glow'
  | 'film-grain'
  | 'camera-shake'
  | 'motion-blur';

export interface CropConfig {
  x: number; // 0..0.45 left inset ratio
  y: number; // 0..0.45 top inset ratio
  width: number; // 0.2..1.0
  height: number; // 0.2..1.0
}

export interface ChromaKeyConfig {
  enabled: boolean;
  color: string; // hex color e.g. '#00FF00'
  similarity: number; // 0.05..0.5
  blend: number; // 0..0.3
}

export interface AudioCleanupConfig {
  noiseReduction: boolean;
  voiceEnhance: boolean;
  highpass: boolean;
}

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

export type TypographyAnimation =
  | 'none'
  | 'fade'
  | 'pop'
  | 'slide-up'
  | 'typewriter'
  | 'word-by-word'
  | 'bounce'
  | 'kinetic-split';

export interface TextConfig {
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight?: number;
  letterSpacing?: number;
  color: string;
  gradientFrom?: string;
  gradientTo?: string;
  align: 'left' | 'center' | 'right';
  strokeColor: string;
  strokeWidth: number;
  shadowBlur: number;
  backgroundColor: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  animation: TypographyAnimation;
}

export type MotionGraphicTemplateId =
  | 'title-reveal'
  | 'logo-pulse'
  | 'lower-third'
  | 'cinematic-intro'
  | 'subscribe-outro'
  | 'stat-infographic'
  | 'kinetic-badge';

export interface MotionGraphicConfig {
  templateId: MotionGraphicTemplateId;
  title: string;
  subtitle: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  dataPoints?: Array<{ label: string; value: number }>;
  logoText?: string;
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
  flipX?: boolean;
  flipY?: boolean;
  crop?: CropConfig;
  freezeAt?: number; // local second to freeze-frame if set
  reversed?: boolean;
  effectPreset?: EffectPreset;
  effectIntensity?: number; // 0..100
  chromaKey?: ChromaKeyConfig;
  audioCleanup?: AudioCleanupConfig;
  keyframes: Keyframe[];
  transitionIn: TransitionType;
  transitionInDuration: number;
  transitionOut: TransitionType;
  transitionOutDuration: number;
  colorGrade: ColorGrade;
  mask: MaskConfig;
  textConfig?: TextConfig;
  motionGraphic?: MotionGraphicConfig;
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

export type ProjectEditOperation =
  | { type: 'set_color_grade'; lutName: string; grade: Partial<ColorGrade> }
  | { type: 'trim_silences'; minGapSec?: number }
  | { type: 'add_text_overlay'; text: string; startTime?: number; duration?: number; y?: number; animation?: TypographyAnimation; color?: string }
  | { type: 'add_motion_graphic'; templateId: MotionGraphicTemplateId; title: string; subtitle: string; startTime?: number; duration?: number }
  | { type: 'add_captions'; lines: string[] }
  | { type: 'set_aspect_ratio'; aspectRatio: AspectRatio }
  | { type: 'set_clip_speed'; speed: number; speedRamp?: SpeedRampPreset }
  | { type: 'apply_effect'; effectPreset: EffectPreset; effectIntensity?: number; sharpen?: number }
  | { type: 'set_script'; scriptText: string };

export interface ProjectEditPatch {
  id: string;
  summary: string;
  diffLines: string[];
  operations: ProjectEditOperation[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  attachmentNames?: string[];
  pendingPatch?: ProjectEditPatch;
  applied?: boolean;
}

export interface DocumentaryHistoricalEvent {
  year: string;
  headline: string;
  summary: string;
  durationSec: number;
}

export interface DocumentaryChapter {
  id: string;
  title: string;
  narration: string;
  brollKeyword: string;
  durationSec: number;
  includeInterview?: boolean;
}

export interface DocumentaryPlan {
  id: string;
  templateId: 'history' | 'science' | 'biography' | 'investigative';
  title: string;
  topic: string;
  historicalTimeline: DocumentaryHistoricalEvent[];
  chapters: DocumentaryChapter[];
  interviewPrompts: string[];
  musicMood: string;
  narratorVoice: string;
}

export interface ProjectSnapshot {
  id: string;
  label: string;
  savedAt: string;
  clipCount: number;
  durationSec: number;
  projectJson: string;
}

export interface Project {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  fps: ExportFps;
  resolution: ExportResolution;
  customWidth?: number;
  customHeight?: number;
  createdAt: string;
  updatedAt: string;
  thumbnailUrl?: string;
  referenceBlueprint?: ReferenceBlueprint;
  referenceVideos?: MediaAsset[];
  intensity: EditingIntensity;
  assets: MediaAsset[];
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  captions: CaptionSegment[];
  scriptText: string;
  chatHistory?: ChatMessage[];
  documentaryPlan?: DocumentaryPlan;
  snapshots?: ProjectSnapshot[];
}

export interface ExportSettings {
  resolution: ExportResolution;
  fps: ExportFps;
  aspectRatio: AspectRatio;
  format: ExportFormat;
  customWidth?: number;
  customHeight?: number;
  includeCaptions: boolean;
}

export interface RenderJobStatus {
  jobId: string;
  status: 'queued' | 'rendering' | 'verifying' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  stage: string;
  format?: ExportFormat;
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
  theme: ThemeMode;
}

export interface StorageQuotaInfo {
  usedBytes: number;
  diskTotalBytes: number;
  diskFreeBytes: number;
  configuredCapBytes: number;
  availableBytes: number;
  fileCount: number;
  breakdown: {
    uploadsBytes: number;
    exportsBytes: number;
    dbBytes: number;
  };
}

export interface UploadHistoryItem {
  id: string;
  fileName: string;
  kind: MediaKind;
  sizeBytes: number;
  status: 'completed' | 'paused' | 'failed';
  uploadedAt: string;
  url?: string;
}

export interface DownloadHistoryItem {
  id: string;
  projectName: string;
  format: ExportFormat;
  resolution: string;
  sizeBytes: number;
  downloadedAt: string;
  outputUrl?: string;
}
