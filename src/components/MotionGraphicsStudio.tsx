import { useEffect, useRef, useState } from 'react';
import { Download, Layers, Pause, Play, Plus, Sparkles } from 'lucide-react';
import type { MotionGraphicConfig, MotionGraphicTemplateId, Project } from '../engine/types';
import { createMotionGraphicClip } from '../engine/projectOps';

interface MotionGraphicsStudioProps {
  project: Project;
  onAddClipToTimeline: (updatedProject: Project) => void;
  onOpenEditor: () => void;
}

const TEMPLATES: Array<{
  id: MotionGraphicTemplateId;
  label: string;
  desc: string;
  defaultTitle: string;
  defaultSub: string;
  primary: string;
  accent: string;
}> = [
  {
    id: 'title-reveal',
    label: 'Title Reveal',
    desc: 'Animated accent bar + crisp headline reveal',
    defaultTitle: 'THE UNTOLD STORY',
    defaultSub: 'Chapter 01 · Origin',
    primary: '#3B82F6',
    accent: '#22D3EE',
  },
  {
    id: 'lower-third',
    label: 'Lower Third',
    desc: 'Broadcast speaker name & role banner',
    defaultTitle: 'Aarav Sharma',
    defaultSub: 'Lead Documentary Filmmaker',
    primary: '#2563EB',
    accent: '#38BDF8',
  },
  {
    id: 'logo-pulse',
    label: 'Logo Animation',
    desc: 'Rotating geometric emblem + rhythmic ring pulse',
    defaultTitle: 'REFERENCECUT STUDIO',
    defaultSub: 'Original Production',
    primary: '#6366F1',
    accent: '#34D399',
  },
  {
    id: 'cinematic-intro',
    label: 'Cinematic Intro',
    desc: 'Letterbox film card with slow zoom reveal',
    defaultTitle: 'A FILM BY CREATOR',
    defaultSub: 'SHOT IN 4K · 24 FPS',
    primary: '#F59E0B',
    accent: '#FDE68A',
  },
  {
    id: 'subscribe-outro',
    label: 'Subscribe & Outro',
    desc: 'High-retention bell chime CTA card',
    defaultTitle: 'SUBSCRIBE FOR PART 2',
    defaultSub: 'New episodes every Friday',
    primary: '#EF4444',
    accent: '#F8FAFC',
  },
  {
    id: 'stat-infographic',
    label: 'Data Infographic',
    desc: 'Animated bar chart for explainers & docs',
    defaultTitle: 'GROWTH TIMELINE',
    defaultSub: 'Key Metrics Breakdown',
    primary: '#10B981',
    accent: '#60A5FA',
  },
  {
    id: 'kinetic-badge',
    label: 'Kinetic Badge',
    desc: 'Callout seal for hooks & timestamps',
    defaultTitle: 'BREAKTHROUGH 2025',
    defaultSub: 'VERIFIED ARCHIVE',
    primary: '#EC4899',
    accent: '#F472B6',
  },
];

export function renderMotionGraphicFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cfg: MotionGraphicConfig,
  progress: number, // 0..1
  transparentBg = false,
) {
  ctx.clearRect(0, 0, w, h);
  if (!transparentBg) {
    ctx.fillStyle = cfg.backgroundColor || '#090B11';
    ctx.fillRect(0, 0, w, h);
  }

  const ease = 1 - Math.pow(1 - Math.min(1, Math.max(0, progress * 1.45)), 3);
  const pulse = 0.5 + 0.5 * Math.sin(progress * Math.PI * 4);

  if (cfg.templateId === 'lower-third') {
    const barX = w * 0.06;
    const barY = h * 0.72;
    const barW = Math.min(w * 0.62, 540) * ease;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(barX, barY, barW, h * 0.16);
    ctx.fillStyle = cfg.primaryColor;
    ctx.fillRect(barX, barY, 8, h * 0.16);
    if (ease > 0.35) {
      ctx.globalAlpha = (ease - 0.35) / 0.65;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.round(h * 0.052)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(cfg.title, barX + 24, barY + h * 0.072);
      ctx.fillStyle = cfg.accentColor;
      ctx.font = `500 ${Math.round(h * 0.032)}px "DM Sans", sans-serif`;
      ctx.fillText(cfg.subtitle, barX + 24, barY + h * 0.125);
    }
    ctx.restore();
    return;
  }

  if (cfg.templateId === 'stat-infographic') {
    const pts = cfg.dataPoints?.length
      ? cfg.dataPoints
      : [
          { label: 'Q1', value: 38 },
          { label: 'Q2', value: 64 },
          { label: 'Q3', value: 82 },
          { label: 'Q4', value: 96 },
        ];
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(h * 0.065)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(cfg.title, w / 2, h * 0.18);
    ctx.fillStyle = cfg.accentColor;
    ctx.font = `500 ${Math.round(h * 0.034)}px "DM Sans", sans-serif`;
    ctx.fillText(cfg.subtitle, w / 2, h * 0.25);

    const chartLeft = w * 0.18;
    const chartW = w * 0.64;
    const baseLine = h * 0.8;
    const colW = chartW / pts.length;
    pts.forEach((p, idx) => {
      const barH = (h * 0.42) * (Math.min(100, Math.max(5, p.value)) / 100) * ease;
      const x = chartLeft + idx * colW + colW * 0.2;
      const bw = colW * 0.6;
      ctx.fillStyle = idx % 2 === 0 ? cfg.primaryColor : cfg.accentColor;
      ctx.fillRect(x, baseLine - barH, bw, barH);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = `600 ${Math.round(h * 0.032)}px "JetBrains Mono", monospace`;
      ctx.fillText(`${Math.round(p.value * ease)}%`, x + bw / 2, baseLine - barH - 12);
      ctx.fillText(p.label, x + bw / 2, baseLine + h * 0.055);
    });
    ctx.restore();
    return;
  }

  if (cfg.templateId === 'logo-pulse') {
    const cx = w / 2;
    const cy = h * 0.42;
    const r = Math.min(w, h) * 0.14 * (0.94 + pulse * 0.1);
    ctx.save();
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.3 + pulse * 0.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.translate(cx, cy);
    ctx.rotate(ease * Math.PI * 0.25);
    ctx.fillStyle = cfg.primaryColor;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(r * 0.85)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((cfg.logoText || cfg.title.slice(0, 2)).toUpperCase(), 0, 2);
    ctx.restore();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(h * 0.065)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(cfg.title, w / 2, h * 0.74);
    ctx.fillStyle = cfg.accentColor;
    ctx.font = `500 ${Math.round(h * 0.036)}px "DM Sans", sans-serif`;
    ctx.fillText(cfg.subtitle, w / 2, h * 0.83);
    return;
  }

  if (cfg.templateId === 'subscribe-outro') {
    ctx.save();
    const pillW = Math.min(w * 0.68, 520) * ease;
    const pillH = h * 0.2;
    const px = (w - pillW) / 2;
    const py = h * 0.36;
    ctx.fillStyle = cfg.primaryColor;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 20);
    ctx.fill();
    if (ease > 0.35) {
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(h * 0.062)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(cfg.title, w / 2, py + pillH * 0.56);
    }
    ctx.fillStyle = cfg.accentColor;
    ctx.textAlign = 'center';
    ctx.font = `500 ${Math.round(h * 0.04)}px "DM Sans", sans-serif`;
    ctx.fillText(cfg.subtitle, w / 2, py + pillH + h * 0.1);
    ctx.restore();
    return;
  }

  // title-reveal, cinematic-intro, kinetic-badge
  ctx.save();
  const scale = 0.92 + 0.08 * ease;
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.globalAlpha = ease;

  if (cfg.templateId === 'kinetic-badge') {
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 5;
    ctx.strokeRect(-w * 0.32, -h * 0.18, w * 0.64, h * 0.36);
  } else {
    const lineW = w * 0.28 * ease;
    ctx.fillStyle = cfg.primaryColor;
    ctx.fillRect(-lineW / 2, -h * 0.11, lineW, 5);
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = `800 ${Math.round(h * 0.085)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(cfg.title, 0, h * 0.02);

  ctx.fillStyle = cfg.accentColor;
  ctx.font = `600 ${Math.round(h * 0.04)}px "DM Sans", sans-serif`;
  ctx.fillText(cfg.subtitle, 0, h * 0.13);
  ctx.restore();
}

export function MotionGraphicsStudio({
  project,
  onAddClipToTimeline,
  onOpenEditor,
}: MotionGraphicsStudioProps) {
  const [templateId, setTemplateId] = useState<MotionGraphicTemplateId>('title-reveal');
  const [title, setTitle] = useState('THE UNTOLD STORY');
  const [subtitle, setSubtitle] = useState('Chapter 01 · Origin');
  const [primaryColor, setPrimaryColor] = useState('#3B82F6');
  const [accentColor, setAccentColor] = useState('#22D3EE');
  const [backgroundColor, setBackgroundColor] = useState('#090B11');
  const [transparentBg, setTransparentBg] = useState(false);
  const [durationSec, setDurationSec] = useState(4);
  const [playing, setPlaying] = useState(true);
  const [recordingOverlay, setRecordingOverlay] = useState(false);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const config: MotionGraphicConfig = {
    templateId,
    title,
    subtitle,
    primaryColor,
    accentColor,
    backgroundColor,
    dataPoints: [
      { label: '2021', value: 32 },
      { label: '2022', value: 58 },
      { label: '2023', value: 79 },
      { label: '2025', value: 96 },
    ],
  };

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const renderLoop = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const cycleMs = Math.max(1500, durationSec * 1000);
          const progress = playing ? ((now - start) % cycleMs) / cycleMs : 0.72;
          renderMotionGraphicFrame(ctx, canvas.width, canvas.height, config, progress, transparentBg);
        }
      }
      if (playing) {
        rafId = requestAnimationFrame(renderLoop);
      }
    };
    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  });

  const handleSelectTemplate = (tpl: (typeof TEMPLATES)[number]) => {
    setTemplateId(tpl.id);
    setTitle(tpl.defaultTitle);
    setSubtitle(tpl.defaultSub);
    setPrimaryColor(tpl.primary);
    setAccentColor(tpl.accent);
  };

  const handleAddToTimeline = () => {
    const startTime = Math.max(0, ...project.clips.map((c) => c.startTime + c.duration));
    const clip = createMotionGraphicClip({
      ...config,
      startTime: project.clips.length === 0 ? 0 : Number((startTime - 0.5).toFixed(2)),
      duration: durationSec,
    });
    onAddClipToTimeline({
      ...project,
      clips: [...project.clips, clip],
      updatedAt: new Date().toISOString(),
    });
    setAddedBanner(`Added "${title}" to T1 Titles & Text track.`);
    setTimeout(() => setAddedBanner(null), 3500);
  };

  const handleDownloadWebmOverlay = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined' || !canvas.captureStream) return;
    setRecordingOverlay(true);
    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${templateId}_overlay.webm`;
        a.click();
        URL.revokeObjectURL(url);
        setRecordingOverlay(false);
      };
      rec.start();
      setTimeout(() => rec.stop(), Math.min(4000, durationSec * 1000));
    } catch {
      setRecordingOverlay(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-24 md:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold rc-text">Motion Graphics Studio</h1>
          <p className="text-sm rc-text-muted mt-1">
            Create animated intros, lower thirds, logo pulses, and data infographics with 1-click timeline insertion.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenEditor}
          className="min-h-[42px] px-4 rounded-xl rc-btn-secondary text-xs font-medium flex items-center gap-2"
        >
          <Layers className="w-4 h-4 text-blue-500" />
          Open Timeline Editor
        </button>
      </div>

      {addedBanner && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-500 font-medium flex items-center justify-between">
          <span>{addedBanner}</span>
          <button type="button" onClick={onOpenEditor} className="underline font-semibold">
            View in Timeline
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Template Picker */}
        <div className="lg:col-span-4 space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider rc-text-muted px-1">
            Motion Templates ({TEMPLATES.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
            {TEMPLATES.map((tpl) => {
              const active = tpl.id === templateId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl)}
                  className={`text-left p-3.5 rounded-xl border transition-colors ${
                    active
                      ? 'bg-blue-600/15 border-blue-500 text-blue-500'
                      : 'rc-surface hover:border-blue-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold rc-text">{tpl.label}</span>
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: tpl.primary }}
                    />
                  </div>
                  <p className="text-xs rc-text-muted mt-1">{tpl.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Canvas + Controls */}
        <div className="lg:col-span-8 space-y-4">
          <div className="rc-surface rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider rc-text-muted">
                Live Preview Canvas
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="min-h-[36px] px-3 rounded-lg rc-btn-secondary text-xs font-medium flex items-center gap-1.5"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {playing ? 'Pause Loop' : 'Play Loop'}
                </button>
                <label className="flex items-center gap-1.5 text-xs rc-text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transparentBg}
                    onChange={(e) => setTransparentBg(e.target.checked)}
                    className="rounded accent-blue-600"
                  />
                  Transparent BG
                </label>
              </div>
            </div>

            <div
              className="rounded-xl overflow-hidden border rc-divider flex items-center justify-center"
              style={{
                backgroundImage: transparentBg
                  ? 'linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)'
                  : undefined,
                backgroundSize: transparentBg ? '20px 20px' : undefined,
                backgroundPosition: transparentBg ? '0 0, 0 10px, 10px -10px, -10px 0px' : undefined,
              }}
            >
              <canvas
                ref={canvasRef}
                width={960}
                height={540}
                className="w-full h-auto aspect-video block"
              />
            </div>
          </div>

          <div className="rc-surface rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium rc-text-muted">Headline Text</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl rc-input text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium rc-text-muted">Subtitle / Tagline</span>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl rc-input text-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted">Primary Color</span>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-full h-10 rounded-lg rc-input p-1 cursor-pointer"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted">Accent Color</span>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="w-full h-10 rounded-lg rc-input p-1 cursor-pointer"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted">Backdrop</span>
                <input
                  type="color"
                  value={backgroundColor}
                  onChange={(e) => setBackgroundColor(e.target.value)}
                  className="w-full h-10 rounded-lg rc-input p-1 cursor-pointer"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted">Duration ({durationSec}s)</span>
                <input
                  type="range"
                  min={2}
                  max={10}
                  step={0.5}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full studio-slider mt-3"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleAddToTimeline}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Graphic to Timeline
              </button>
              <button
                type="button"
                disabled={recordingOverlay}
                onClick={handleDownloadWebmOverlay}
                className="min-h-[46px] px-4 py-2.5 rounded-xl rc-btn-secondary text-xs font-medium flex items-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                {recordingOverlay ? 'Capturing WebM Overlay...' : 'Download WebM Overlay'}
              </button>
              <span className="text-xs rc-text-muted flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                Adds directly onto T1 Titles &amp; renders in MP4/MOV exports
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
