import { useEffect, useRef } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import type { MediaAsset, Project, TimelineClip } from '../engine/types';
import {
  interpolateKeyframes,
  mapTimelineToSourceTime,
} from '../engine/timelineMath';
import { renderMotionGraphicFrame } from './MotionGraphicsStudio';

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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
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

  // Cleanup audio/video on unmount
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

  const applyChromaKey = (
    src: HTMLVideoElement | HTMLImageElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    keyHex: string,
    similarity: number,
  ): HTMLCanvasElement => {
    if (!offscreenCanvasRef.current) {
      offscreenCanvasRef.current = document.createElement('canvas');
    }
    const oc = offscreenCanvasRef.current;
    const targetW = 320;
    const targetH = Math.max(180, Math.round((sh / Math.max(1, sw)) * 320));
    oc.width = targetW;
    oc.height = targetH;
    const octx = oc.getContext('2d');
    if (!octx) return oc;
    octx.drawImage(src, sx, sy, sw, sh, 0, 0, targetW, targetH);

    const cleanHex = keyHex.replace('#', '');
    const kr = parseInt(cleanHex.slice(0, 2) || '00', 16);
    const kg = parseInt(cleanHex.slice(2, 4) || 'ff', 16);
    const kb = parseInt(cleanHex.slice(4, 6) || '00', 16);
    const threshold = Math.max(18, similarity * 255 * 1.4);

    try {
      const imgData = octx.getImageData(0, 0, targetW, targetH);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const dist = Math.hypot(d[i] - kr, d[i + 1] - kg, d[i + 2] - kb);
        if (dist < threshold) {
          d[i + 3] = 0;
        }
      }
      octx.putImageData(imgData, 0, 0);
    } catch {
      // Ignore tainted cross-origin pixels gracefully
    }
    return oc;
  };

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

      const effectiveLocal =
        typeof clip.freezeAt === 'number' && clip.freezeAt >= 0 && localTime > clip.freezeAt
          ? clip.freezeAt
          : localTime;

      let sourceTime = mapTimelineToSourceTime(
        effectiveLocal,
        clip.duration,
        clip.sourceStart,
        clip.speed,
        clip.speedRamp,
      );
      if (clip.reversed) {
        sourceTime = Math.max(0, (asset.duration || clip.duration) - sourceTime);
      }

      let mediaSource: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | null = null;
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

      const crop = clip.crop || { x: 0, y: 0, width: 1, height: 1 };
      const sx = Math.max(0, crop.x * mediaW);
      const sy = Math.max(0, crop.y * mediaH);
      const sw = Math.max(10, Math.min(mediaW - sx, crop.width * mediaW));
      const sh = Math.max(10, Math.min(mediaH - sy, crop.height * mediaH));

      let drawSrc: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement = mediaSource;
      let useFullOffscreen = false;
      if (clip.chromaKey?.enabled && !(mediaSource instanceof HTMLCanvasElement)) {
        drawSrc = applyChromaKey(
          mediaSource,
          sx,
          sy,
          sw,
          sh,
          clip.chromaKey.color || '#00FF00',
          clip.chromaKey.similarity || 0.22,
        );
        useFullOffscreen = true;
      }

      // Keyframe interpolation
      const kfX = interpolateKeyframes(clip.keyframes, 'x', localTime, clip.x);
      const kfY = interpolateKeyframes(clip.keyframes, 'y', localTime, clip.y);
      const kfScale = interpolateKeyframes(clip.keyframes, 'scale', localTime, clip.scale);
      const kfRot = interpolateKeyframes(clip.keyframes, 'rotation', localTime, clip.rotation);
      let kfOpacity = interpolateKeyframes(clip.keyframes, 'opacity', localTime, clip.opacity);

      let txOffset = 0;
      let txScale = 1;
      let txRot = 0;
      let txBlur = 0;
      let wipePct = 1;

      if (clip.transitionIn !== 'none' && clip.transitionInDuration > 0 && localTime < clip.transitionInDuration) {
        const p = localTime / clip.transitionInDuration;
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
        const p = (clip.duration - localTime) / clip.transitionOutDuration;
        kfOpacity *= Math.max(0, Math.min(1, p));
      }

      // Camera shake offset
      let shakeX = 0;
      let shakeY = 0;
      const fxAmp = ((clip.effectIntensity ?? 50) / 100);
      if (clip.effectPreset === 'camera-shake') {
        shakeX = Math.sin(t * 26) * 8 * fxAmp;
        shakeY = Math.cos(t * 31) * 6 * fxAmp;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, kfOpacity));

      if (wipePct < 1) {
        ctx.beginPath();
        ctx.rect(0, 0, w * wipePct, h);
        ctx.clip();
      }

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

      const g = clip.colorGrade;
      const sharpContrast = (g.sharpen || 0) * 0.15;
      const bright = Math.max(20, 100 + g.brightness + g.exposure * 0.6 + (clip.effectPreset === 'glow' ? 14 * fxAmp : 0));
      const contr = Math.max(20, 100 + g.contrast + sharpContrast);
      const sat = Math.max(0, 100 + g.saturation);
      const fxBlur =
        clip.effectPreset === 'blur'
          ? 7 * fxAmp
          : clip.effectPreset === 'motion-blur'
            ? 2.8 * fxAmp
            : 0;
      const totalBlur = txBlur + fxBlur;
      ctx.filter = `brightness(${bright}%) contrast(${contr}%) saturate(${sat}%)${
        totalBlur > 0.2 ? ` blur(${totalBlur.toFixed(1)}px)` : ''
      }`;

      const coverScale = Math.max(w / sw, h / sh);
      const drawW = sw * coverScale;
      const drawH = sh * coverScale;

      ctx.translate(w / 2 + kfX * w + txOffset + shakeX, h / 2 + kfY * h + shakeY);
      ctx.rotate(((kfRot + txRot) * Math.PI) / 180);
      ctx.scale(
        kfScale * txScale * (clip.flipX ? -1 : 1),
        kfScale * txScale * (clip.flipY ? -1 : 1),
      );

      if (useFullOffscreen && drawSrc instanceof HTMLCanvasElement) {
        ctx.drawImage(drawSrc, -drawW / 2, -drawH / 2, drawW, drawH);
      } else {
        ctx.drawImage(drawSrc, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
      }
      ctx.filter = 'none';

      if (Math.abs(g.temperature) > 2) {
        ctx.fillStyle =
          g.temperature > 0
            ? `rgba(255, 165, 60, ${Math.min(0.22, g.temperature / 260)})`
            : `rgba(60, 145, 255, ${Math.min(0.22, Math.abs(g.temperature) / 260)})`;
        ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
      }

      if (clip.effectPreset === 'film-grain') {
        ctx.fillStyle = `rgba(255,255,255,${0.04 * fxAmp})`;
        for (let i = 0; i < 45; i++) {
          const gx = ((Math.sin(t * 97 + i * 19) * 0.5) * drawW);
          const gy = ((Math.cos(t * 83 + i * 29) * 0.5) * drawH);
          ctx.fillRect(gx, gy, 2, 2);
        }
      }

      ctx.restore();
    };

    const mainClips = proj.clips.filter((c) => c.trackId === 'track-main');
    const brollClips = proj.clips.filter((c) => c.trackId === 'track-broll');
    mainClips.forEach(drawVisualClip);
    brollClips.forEach(drawVisualClip);

    // Draw T1 Text Overlays & Motion Graphics
    const overlayClips = proj.clips.filter(
      (c) => c.trackId === 'track-text' && !hiddenTracks.has(c.trackId),
    );
    for (const tc of overlayClips) {
      const localTime = t - tc.startTime;
      if (localTime < 0 || localTime > tc.duration) continue;

      if (tc.motionGraphic) {
        ctx.save();
        const prog = localTime / Math.max(0.5, tc.duration);
        renderMotionGraphicFrame(ctx, w, h, tc.motionGraphic, prog, true);
        ctx.restore();
        continue;
      }

      if (!tc.textConfig?.text) continue;
      const cfg = tc.textConfig;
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
      } else if (cfg.animation === 'bounce' && localTime < 0.45) {
        const p = localTime / 0.45;
        scale = 0.8 + Math.abs(Math.sin(p * Math.PI * 1.5)) * 0.26;
      } else if (cfg.animation === 'kinetic-split' && localTime < 0.4) {
        const p = localTime / 0.4;
        scale = 0.88 + 0.12 * p;
      } else if (cfg.animation === 'typewriter') {
        const p = Math.min(1, localTime / Math.max(0.5, tc.duration * 0.65));
        displayedText = cfg.text.slice(0, Math.max(1, Math.floor(cfg.text.length * p)));
      } else if (cfg.animation === 'word-by-word') {
        const words = cfg.text.split(/\s+/).filter(Boolean);
        const p = Math.min(1, localTime / Math.max(0.6, tc.duration * 0.75));
        displayedText = words.slice(0, Math.max(1, Math.ceil(words.length * p))).join(' ');
      }

      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      const fontPx = Math.max(18, Math.round((cfg.fontSize / 1080) * h * 1.15));
      ctx.font = `${cfg.fontWeight || 700} ${fontPx}px "${cfg.fontFamily}", "Noto Sans Devanagari", sans-serif`;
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
      if (cfg.gradientFrom && cfg.gradientTo) {
        const grad = ctx.createLinearGradient(-metrics.width / 2, 0, metrics.width / 2, 0);
        grad.addColorStop(0, cfg.gradientFrom);
        grad.addColorStop(1, cfg.gradientTo);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = cfg.color;
      }
      ctx.fillText(displayedText, 0, 0);
      ctx.restore();
    }

    // Draw Active Captions
    const activeCaption = proj.captions.find((c) => t >= c.startTime && t <= c.endTime);
    if (activeCaption) {
      ctx.save();
      const capPx = Math.max(16, Math.round(h * 0.038));
      ctx.font = `600 ${capPx}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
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

  useEffect(() => {
    if (!isPlaying) {
      syncAudioAt(currentTime, false);
      drawFrameAt(currentTime);
    }
  }, [currentTime, project, isPlaying]);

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

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => undefined);
    }
  };

  const canvasDims =
    project.aspectRatio === '9:16'
      ? { width: 540, height: 960, aspectClass: 'aspect-[9/16] max-h-[340px]' }
      : project.aspectRatio === '1:1'
        ? { width: 720, height: 720, aspectClass: 'aspect-square max-h-[340px]' }
        : { width: 960, height: 540, aspectClass: 'aspect-video max-h-[340px]' };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full flex items-center justify-center bg-[#07080B] rounded-xl border rc-divider p-2 overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        data-testid="program-monitor-canvas"
        width={canvasDims.width}
        height={canvasDims.height}
        className={`rounded-lg bg-black shadow-xl ${canvasDims.aspectClass} w-auto h-full object-contain`}
      />
      <button
        type="button"
        onClick={toggleFullscreen}
        aria-label="Toggle fullscreen monitor preview"
        title="Fullscreen Preview"
        className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white/80 hover:text-white transition-colors"
      >
        {typeof document !== 'undefined' && document.fullscreenElement ? (
          <Minimize2 className="w-4 h-4" />
        ) : (
          <Maximize2 className="w-4 h-4" />
        )}
      </button>
    </div>
  );
}
