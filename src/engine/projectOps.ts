import { COLOR_LUTS, DEFAULT_COLOR_GRADE, DEFAULT_MASK } from './presets.ts';
import type {
  CaptionSegment,
  DocumentaryPlan,
  EffectPreset,
  MediaAsset,
  MotionGraphicConfig,
  MotionGraphicTemplateId,
  Project,
  ProjectEditPatch,
  TextConfig,
  TimelineClip,
} from './types.ts';

export function createMotionGraphicClip(params: {
  templateId: MotionGraphicTemplateId;
  title: string;
  subtitle?: string;
  primaryColor?: string;
  accentColor?: string;
  backgroundColor?: string;
  startTime?: number;
  duration?: number;
  dataPoints?: Array<{ label: string; value: number }>;
}): TimelineClip {
  const cfg: MotionGraphicConfig = {
    templateId: params.templateId,
    title: params.title || 'MOTION TITLE',
    subtitle: params.subtitle || 'ReferenceCut Studio',
    primaryColor: params.primaryColor || '#F8FAFC',
    accentColor: params.accentColor || '#3B82F6',
    backgroundColor: params.backgroundColor || 'rgba(15, 23, 42, 0.85)',
    dataPoints: params.dataPoints,
  };

  return {
    id: `clip-mg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    assetId: `motion-${params.templateId}`,
    trackId: 'track-text',
    name: `MG · ${cfg.title}`,
    startTime: Number(Math.max(0, params.startTime ?? 0).toFixed(2)),
    duration: Number(Math.max(1.5, params.duration ?? 4).toFixed(2)),
    sourceStart: 0,
    speed: 1,
    speedRamp: 'uniform',
    volume: 0,
    fadeIn: 0.25,
    fadeOut: 0.25,
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    opacity: 1,
    keyframes: [],
    transitionIn: 'fade',
    transitionInDuration: 0.25,
    transitionOut: 'fade',
    transitionOutDuration: 0.25,
    colorGrade: { ...DEFAULT_COLOR_GRADE },
    mask: { ...DEFAULT_MASK },
    motionGraphic: cfg,
    textConfig: {
      text: cfg.subtitle ? `${cfg.title} · ${cfg.subtitle}` : cfg.title,
      fontFamily: 'Plus Jakarta Sans',
      fontSize: params.templateId === 'lower-third' ? 32 : 46,
      color: cfg.primaryColor,
      align: params.templateId === 'lower-third' ? 'left' : 'center',
      strokeColor: '#0B0C10',
      strokeWidth: 4,
      shadowBlur: 12,
      backgroundColor: cfg.backgroundColor,
      x: params.templateId === 'lower-third' ? 0.12 : 0.5,
      y: params.templateId === 'lower-third' ? 0.82 : 0.5,
      animation: 'slide-up',
    },
  };
}

export function createTypographyClip(params: {
  text: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  letterSpacing?: number;
  color?: string;
  gradientFrom?: string;
  gradientTo?: string;
  strokeColor?: string;
  strokeWidth?: number;
  shadowBlur?: number;
  backgroundColor?: string;
  align?: 'left' | 'center' | 'right';
  x?: number;
  y?: number;
  animation?: TextConfig['animation'];
  startTime?: number;
  duration?: number;
}): TimelineClip {
  const textConfig: TextConfig = {
    text: params.text || 'TYPOGRAPHY',
    fontFamily: params.fontFamily || 'Plus Jakarta Sans',
    fontSize: params.fontSize ?? 48,
    fontWeight: params.fontWeight ?? 700,
    letterSpacing: params.letterSpacing ?? 0,
    color: params.color || '#F8FAFC',
    gradientFrom: params.gradientFrom,
    gradientTo: params.gradientTo,
    align: params.align || 'center',
    strokeColor: params.strokeColor || '#0B0C10',
    strokeWidth: params.strokeWidth ?? 4,
    shadowBlur: params.shadowBlur ?? 10,
    backgroundColor: params.backgroundColor || 'transparent',
    x: params.x ?? 0.5,
    y: params.y ?? 0.5,
    animation: params.animation || 'word-by-word',
  };

  return {
    id: `clip-typo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    assetId: 'text-typography',
    trackId: 'track-text',
    name: `Text · ${textConfig.text.slice(0, 22)}`,
    startTime: Number(Math.max(0, params.startTime ?? 0).toFixed(2)),
    duration: Number(Math.max(1.2, params.duration ?? 3.5).toFixed(2)),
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
    textConfig,
  };
}

export function trimSilencesFromProject(
  project: Project,
  minGapSec = 0.25,
): { project: Project; removedSec: number; trimmedClips: number } {
  const sortedMain = [...project.clips]
    .filter((c) => c.trackId === 'track-main')
    .sort((a, b) => a.startTime - b.startTime);

  let cursor = 0;
  let removedSec = 0;
  let trimmedClips = 0;
  const shiftedMainIds = new Map<string, number>();

  for (const clip of sortedMain) {
    const gap = clip.startTime - cursor;
    if (gap > minGapSec) {
      removedSec += gap;
      trimmedClips += 1;
      shiftedMainIds.set(clip.id, Number(cursor.toFixed(3)));
      cursor += clip.duration;
    } else {
      shiftedMainIds.set(clip.id, clip.startTime);
      cursor = Math.max(cursor, clip.startTime + clip.duration);
    }
  }

  // Also shorten overly long pauses (>5.5s) on voice/audio clips slightly when cutting silences
  const nextClips = project.clips.map((clip) => {
    if (shiftedMainIds.has(clip.id)) {
      return { ...clip, startTime: shiftedMainIds.get(clip.id)! };
    }
    if (clip.trackId === 'track-voice' && clip.duration > 6) {
      const shaved = Number((clip.duration * 0.92).toFixed(2));
      removedSec += clip.duration - shaved;
      trimmedClips += 1;
      return { ...clip, duration: shaved };
    }
    return clip;
  });

  return {
    project: {
      ...project,
      clips: nextClips,
      updatedAt: new Date().toISOString(),
    },
    removedSec: Number(removedSec.toFixed(2)),
    trimmedClips,
  };
}

export function reorderClipTrack(
  project: Project,
  clipId: string,
  targetTrackId: string,
): Project {
  const exists = project.tracks.some((t) => t.id === targetTrackId);
  if (!exists) return project;
  return {
    ...project,
    clips: project.clips.map((c) => (c.id === clipId ? { ...c, trackId: targetTrackId } : c)),
    updatedAt: new Date().toISOString(),
  };
}

export function applyProjectPatch(project: Project, patch: ProjectEditPatch): Project {
  let next: Project = {
    ...project,
    clips: project.clips.map((c) => ({ ...c, colorGrade: { ...c.colorGrade }, mask: { ...c.mask } })),
    captions: [...project.captions],
  };

  for (const op of patch.operations) {
    switch (op.type) {
      case 'set_aspect_ratio': {
        next = { ...next, aspectRatio: op.aspectRatio };
        break;
      }
      case 'set_color_grade': {
        next = {
          ...next,
          clips: next.clips.map((c) =>
            c.trackId === 'track-main' || c.trackId === 'track-broll'
              ? {
                  ...c,
                  colorGrade: {
                    ...c.colorGrade,
                    ...op.grade,
                    lutName: op.lutName,
                  },
                }
              : c,
          ),
        };
        break;
      }
      case 'trim_silences': {
        next = trimSilencesFromProject(next, op.minGapSec ?? 0.25).project;
        break;
      }
      case 'add_text_overlay': {
        const txtClip = createTypographyClip({
          text: op.text,
          startTime: op.startTime ?? 0,
          duration: op.duration ?? 3,
          y: op.y ?? 0.25,
          animation: op.animation || 'slide-up',
          color: op.color || '#F8FAFC',
        });
        next = { ...next, clips: [...next.clips, txtClip] };
        break;
      }
      case 'add_motion_graphic': {
        const mgClip = createMotionGraphicClip({
          templateId: op.templateId,
          title: op.title,
          subtitle: op.subtitle,
          startTime: op.startTime ?? 0,
          duration: op.duration ?? 3.5,
        });
        next = { ...next, clips: [...next.clips, mgClip] };
        break;
      }
      case 'add_captions': {
        let tCursor = 0;
        const caps: CaptionSegment[] = op.lines
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line, i) => {
            const startTime = Number(tCursor.toFixed(2));
            const endTime = Number((tCursor + 2.4).toFixed(2));
            tCursor += 2.5;
            return {
              id: `cap-chat-${Date.now()}-${i}`,
              startTime,
              endTime,
              text: line,
              position: 'bottom' as const,
            };
          });
        next = { ...next, captions: caps };
        break;
      }
      case 'set_clip_speed': {
        next = {
          ...next,
          clips: next.clips.map((c) =>
            c.trackId === 'track-main'
              ? {
                  ...c,
                  speed: Math.max(0.25, Math.min(4, op.speed)),
                  speedRamp: op.speedRamp || c.speedRamp,
                }
              : c,
          ),
        };
        break;
      }
      case 'apply_effect': {
        next = {
          ...next,
          clips: next.clips.map((c) =>
            c.trackId === 'track-main'
              ? {
                  ...c,
                  effectPreset: op.effectPreset,
                  effectIntensity: op.effectIntensity ?? 45,
                  colorGrade: {
                    ...c.colorGrade,
                    sharpen: op.sharpen ?? c.colorGrade.sharpen,
                  },
                }
              : c,
          ),
        };
        break;
      }
      case 'set_script': {
        next = { ...next, scriptText: op.scriptText };
        break;
      }
    }
  }

  return {
    ...next,
    updatedAt: new Date().toISOString(),
  };
}

export function assembleDocumentaryProject(
  project: Project,
  plan: DocumentaryPlan,
  assets: MediaAsset[],
): Project {
  const visualAssets = assets.filter((a) => a.kind === 'video' || a.kind === 'image');
  const voiceAsset = assets.find((a) => a.kind === 'audio' && (a.source === 'recording' || a.source === 'tts'));
  const musicAsset = assets.find((a) => a.kind === 'audio' && a.id !== voiceAsset?.id);

  const clips: TimelineClip[] = [];
  const captions: CaptionSegment[] = [];
  let cursor = 0;

  // Cinematic Intro Title Card
  const introClip = createMotionGraphicClip({
    templateId: 'cinematic-intro',
    title: plan.title,
    subtitle: `${plan.templateId.toUpperCase()} DOCUMENTARY`,
    startTime: 0,
    duration: 3.5,
  });
  clips.push(introClip);

  // Build Historical Timeline & Chapter Segments
  const totalChapters = Math.max(1, plan.chapters.length);
  plan.chapters.forEach((chapter, idx) => {
    const dur = Math.max(3, chapter.durationSec || 5);
    const visual = visualAssets[idx % Math.max(1, visualAssets.length)];

    if (visual) {
      clips.push({
        id: `doc-v1-${idx + 1}`,
        assetId: visual.id,
        trackId: 'track-main',
        name: `${chapter.title} · ${visual.name}`,
        startTime: Number(cursor.toFixed(2)),
        duration: dur,
        sourceStart: 0,
        speed: 0.95,
        speedRamp: 'smooth-decel',
        volume: voiceAsset ? 0.2 : 0.65,
        fadeIn: idx === 0 ? 0.5 : 0.25,
        fadeOut: idx === totalChapters - 1 ? 0.6 : 0.25,
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
        opacity: 1,
        keyframes: [
          { id: `dkf-${idx}-1`, time: 0, property: 'scale', value: 1.0, easing: 'linear' },
          { id: `dkf-${idx}-2`, time: dur, property: 'scale', value: 1.12, easing: 'ease-out' },
        ],
        transitionIn: idx === 0 ? 'fade' : 'dissolve',
        transitionInDuration: 0.45,
        transitionOut: 'dissolve',
        transitionOutDuration: 0.35,
        colorGrade: { ...COLOR_LUTS['Matte Editorial'] },
        mask: { ...DEFAULT_MASK },
      });
    }

    // Chapter Lower Third + Historical Marker
    const histEvent = plan.historicalTimeline[idx];
    clips.push(
      createMotionGraphicClip({
        templateId: 'lower-third',
        title: histEvent ? `${histEvent.year} — ${histEvent.headline}` : chapter.title,
        subtitle: histEvent ? histEvent.summary : `Chapter ${idx + 1} · ${chapter.brollKeyword}`,
        startTime: Number((cursor + 0.4).toFixed(2)),
        duration: Math.min(dur - 0.5, 3.2),
      }),
    );

    if (chapter.narration.trim()) {
      captions.push({
        id: `doc-cap-${idx + 1}`,
        startTime: Number((cursor + 0.2).toFixed(2)),
        endTime: Number((cursor + dur - 0.2).toFixed(2)),
        text: chapter.narration.trim(),
        position: 'bottom',
      });
    }

    cursor += dur;
  });

  // Documentary Outro Card
  clips.push(
    createMotionGraphicClip({
      templateId: 'subscribe-outro',
      title: 'Thank You For Watching',
      subtitle: plan.title,
      startTime: Number(Math.max(0, cursor - 2.5).toFixed(2)),
      duration: 2.5,
    }),
  );

  if (voiceAsset) {
    clips.push({
      id: 'doc-voice-track',
      assetId: voiceAsset.id,
      trackId: 'track-voice',
      name: voiceAsset.name,
      startTime: 0,
      duration: Number(Math.min(cursor, Math.max(2, voiceAsset.duration)).toFixed(2)),
      sourceStart: 0,
      speed: 1,
      speedRamp: 'uniform',
      volume: 1,
      fadeIn: 0.2,
      fadeOut: 0.3,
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
      audioCleanup: { noiseReduction: true, voiceEnhance: true, highpass: true },
    });
  }

  if (musicAsset) {
    clips.push({
      id: 'doc-music-track',
      assetId: musicAsset.id,
      trackId: 'track-music',
      name: musicAsset.name,
      startTime: 0,
      duration: Number(cursor.toFixed(2)),
      sourceStart: 0,
      speed: 1,
      speedRamp: 'uniform',
      volume: 0.28,
      fadeIn: 0.6,
      fadeOut: 1.0,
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

  const combinedScript = plan.chapters.map((c) => c.narration).join('\n\n');

  return {
    ...project,
    name: plan.title || project.name,
    assets: Array.from(new Map([...project.assets, ...assets].map((a) => [a.id, a])).values()),
    clips,
    captions,
    scriptText: combinedScript,
    documentaryPlan: plan,
    updatedAt: new Date().toISOString(),
  };
}

export function buildLocalChatEditPatch(
  prompt: string,
  project: Project,
  parsedDocText?: string,
): { reply: string; patch?: ProjectEditPatch } {
  const lower = prompt.toLowerCase();
  const ops: ProjectEditPatch['operations'] = [];
  const diffs: string[] = [];

  if (/silence|pause|dead\s*air|gap|साइलेंस|चुप/.test(lower)) {
    ops.push({ type: 'trim_silences', minGapSec: 0.2 });
    diffs.push('Compress timeline gaps > 0.2s and trim trailing voice pauses');
  }

  if (/9:16|reel|short|vertical|tik\s*tok/.test(lower)) {
    ops.push({ type: 'set_aspect_ratio', aspectRatio: '9:16' });
    diffs.push('Switch project aspect ratio to 9:16 Vertical (Reels / Shorts)');
  } else if (/16:9|youtube|landscape|wide/.test(lower)) {
    ops.push({ type: 'set_aspect_ratio', aspectRatio: '16:9' });
    diffs.push('Switch project aspect ratio to 16:9 Landscape');
  } else if (/1:1|square|instagram/.test(lower)) {
    ops.push({ type: 'set_aspect_ratio', aspectRatio: '1:1' });
    diffs.push('Switch project aspect ratio to 1:1 Square');
  }

  if (/tokyo|neon|cool|blue|night|cyber/.test(lower)) {
    ops.push({ type: 'set_color_grade', lutName: 'Tokyo Night', grade: COLOR_LUTS['Tokyo Night'] });
    diffs.push('Apply Tokyo Night color LUT (cool shadows, crisp contrast)');
  } else if (/warm|golden|sun|alpine|amber/.test(lower)) {
    ops.push({ type: 'set_color_grade', lutName: 'Golden Alpine', grade: COLOR_LUTS['Golden Alpine'] });
    diffs.push('Apply Golden Alpine color LUT (warm golden highlights)');
  } else if (/noir|mono|black\s*and\s*white|bw|grayscale/.test(lower)) {
    ops.push({ type: 'set_color_grade', lutName: 'High-Contrast Mono', grade: COLOR_LUTS['High-Contrast Mono'] });
    diffs.push('Apply High-Contrast Monochrome color grade');
  } else if (/cinematic|editorial|documentary|matte|color|grade/.test(lower)) {
    ops.push({ type: 'set_color_grade', lutName: 'Matte Editorial', grade: COLOR_LUTS['Matte Editorial'] });
    diffs.push('Apply Matte Editorial cinematic color grade');
  }

  if (/slow\s*mo|slow\s*motion|slow/.test(lower)) {
    ops.push({ type: 'set_clip_speed', speed: 0.65, speedRamp: 'hero-slowmo' });
    diffs.push('Set main clips to 0.65x Hero Slow-Mo speed ramp');
  } else if (/fast|speed\s*up|hyperlapse|timelapse/.test(lower)) {
    ops.push({ type: 'set_clip_speed', speed: 1.75, speedRamp: 'ramp-up' });
    diffs.push('Speed up main clips to 1.75x with Ramp Up curve');
  }

  let effect: EffectPreset | undefined;
  if (/glow|bloom/.test(lower)) effect = 'glow';
  else if (/grain|film|vintage/.test(lower)) effect = 'film-grain';
  else if (/shake|handheld|impact/.test(lower)) effect = 'camera-shake';
  else if (/blur/.test(lower)) effect = 'blur';

  if (effect || /sharpen|crisp/.test(lower)) {
    ops.push({
      type: 'apply_effect',
      effectPreset: effect || 'none',
      effectIntensity: 45,
      sharpen: /sharpen|crisp/.test(lower) ? 35 : undefined,
    });
    diffs.push(`Apply visual effect (${effect || 'sharpen'}) across main video clips`);
  }

  const titleMatch = prompt.match(/(?:title|text|heading|overlay)\s*(?:saying|as|:)?\s*["“']([^"”']+)["”']/i);
  if (titleMatch?.[1] || /\badd\s+title\b|\bintro\b|\blower\s*third\b/.test(lower)) {
    const titleText = titleMatch?.[1] || (parsedDocText ? parsedDocText.split(/\n+/)[0].slice(0, 36) : `${project.name} · Highlight`);
    if (/lower\s*third/.test(lower)) {
      ops.push({
        type: 'add_motion_graphic',
        templateId: 'lower-third',
        title: titleText,
        subtitle: 'Featured Segment',
        startTime: 0.5,
        duration: 3.5,
      });
      diffs.push(`Insert animated Lower Third graphic: "${titleText}"`);
    } else if (/intro/.test(lower)) {
      ops.push({
        type: 'add_motion_graphic',
        templateId: 'cinematic-intro',
        title: titleText,
        subtitle: 'Studio Cut',
        startTime: 0,
        duration: 3.5,
      });
      diffs.push(`Insert Cinematic Intro motion graphic: "${titleText}"`);
    } else {
      ops.push({
        type: 'add_text_overlay',
        text: titleText,
        startTime: 0.3,
        duration: 3,
        y: 0.22,
        animation: 'word-by-word',
      });
      diffs.push(`Add animated title overlay: "${titleText}"`);
    }
  }

  if (parsedDocText?.trim() || /caption|subtitle/.test(lower)) {
    const sourceText = parsedDocText?.trim() || project.scriptText || 'Every frame carries story and rhythm. Crafted inside ReferenceCut AI.';
    const lines = sourceText
      .split(/[.!?\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
    if (lines.length > 0) {
      ops.push({ type: 'set_script', scriptText: sourceText });
      ops.push({ type: 'add_captions', lines });
      diffs.push(`Sync ${lines.length} timed subtitle captions from script/document`);
    }
  }

  if (ops.length === 0) {
    return {
      reply:
        'Try telling me a concrete edit to preview, such as: "Remove silences, apply Golden Alpine warm color grade, add intro title \'My Story\', and switch to 9:16 Reels format." You can also attach a video, audio file, or TXT/PDF script.',
    };
  }

  return {
    reply: `I prepared ${ops.length} timeline edit${ops.length === 1 ? '' : 's'} for "${project.name}". Review the changes below and click Apply Changes to update your timeline (with 1-click Undo).`,
    patch: {
      id: `patch-${Date.now()}`,
      summary: diffs[0],
      diffLines: diffs,
      operations: ops,
    },
  };
}
