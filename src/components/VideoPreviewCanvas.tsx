import { useEffect, useRef } from 'react';
import type { MediaAsset, Project, TimelineClip } from '../engine/types';
import {
  interpolateKeyframes,
  mapTimelineToSourceTime,
} from '../engine/timelineMath';

interface VideoPreviewCanvasProps {
  project: Project;
  currentTime: number;
  isPlaying: boolean;
  duration: number;
  onTimeUpdate: (time: number) => void;
  onPlaybackEnd: () => void;
}

export function VideoPreviewCanvas({
  project,
  currentTime,
  isPlaying,
  duration,
  onTimeUpdate,
  onPlaybackEnd,
}: VideoPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElementsRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const imageElementsRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  const projectRef = useRef(project);
  projectRef.current = project;
  const playheadRef = useRef(currentTime);
  playheadRef.current = currentTime;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  // Keep media element cache synced with project assets
  useEffect(() => {
    const videos = videoElementsRef.current;
    const images = imageElementsRef.current;
    const audios = audioElementsRef.current;

    const triggerRedraw = () => {
      if (!isPlayingRef.current) {
        drawFrameAt(playheadRef.current, false);
      }
    };

    for (const asset of project.assets) {
      if (asset.thumbnailUrl && !images.has(`thumb:${asset.id}`)) {
        const thumbImg = new Image();
        thumbImg.crossOrigin = 'anonymous';
        thumbImg.onload = triggerRedraw;
        thumbImg.src = asset.thumbnailUrl;
        images.set(`thumb:${asset.id}`, thumbImg);
      }
      if (asset.kind === 'video' && !videos.has(asset.id)) {
        const v = document.createElement('video');
        v.src = asset.url;
        v.preload = 'auto';
        v.muted = true; // Canvas compositor plays audio tracks separately
        v.playsInline = true;
        v.crossOrigin = 'anonymous';
        v.addEventListener('loadeddata', triggerRedraw);
        v.addEventListener('seeked', triggerRedraw);
        videos.set(asset.id, v);
      } else if (asset.kind === 'image' && !images.has(asset.id)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = triggerRedraw;
        img.src = asset.url;
        images.set(asset.id, img);
      } else if (asset.kind === 'audio' && !audios.has(asset.id)) {
        const a = document.createElement('audio');
        a.src = asset.url;
        a.preload = 'auto';
        a.crossOrigin = 'anonymous';
        audios.set(asset.id, a);
      }
    }
    triggerRedraw();
  }, [project.assets]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      audioElementsRef.current.forEach((a) => {
        a.pause();
        a.src = '';
      });
      videoElementsRef.current.forEach((v) => {
        v.pause();
        v.src = '';
      });
    };
  }, []);

  const drawFrameAt = (t: number, allowSeek = true) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const proj = projectRef.current;
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#07080B';
    ctx.fillRect(0, 0, w, h);

    const assetMap = new Map<string, MediaAsset>();
    for (const a of proj.assets) assetMap.set(a.id, a);

    const hiddenTracks = new Set(proj.tracks.filter((tr) => !tr.visible).map((tr) => tr.id));

    const drawVisualClip = (clip: TimelineClip) => {
      if (hiddenTracks.has(clip.trackId)) return;
      const asset = assetMap.get(clip.assetId);
      if (!asset) return;

      const localTime = t - clip.startTime;
      if (localTime < 0 || localTime > clip.duration) return;

      const sourceTime = mapTimelineToSourceTime(
        localTime,
        clip.duration,
        clip.sourceStart,
        clip.speed,
        clip.speedRamp,
      );

      let mediaSource: HTMLVideoElement | HTMLImageElement | null = null;
      let mediaW = asset.width || 1280;
      let mediaH = asset.height || 720;

      if (asset.kind === 'video') {
        const v = videoElementsRef.current.get(asset.id);
        if (v && v.readyState >= 2) {
          const safeDur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 6;
          const wrappedTime = Math.min(safeDur - 0.05, Math.max(0, sourceTime % safeDur));
          if (allowSeek && !v.seeking && Math.abs(v.currentTime - wrappedTime) > 0.2) {
            v.currentTime = wrappedTime;
          }
          mediaSource = v;
          mediaW = v.videoWidth || mediaW;
          mediaH = v.videoHeight || mediaH;
        } else {
          const thumb = imageElementsRef.current.get(`thumb:${asset.id}`);
          if (thumb && thumb.complete && thumb.naturalWidth > 0) {
            mediaSource = thumb;
            mediaW = thumb.naturalWidth;
            mediaH = thumb.naturalHeight;
          }
        }
      } else if (asset.kind === 'image') {
        const img = imageElementsRef.current.get(asset.id);
        if (img && img.complete && img.naturalWidth > 0) {
          mediaSource = img;
          mediaW = img.naturalWidth;
          mediaH = img.naturalHeight;
        }
      }

      if (!mediaSource) return;

      // Keyframe interpolation
      const kfX = interpolateKeyframes(clip.keyframes, 'x', localTime, clip.x);
      const kfY = interpolateKeyframes(clip.keyframes, 'y', localTime, clip.y);
      const kfScale = interpolateKeyframes(clip.keyframes, 'scale', localTime, clip.scale);
      const kfRot = interpolateKeyframes(clip.keyframes, 'rotation', localTime, clip.rotation);
      let kfOpacity = interpolateKeyframes(clip.keyframes, 'opacity', localTime, clip.opacity);

      // Transitions
      let txOffset = 0;
      let txScale = 1;
      let txRot = 0;
      let txBlur = 0;
      let wipePct = 1;

      if (clip.transitionIn !== 'none' && clip.transitionInDuration > 0 && localTime < clip.transitionInDuration) {
        const p = localTime / clip.transitionInDuration; // 0..1
        switch (clip.transitionIn) {
          case 'fade':
          case 'dissolve':
            kfOpacity *= p;
            break;
          case 'slide-left':
            txOffset = (1 - p) * w;
            break;
          case 'slide-right':
            txOffset = -(1 - p) * w;
            break;
          case 'zoom-in':
            txScale = 0.8 + 0.2 * p;
            kfOpacity *= p;
            break;
          case 'zoom-out':
            txScale = 1.25 - 0.25 * p;
            kfOpacity *= p;
            break;
          case 'blur':
            txBlur = (1 - p) * 14;
            kfOpacity *= p;
            break;
          case 'spin':
            txRot = (1 - p) * -45;
            kfOpacity *= p;
            break;
          case 'wipe':
            wipePct = p;
            break;
        }
      }

      if (
        clip.transitionOut !== 'none' &&
        clip.transitionOutDuration > 0 &&
        localTime > clip.duration - clip.transitionOutDuration
      ) {
        const p = (clip.duration - localTime) / clip.transitionOutDuration; // 1..0
        kfOpacity *= Math.max(0, Math.min(1, p));
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, kfOpacity));

      // Apply Wipe transition clip
      if (wipePct < 1) {
        ctx.beginPath();
        ctx.rect(0, 0, w * wipePct, h);
        ctx.clip();
      }

      // Apply Masking
      if (clip.mask.type !== 'none') {
        const mx = w / 2 + clip.mask.x * w;
        const my = h / 2 + clip.mask.y * h;
        const mw = clip.mask.width * w;
        const mh = clip.mask.height * h;
        ctx.beginPath();
        if (clip.mask.type === 'circle') {
          ctx.ellipse(mx, my, mw / 2, mh / 2, 0, 0, Math.PI * 2);
        } else {
          ctx.rect(mx - mw / 2, my - mh / 2, mw, mh);
        }
        ctx.clip();
      }

      // Color grading filter
      const g = clip.colorGrade;
      const bright = Math.max(20, 100 + g.brightness + g.exposure * 0.6);
      const contr = Math.max(20, 100 + g.contrast);
      const sat = Math.max(0, 100 + g.saturation);
      ctx.filter = `brightness(${bright}%) contrast(${contr}%) saturate(${sat}%)${txBlur > 0.2 ? ` blur(${txBlur.toFixed(1)}px)` : ''}`;

      // Cover aspect ratio scaling
      const coverScale = Math.max(w / mediaW, h / mediaH);
      const drawW = mediaW * coverScale;
      const drawH = mediaH * coverScale;

      ctx.translate(w / 2 + kfX * w + txOffset, h / 2 + kfY * h);
      ctx.rotate(((kfRot + txRot) * Math.PI) / 180);
      ctx.scale(kfScale * txScale, kfScale * txScale);
      ctx.drawImage(mediaSource, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.filter = 'none';

      // Subtle temperature & tint color wash
      if (Math.abs(g.temperature) > 2) {
        ctx.fillStyle =
          g.temperature > 0
            ? `rgba(255, 165, 60, ${Math.min(0.22, g.temperature / 260)})`
            : `rgba(60, 145, 255, ${Math.min(0.22, Math.abs(g.temperature) / 260)})`;
        ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
      }

      ctx.restore();
    };

    // Draw V1 Main then V2 B-Roll
    const mainClips = proj.clips.filter((c) => c.trackId === 'track-main');
    const brollClips = proj.clips.filter((c) => c.trackId === 'track-broll');
    mainClips.forEach(drawVisualClip);
    brollClips.forEach(drawVisualClip);

    // Draw T1 Text Overlays
    const textClips = proj.clips.filter(
      (c) => c.trackId === 'track-text' && !hiddenTracks.has(c.trackId) && c.textConfig?.text,
    );
    for (const tc of textClips) {
      const localTime = t - tc.startTime;
      if (localTime < 0 || localTime > tc.duration) continue;
      const cfg = tc.textConfig!;
      ctx.save();

      let alpha = 1;
      let yOffset = 0;
      let scale = 1;
      let displayedText = cfg.text;

      if (cfg.animation === 'fade' && localTime < 0.35) {
        alpha = localTime / 0.35;
      } else if (cfg.animation === 'slide-up' && localTime < 0.35) {
        const p = localTime / 0.35;
        alpha = p;
        yOffset = (1 - p) * 24;
      } else if (cfg.animation === 'pop' && localTime < 0.3) {
        const p = localTime / 0.3;
        scale = 0.75 + 0.25 * p;
      } else if (cfg.animation === 'typewriter') {
        const p = Math.min(1, localTime / Math.max(0.5, tc.duration * 0.65));
        displayedText = cfg.text.slice(0, Math.max(1, Math.floor(cfg.text.length * p)));
      }

      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      const fontPx = Math.max(18, Math.round((cfg.fontSize / 1080) * h * 1.15));
      ctx.font = `700 ${fontPx}px "${cfg.fontFamily}", sans-serif`;
      ctx.textAlign = cfg.align;
      ctx.textBaseline = 'middle';

      const px = cfg.x * w;
      const py = cfg.y * h + yOffset;
      ctx.translate(px, py);
      ctx.scale(scale, scale);

      const metrics = ctx.measureText(displayedText);
      const padX = 16;
      const padY = 10;
      if (cfg.backgroundColor && cfg.backgroundColor !== 'transparent') {
        ctx.fillStyle = cfg.backgroundColor;
        const boxX =
          cfg.align === 'center'
            ? -metrics.width / 2 - padX
            : cfg.align === 'right'
              ? -metrics.width - padX
              : -padX;
        ctx.fillRect(boxX, -fontPx / 2 - padY / 2, metrics.width + padX * 2, fontPx + padY);
      }

      if (cfg.shadowBlur > 0) {
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = cfg.shadowBlur;
      }
      if (cfg.strokeWidth > 0) {
        ctx.lineWidth = cfg.strokeWidth;
        ctx.strokeStyle = cfg.strokeColor;
        ctx.strokeText(displayedText, 0, 0);
      }
      ctx.fillStyle = cfg.color;
      ctx.fillText(displayedText, 0, 0);
      ctx.restore();
    }

    // Draw Active Captions
    const activeCaption = proj.captions.find((c) => t >= c.startTime && t <= c.endTime);
    if (activeCaption) {
      ctx.save();
      const capPx = Math.max(16, Math.round(h * 0.038));
      ctx.font = `600 ${capPx}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cy =
        activeCaption.position === 'top'
          ? h * 0.14
          : activeCaption.position === 'center'
            ? h * 0.5
            : h * 0.85;

      const m = ctx.measureText(activeCaption.text);
      const maxBoxW = Math.min(w * 0.9, m.width + 28);
      ctx.fillStyle = 'rgba(11, 12, 16, 0.72)';
      ctx.fillRect(w / 2 - maxBoxW / 2, cy - capPx * 0.85, maxBoxW, capPx * 1.7);

      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(activeCaption.text, w / 2, cy, w * 0.86);
      ctx.restore();
    }
  };

  // Sync audio playback when playing
  const syncAudioAt = (t: number, playing: boolean) => {
    const proj = projectRef.current;
    const mutedTracks = new Set(proj.tracks.filter((tr) => tr.muted).map((tr) => tr.id));
    const audioClips = proj.clips.filter(
      (c) => (c.trackId === 'track-voice' || c.trackId === 'track-music') && !mutedTracks.has(c.trackId),
    );

    const activeAssetIds = new Set<string>();
    for (const clip of audioClips) {
      if (t >= clip.startTime && t <= clip.startTime + clip.duration) {
        activeAssetIds.add(clip.assetId);
        const el = audioElementsRef.current.get(clip.assetId);
        if (!el) continue;

        const localT = t - clip.startTime;
        let vol = clip.volume;
        if (clip.fadeIn > 0 && localT < clip.fadeIn) vol *= localT / clip.fadeIn;
        if (clip.fadeOut > 0 && localT > clip.duration - clip.fadeOut) {
          vol *= Math.max(0, (clip.duration - localT) / clip.fadeOut);
        }
        el.volume = Math.max(0, Math.min(1, vol));

        const targetSrcT = clip.sourceStart + localT;
        if (Math.abs(el.currentTime - targetSrcT) > 0.25) {
          el.currentTime = targetSrcT;
        }
        if (playing && el.paused) {
          el.play().catch(() => undefined);
        } else if (!playing && !el.paused) {
          el.pause();
        }
      }
    }

    audioElementsRef.current.forEach((el, assetId) => {
      if (!activeAssetIds.has(assetId) && !el.paused) {
        el.pause();
      }
    });
  };

  // Render on scrub/project change
  useEffect(() => {
    if (!isPlaying) {
      syncAudioAt(currentTime, false);
      drawFrameAt(currentTime);
    }
  }, [currentTime, project, isPlaying]);

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let localCursor = playheadRef.current;

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      localCursor += dt;

      if (localCursor >= Math.max(0.5, duration)) {
        syncAudioAt(0, false);
        onTimeUpdate(0);
        onPlaybackEnd();
        return;
      }

      syncAudioAt(localCursor, true);
      drawFrameAt(localCursor);
      onTimeUpdate(Number(localCursor.toFixed(3)));
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      syncAudioAt(localCursor, false);
    };
  }, [isPlaying, duration]);

  const canvasDims =
    project.aspectRatio === '9:16'
      ? { width: 540, height: 960, aspectClass: 'aspect-[9/16] max-h-[340px]' }
      : project.aspectRatio === '1:1'
        ? { width: 720, height: 720, aspectClass: 'aspect-square max-h-[340px]' }
        : { width: 960, height: 540, aspectClass: 'aspect-video max-h-[340px]' };

  return (
    <div className="w-full h-full flex items-center justify-center bg-[#07080B] rounded-xl border border-[#222634] p-2 overflow-hidden">
      <canvas
        ref={canvasRef}
        data-testid="program-monitor-canvas"
        width={canvasDims.width}
        height={canvasDims.height}
        className={`rounded-lg bg-black shadow-xl ${canvasDims.aspectClass} w-auto h-full object-contain`}
      />
    </div>
  );
}
