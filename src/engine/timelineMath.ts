import type {
  AspectRatio,
  CaptionSegment,
  EasingType,
  EditingIntensity,
  ExportFps,
  ExportResolution,
  Keyframe,
  KeyframeProperty,
  MediaAsset,
  Project,
  ReferenceBlueprint,
  SpeedRampPreset,
  TimelineClip,
} from './types.ts';
import { DEFAULT_COLOR_GRADE, DEFAULT_MASK, DEFAULT_TRACKS } from './presets.ts';

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hundredths = Math.floor((safe - Math.floor(safe)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function formatSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function exportToSrt(captions: CaptionSegment[]): string {
  return [...captions]
    .sort((a, b) => a.startTime - b.startTime)
    .map((cap, index) => {
      return `${index + 1}\n${formatSrtTimestamp(cap.startTime)} --> ${formatSrtTimestamp(cap.endTime)}\n${cap.text.trim()}\n`;
    })
    .join('\n');
}

export function parseSrtTimestamp(stamp: string): number {
  const match = stamp.trim().match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  if (!match) return 0;
  const [, h, m, s, ms] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
}

export function parseSrt(srtContent: string): CaptionSegment[] {
  const blocks = srtContent.trim().split(/\r?\n\r?\n+/);
  const segments: CaptionSegment[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split(/\r?\n/).filter(Boolean);
    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx === -1) continue;
    const [startRaw, endRaw] = lines[timeLineIdx].split('-->');
    const text = lines.slice(timeLineIdx + 1).join(' ').trim();
    if (!text) continue;
    segments.push({
      id: `cap-${i + 1}`,
      startTime: parseSrtTimestamp(startRaw),
      endTime: parseSrtTimestamp(endRaw),
      text,
      position: 'bottom',
    });
  }
  return segments;
}

export function applyEasing(t: number, easing: EasingType): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'ease-in':
      return clamped * clamped;
    case 'ease-out':
      return 1 - (1 - clamped) * (1 - clamped);
    case 'ease-in-out':
      return clamped < 0.5
        ? 2 * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
    case 'linear':
    default:
      return clamped;
  }
}

export function interpolateKeyframes(
  keyframes: Keyframe[],
  property: KeyframeProperty,
  localTime: number,
  defaultValue: number,
): number {
  const propKeys = keyframes
    .filter((k) => k.property === property)
    .sort((a, b) => a.time - b.time);

  if (propKeys.length === 0) return defaultValue;
  if (localTime <= propKeys[0].time) return propKeys[0].value;
  if (localTime >= propKeys[propKeys.length - 1].time) {
    return propKeys[propKeys.length - 1].value;
  }

  for (let i = 0; i < propKeys.length - 1; i++) {
    const k1 = propKeys[i];
    const k2 = propKeys[i + 1];
    if (localTime >= k1.time && localTime <= k2.time) {
      const span = Math.max(0.0001, k2.time - k1.time);
      const rawT = (localTime - k1.time) / span;
      const easedT = applyEasing(rawT, k2.easing);
      return k1.value + (k2.value - k1.value) * easedT;
    }
  }
  return defaultValue;
}

export function getSpeedAtNormalizedProgress(
  progress: number,
  baseSpeed: number,
  preset: SpeedRampPreset,
): number {
  const p = Math.max(0, Math.min(1, progress));
  const safeBase = Math.max(0.25, Math.min(4, baseSpeed));
  switch (preset) {
    case 'hero-slowmo': {
      // Fast entry, slow middle (0.35x), fast exit
      if (p < 0.25) return safeBase * 1.4;
      if (p < 0.7) return safeBase * 0.45;
      return safeBase * 1.35;
    }
    case 'flash-ramp': {
      // Quick ramp up in middle
      const bell = Math.sin(p * Math.PI);
      return safeBase * (0.85 + bell * 1.35);
    }
    case 'smooth-decel': {
      return safeBase * (1.5 - p * 0.9);
    }
    case 'ramp-up': {
      return safeBase * (0.6 + p * 1.1);
    }
    case 'uniform':
    default:
      return safeBase;
  }
}

export function mapTimelineToSourceTime(
  localTime: number,
  clipDuration: number,
  sourceStart: number,
  baseSpeed: number,
  preset: SpeedRampPreset,
): number {
  const clamped = Math.max(0, Math.min(clipDuration, localTime));
  if (preset === 'uniform') {
    return sourceStart + clamped * Math.max(0.25, baseSpeed);
  }
  // Numerical integration in 24 steps for deterministic speed-ramp mapping
  const steps = 24;
  const dt = clamped / steps;
  let accumulated = 0;
  for (let i = 0; i < steps; i++) {
    const mid = (i + 0.5) * dt;
    const progress = clipDuration > 0 ? mid / clipDuration : 0;
    accumulated += getSpeedAtNormalizedProgress(progress, baseSpeed, preset) * dt;
  }
  return sourceStart + accumulated;
}

export function getProjectDuration(clips: TimelineClip[], captions: CaptionSegment[] = []): number {
  const clipMax = clips.reduce((max, c) => Math.max(max, c.startTime + c.duration), 0);
  const capMax = captions.reduce((max, c) => Math.max(max, c.endTime), 0);
  return Math.max(0, clipMax, capMax);
}

export function splitClipAtTime(
  clip: TimelineClip,
  timelineTime: number,
  newId: string,
): [TimelineClip, TimelineClip] | null {
  const minSegment = 0.2;
  const localSplit = timelineTime - clip.startTime;
  if (localSplit <= minSegment || localSplit >= clip.duration - minSegment) {
    return null;
  }

  const secondSourceStart = mapTimelineToSourceTime(
    localSplit,
    clip.duration,
    clip.sourceStart,
    clip.speed,
    clip.speedRamp,
  );

  const firstKeyframes = clip.keyframes
    .filter((k) => k.time <= localSplit)
    .map((k) => ({ ...k }));

  const secondKeyframes = clip.keyframes
    .filter((k) => k.time >= localSplit)
    .map((k) => ({ ...k, id: `${k.id}-r`, time: Number((k.time - localSplit).toFixed(3)) }));

  const first: TimelineClip = {
    ...clip,
    duration: Number(localSplit.toFixed(3)),
    transitionOut: 'none',
    transitionOutDuration: 0,
    keyframes: firstKeyframes,
  };

  const second: TimelineClip = {
    ...clip,
    id: newId,
    startTime: Number(timelineTime.toFixed(3)),
    duration: Number((clip.duration - localSplit).toFixed(3)),
    sourceStart: Number(secondSourceStart.toFixed(3)),
    transitionIn: 'none',
    transitionInDuration: 0,
    keyframes: secondKeyframes,
  };

  return [first, second];
}

export function snapTimeToBeats(time: number, beats: number[], threshold = 0.18): number {
  let closest = time;
  let minDiff = threshold;
  for (const beat of beats) {
    const diff = Math.abs(time - beat);
    if (diff < minDiff) {
      minDiff = diff;
      closest = beat;
    }
  }
  return Number(closest.toFixed(3));
}

export function getResolutionDimensions(
  resolution: ExportResolution,
  aspectRatio: AspectRatio,
  customWidth?: number,
  customHeight?: number,
): { width: number; height: number } {
  if (resolution === 'custom' || aspectRatio === 'custom') {
    const w = Math.max(320, Math.min(3840, Math.floor((customWidth || 1920) / 2) * 2));
    const h = Math.max(320, Math.min(2160, Math.floor((customHeight || 1080) / 2) * 2));
    return { width: w, height: h };
  }
  const shortSide =
    resolution === '480p'
      ? 480
      : resolution === '720p'
        ? 720
        : resolution === '2k'
          ? 1440
          : resolution === '4k'
            ? 2160
            : 1080;
  switch (aspectRatio) {
    case '9:16':
      return { width: shortSide, height: Math.round((shortSide * 16) / 9 / 2) * 2 };
    case '1:1':
      return { width: shortSide, height: shortSide };
    case '16:9':
    default:
      return { width: Math.round((shortSide * 16) / 9 / 2) * 2, height: shortSide };
  }
}

export function estimateExportFileSizeBytes(
  durationSec: number,
  resolution: ExportResolution,
  fps: ExportFps,
  format: 'mp4' | 'mov' = 'mp4',
): number {
  const baseMbps =
    resolution === '480p'
      ? 2.2
      : resolution === '720p'
        ? 5.0
        : resolution === '2k'
          ? 18.0
          : resolution === '4k'
            ? 34.0
            : resolution === 'custom'
              ? 12.0
              : 9.5;
  const fpsFactor = fps === 60 ? 1.35 : fps === 24 ? 0.9 : 1.0;
  const containerFactor = format === 'mov' ? 1.15 : 1.0;
  const totalMegabits = Math.max(1, durationSec) * baseMbps * fpsFactor * containerFactor;
  return Math.round((totalMegabits * 1024 * 1024) / 8);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildTimelineFromBlueprint(params: {
  blueprint: ReferenceBlueprint;
  mainAssets: MediaAsset[];
  brollAssets: MediaAsset[];
  voiceAsset?: MediaAsset;
  musicAsset?: MediaAsset;
  scriptText: string;
  intensity: EditingIntensity;
  targetDuration?: number;
}): {
  clips: TimelineClip[];
  captions: CaptionSegment[];
} {
  const { blueprint, mainAssets, brollAssets, voiceAsset, musicAsset, scriptText, intensity } = params;
  const clips: TimelineClip[] = [];
  const captions: CaptionSegment[] = [];

  const intensityMultiplier = intensity === 'light' ? 1.35 : intensity === 'dynamic' ? 0.72 : 1.0;
  const totalTarget = Math.max(
    4,
    params.targetDuration ||
      (voiceAsset ? Math.max(6, voiceAsset.duration) : blueprint.duration || 12),
  );

  const usableMain = mainAssets.length > 0 ? mainAssets : brollAssets;
  if (usableMain.length > 0) {
    let cursor = 0;
    let sceneIdx = 0;
    while (cursor < totalTarget - 0.15) {
      const scene = blueprint.scenes[sceneIdx % Math.max(1, blueprint.scenes.length)];
      const asset = usableMain[sceneIdx % usableMain.length];
      const rawSceneDur = scene ? Math.max(1.2, (scene.endTime - scene.startTime) * intensityMultiplier) : 2.5;
      const snappedEnd = snapTimeToBeats(cursor + rawSceneDur, blueprint.beatPositions, 0.25);
      const duration = Number(Math.min(totalTarget - cursor, Math.max(1.0, snappedEnd - cursor)).toFixed(3));

      const zoomPattern = scene?.zoomPattern || 'none';
      const keyframes: Keyframe[] = [];
      if (zoomPattern === 'slow-zoom-in' || zoomPattern === 'punch-zoom') {
        const endScale = zoomPattern === 'punch-zoom' && intensity !== 'light' ? 1.18 : 1.1;
        keyframes.push(
          { id: `kf-${sceneIdx}-1`, time: 0, property: 'scale', value: 1.0, easing: 'linear' },
          { id: `kf-${sceneIdx}-2`, time: duration, property: 'scale', value: endScale, easing: 'ease-out' },
        );
      } else if (zoomPattern === 'zoom-out') {
        keyframes.push(
          { id: `kf-${sceneIdx}-1`, time: 0, property: 'scale', value: 1.14, easing: 'linear' },
          { id: `kf-${sceneIdx}-2`, time: duration, property: 'scale', value: 1.0, easing: 'ease-out' },
        );
      }

      clips.push({
        id: `clip-v1-${sceneIdx + 1}`,
        assetId: asset.id,
        trackId: 'track-main',
        name: asset.name,
        startTime: Number(cursor.toFixed(3)),
        duration,
        sourceStart: 0,
        speed: scene?.speedFactor ? Number(scene.speedFactor.toFixed(2)) : 1,
        speedRamp:
          intensity === 'dynamic' && scene?.speedFactor && scene.speedFactor < 0.9
            ? 'hero-slowmo'
            : 'uniform',
        volume: voiceAsset ? 0.25 : 0.85,
        fadeIn: sceneIdx === 0 ? 0.35 : 0,
        fadeOut: cursor + duration >= totalTarget - 0.2 ? 0.45 : 0,
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
        opacity: 1,
        keyframes,
        transitionIn: sceneIdx === 0 ? 'none' : scene?.transition || 'dissolve',
        transitionInDuration: intensity === 'dynamic' ? 0.3 : 0.45,
        transitionOut: 'none',
        transitionOutDuration: 0,
        colorGrade: { ...blueprint.colorProfile.grade },
        mask: { ...DEFAULT_MASK },
      });

      // Add B-roll overlay on V2 when blueprint recommends it
      if (brollAssets.length > 0 && scene?.brollSuggested && duration >= 1.4) {
        const bAsset = brollAssets[sceneIdx % brollAssets.length];
        if (bAsset.id !== asset.id || usableMain.length === 1) {
          const bDur = Number(Math.min(duration * 0.72, 2.4).toFixed(3));
          clips.push({
            id: `clip-v2-${sceneIdx + 1}`,
            assetId: bAsset.id,
            trackId: 'track-broll',
            name: `B-Roll · ${bAsset.name}`,
            startTime: Number((cursor + 0.25).toFixed(3)),
            duration: bDur,
            sourceStart: 0,
            speed: 1,
            speedRamp: 'uniform',
            volume: 0,
            fadeIn: 0.25,
            fadeOut: 0.25,
            x: 0,
            y: 0,
            scale: 1.04,
            rotation: 0,
            opacity: 1,
            keyframes: [
              { id: `bkf-${sceneIdx}-1`, time: 0, property: 'scale', value: 1.0, easing: 'linear' },
              { id: `bkf-${sceneIdx}-2`, time: bDur, property: 'scale', value: 1.08, easing: 'ease-out' },
            ],
            transitionIn: 'dissolve',
            transitionInDuration: 0.25,
            transitionOut: 'fade',
            transitionOutDuration: 0.25,
            colorGrade: { ...blueprint.colorProfile.grade },
            mask: { ...DEFAULT_MASK },
          });
        }
      }

      // Add suggested text title on T1
      if (scene?.textOverlaySuggested) {
        clips.push({
          id: `clip-t1-${sceneIdx + 1}`,
          assetId: 'text-title',
          trackId: 'track-text',
          name: scene.textOverlaySuggested,
          startTime: Number((cursor + 0.2).toFixed(3)),
          duration: Number(Math.min(duration - 0.2, 2.2).toFixed(3)),
          sourceStart: 0,
          speed: 1,
          speedRamp: 'uniform',
          volume: 0,
          fadeIn: 0.2,
          fadeOut: 0.2,
          x: 0,
          y: 0,
          scale: 1,
          rotation: 0,
          opacity: 1,
          keyframes: [],
          transitionIn: 'fade',
          transitionInDuration: 0.2,
          transitionOut: 'fade',
          transitionOutDuration: 0.2,
          colorGrade: { ...DEFAULT_COLOR_GRADE },
          mask: { ...DEFAULT_MASK },
          textConfig: {
            text: scene.textOverlaySuggested,
            fontFamily: 'Plus Jakarta Sans',
            fontSize: 42,
            color: '#F8FAFC',
            align: 'center',
            strokeColor: '#0B0C10',
            strokeWidth: 4,
            shadowBlur: 12,
            backgroundColor: 'rgba(11, 12, 16, 0.45)',
            x: 0.5,
            y: blueprint.textStyle.placement === 'top' ? 0.2 : blueprint.textStyle.placement === 'bottom' ? 0.8 : 0.5,
            animation: blueprint.textStyle.animation,
          },
        });
      }

      cursor += duration;
      sceneIdx++;
    }
  }

  // Voiceover track A1
  if (voiceAsset) {
    clips.push({
      id: 'clip-a1-voice',
      assetId: voiceAsset.id,
      trackId: 'track-voice',
      name: voiceAsset.name,
      startTime: 0,
      duration: Number(Math.min(totalTarget, Math.max(1, voiceAsset.duration)).toFixed(3)),
      sourceStart: 0,
      speed: 1,
      speedRamp: 'uniform',
      volume: 1.0,
      fadeIn: 0.15,
      fadeOut: 0.25,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      keyframes: [],
      transitionIn: 'none',
      transitionInDuration: 0,
      transitionOut: 'none',
      transitionOutDuration: 0,
      colorGrade: { ...DEFAULT_COLOR_GRADE },
      mask: { ...DEFAULT_MASK },
    });
  }

  // Music track A2
  if (musicAsset) {
    clips.push({
      id: 'clip-a2-music',
      assetId: musicAsset.id,
      trackId: 'track-music',
      name: musicAsset.name,
      startTime: 0,
      duration: Number(totalTarget.toFixed(3)),
      sourceStart: 0,
      speed: 1,
      speedRamp: 'uniform',
      volume: voiceAsset ? 0.35 : 0.85,
      fadeIn: 0.4,
      fadeOut: 0.8,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      keyframes: [],
      transitionIn: 'none',
      transitionInDuration: 0,
      transitionOut: 'none',
      transitionOutDuration: 0,
      colorGrade: { ...DEFAULT_COLOR_GRADE },
      mask: { ...DEFAULT_MASK },
    });
  }

  // Generate timed captions from scriptText if present
  const cleanLines = scriptText
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (cleanLines.length > 0) {
    const segDur = totalTarget / cleanLines.length;
    cleanLines.forEach((line, idx) => {
      const words = line.split(/\s+/);
      const highlightWord = words.find((w) => w.length >= 5) || words[0];
      captions.push({
        id: `cap-auto-${idx + 1}`,
        startTime: Number((idx * segDur).toFixed(2)),
        endTime: Number(Math.min(totalTarget, (idx + 1) * segDur - 0.08).toFixed(2)),
        text: line,
        highlightWord,
        position: 'bottom',
      });
    });
  }

  return { clips, captions };
}

export function createBlankProject(name: string, aspectRatio: AspectRatio = '16:9'): Project {
  const now = new Date().toISOString();
  return {
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    aspectRatio,
    fps: 30,
    resolution: '1080p',
    createdAt: now,
    updatedAt: now,
    intensity: 'balanced',
    assets: [],
    tracks: DEFAULT_TRACKS.map((t) => ({ ...t })),
    clips: [],
    captions: [],
    scriptText: '',
  };
}
