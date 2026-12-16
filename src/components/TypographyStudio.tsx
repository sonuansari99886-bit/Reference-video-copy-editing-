import { useEffect, useState } from 'react';
import { Check, Layers, Plus, Sparkles, Type, Upload } from 'lucide-react';
import type { Project, TextConfig, TypographyAnimation } from '../engine/types';
import { createTypographyClip } from '../engine/projectOps';
import { uploadMediaFile } from '../utils/api';
import {
  applyCustomFontFace,
  loadCustomFonts,
  saveCustomFontRecord,
  type CustomFontRecord,
} from '../utils/storage';

interface TypographyStudioProps {
  project: Project;
  onUpdateProject: (updatedProject: Project) => void;
  onOpenEditor: () => void;
}

const STUDIO_FONTS = [
  { label: 'Plus Jakarta Sans (Modern English)', family: 'Plus Jakarta Sans' },
  { label: 'Noto Sans Devanagari (Hindi / हिन्दी)', family: 'Noto Sans Devanagari' },
  { label: 'Montserrat (Bold Creator Titles)', family: 'Montserrat' },
  { label: 'Bebas Neue (Condensed Impact)', family: 'Bebas Neue' },
  { label: 'Oswald (Documentary Headline)', family: 'Oswald' },
  { label: 'Playfair Display (Editorial Serif)', family: 'Playfair Display' },
  { label: 'JetBrains Mono (Technical / Code)', family: 'JetBrains Mono' },
];

const ANIMATIONS: Array<{ id: TypographyAnimation; label: string }> = [
  { id: 'fade', label: 'Smooth Fade' },
  { id: 'pop', label: 'Punch Pop' },
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'typewriter', label: 'Typewriter' },
  { id: 'word-by-word', label: 'Word-by-Word' },
  { id: 'bounce', label: 'Bounce Spring' },
  { id: 'kinetic-split', label: 'Kinetic Split' },
];

export function TypographyStudio({
  project,
  onUpdateProject,
  onOpenEditor,
}: TypographyStudioProps) {
  const [text, setText] = useState('सिर्फ सही कट से कहानी जिंदा होती है · ReferenceCut');
  const [fontFamily, setFontFamily] = useState('Noto Sans Devanagari');
  const [fontSize, setFontSize] = useState(46);
  const [letterSpacing, setLetterSpacing] = useState(1);
  const [useGradient, setUseGradient] = useState(true);
  const [color, setColor] = useState('#FFFFFF');
  const [gradientFrom, setGradientFrom] = useState('#60A5FA');
  const [gradientTo, setGradientTo] = useState('#34D399');
  const [strokeColor, setStrokeColor] = useState('#090B11');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [shadowBlur, setShadowBlur] = useState(14);
  const [animation, setAnimation] = useState<TypographyAnimation>('word-by-word');
  const [yPos, setYPos] = useState(0.78);
  const [durationSec, setDurationSec] = useState(4);
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>(() => loadCustomFonts());
  const [uploadingFont, setUploadingFont] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [animTick, setAnimTick] = useState(0);

  useEffect(() => {
    for (const f of customFonts) {
      applyCustomFontFace(f.family, f.url).catch(() => undefined);
    }
  }, [customFonts]);

  useEffect(() => {
    const id = window.setInterval(() => setAnimTick((t) => (t + 1) % 60), 90);
    return () => window.clearInterval(id);
  }, []);

  const handleUploadCustomFont = async (file: File | undefined) => {
    if (!file) return;
    setUploadingFont(true);
    try {
      const asset = await uploadMediaFile(file, file.name, 'upload');
      const family =
        asset.fontFamilyName || file.name.replace(/\.(ttf|otf|woff2|woff)$/i, '');
      await applyCustomFontFace(family, asset.url);
      const updatedFonts = saveCustomFontRecord({
        id: asset.id,
        family,
        url: asset.url,
        addedAt: new Date().toISOString(),
      });
      setCustomFonts(updatedFonts);
      setFontFamily(family);
      onUpdateProject({
        ...project,
        assets: [asset, ...project.assets],
        updatedAt: new Date().toISOString(),
      });
      setBanner(`Loaded custom font "${family}". Ready to preview and insert!`);
      setTimeout(() => setBanner(null), 3500);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Font upload failed.');
    } finally {
      setUploadingFont(false);
    }
  };

  const buildConfig = (): TextConfig => ({
    text,
    fontFamily,
    fontSize,
    fontWeight: 700,
    letterSpacing,
    color,
    gradientFrom: useGradient ? gradientFrom : undefined,
    gradientTo: useGradient ? gradientTo : undefined,
    align: 'center',
    strokeColor,
    strokeWidth,
    shadowBlur,
    backgroundColor: 'rgba(11, 13, 19, 0.45)',
    x: 0.5,
    y: yPos,
    animation,
  });

  const handleAddTitleToTimeline = () => {
    const startTime =
      project.clips.length === 0
        ? 0
        : Math.max(0, ...project.clips.filter((c) => c.trackId === 'track-text').map((c) => c.startTime + c.duration));
    const clip = createTypographyClip({
      ...buildConfig(),
      startTime: Number(startTime.toFixed(2)),
      duration: durationSec,
    });
    onUpdateProject({
      ...project,
      clips: [...project.clips, clip],
      updatedAt: new Date().toISOString(),
    });
    setBanner(`Added typography clip to T1 Titles & Text at ${startTime.toFixed(1)}s.`);
    setTimeout(() => setBanner(null), 3500);
  };

  const words = text.split(/\s+/).filter(Boolean);
  const progress = (animTick % 40) / 40;
  const visibleText =
    animation === 'typewriter'
      ? text.slice(0, Math.max(1, Math.ceil(text.length * Math.min(1, progress * 1.4))))
      : animation === 'word-by-word'
        ? words.slice(0, Math.max(1, Math.ceil(words.length * Math.min(1, progress * 1.4)))).join(' ')
        : text;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-24 md:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold rc-text">Typography &amp; Text Studio</h1>
          <p className="text-sm rc-text-muted mt-1">
            Hindi &amp; English fonts, custom TTF/OTF uploads, gradients, outlines, and kinetic word animations.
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

      {banner && (
        <div className="rounded-xl bg-blue-600/15 border border-blue-500/30 px-4 py-3 text-xs text-blue-400 font-medium flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Typography Stage */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rc-surface rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider rc-text-muted">
                Live Hindi + English Typography Stage
              </span>
              <span className="text-xs font-mono rc-text-muted">{fontFamily}</span>
            </div>

            <div className="relative aspect-video rounded-xl overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#111827] to-[#1E1B4B] border border-slate-800 flex items-center justify-center px-8">
              <div
                style={{
                  fontFamily: `"${fontFamily}", "Noto Sans Devanagari", sans-serif`,
                  fontSize: `${Math.max(18, Math.round(fontSize * 0.78))}px`,
                  fontWeight: 700,
                  letterSpacing: `${letterSpacing}px`,
                  textShadow: `0 4px ${shadowBlur}px rgba(0,0,0,0.85)`,
                  WebkitTextStroke: strokeWidth > 0 ? `${Math.min(2, strokeWidth * 0.35)}px ${strokeColor}` : undefined,
                  transform:
                    animation === 'slide-up'
                      ? `translateY(${(1 - Math.min(1, progress * 1.6)) * 18}px)`
                      : animation === 'bounce'
                        ? `scale(${0.92 + Math.abs(Math.sin(progress * Math.PI * 2)) * 0.14})`
                        : animation === 'kinetic-split'
                          ? `scaleX(${0.94 + Math.min(1, progress * 1.4) * 0.08})`
                          : undefined,
                }}
                className="text-center leading-tight select-none transition-transform duration-100"
              >
                {useGradient ? (
                  <span
                    style={{
                      backgroundImage: `linear-gradient(90deg, ${gradientFrom}, ${gradientTo})`,
                      WebkitBackgroundClip: 'text',
                      color: 'transparent',
                    }}
                  >
                    {visibleText}
                  </span>
                ) : (
                  <span style={{ color }}>{visibleText}</span>
                )}
              </div>
            </div>

            {/* Quick Hindi / English presets */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setText('ये कहानी आपके सोचने का तरीका बदल देगी');
                  setFontFamily('Noto Sans Devanagari');
                }}
                className="px-3 py-1.5 rounded-lg rc-btn-secondary text-xs"
              >
                Hindi Hook Sample
              </button>
              <button
                type="button"
                onClick={() => {
                  setText('3 SECRETS NOBODY TOLD YOU');
                  setFontFamily('Bebas Neue');
                }}
                className="px-3 py-1.5 rounded-lg rc-btn-secondary text-xs"
              >
                English Viral Title
              </button>
              <button
                type="button"
                onClick={() => {
                  setText('अध्याय 01 · ऐतिहासिक सफ़र');
                  setFontFamily('Noto Sans Devanagari');
                }}
                className="px-3 py-1.5 rounded-lg rc-btn-secondary text-xs"
              >
                Hindi Documentary Chapter
              </button>
            </div>
          </div>
        </div>

        {/* Typography Controls */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rc-surface rounded-2xl p-5 space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium rc-text-muted">Title / Subtitle Text (Hindi or English)</span>
              <textarea
                rows={2}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="w-full p-3 rounded-xl rc-input text-sm"
              />
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium rc-text-muted">Font Family</span>
                <label className="text-xs text-blue-500 font-medium cursor-pointer flex items-center gap-1">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingFont ? 'Uploading...' : 'Upload .TTF / .OTF'}
                  <input
                    type="file"
                    accept=".ttf,.otf,.woff2,.woff"
                    className="sr-only"
                    onChange={(e) => handleUploadCustomFont(e.target.files?.[0])}
                  />
                </label>
              </div>
              <select
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl rc-input text-sm"
              >
                {STUDIO_FONTS.map((f) => (
                  <option key={f.family} value={f.family}>
                    {f.label}
                  </option>
                ))}
                {customFonts.map((f) => (
                  <option key={f.id} value={f.family}>
                    {f.family} (Custom Upload)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted">Size ({fontSize}px)</span>
                <input
                  type="range"
                  min={22}
                  max={84}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted">Spacing ({letterSpacing}px)</span>
                <input
                  type="range"
                  min={-2}
                  max={14}
                  value={letterSpacing}
                  onChange={(e) => setLetterSpacing(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted">Outline ({strokeWidth}px)</span>
                <input
                  type="range"
                  min={0}
                  max={12}
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted">Vertical Pos ({Math.round(yPos * 100)}%)</span>
                <input
                  type="range"
                  min={0.15}
                  max={0.88}
                  step={0.02}
                  value={yPos}
                  onChange={(e) => setYPos(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium rc-text-muted">Color Fill Mode</span>
                <label className="flex items-center gap-1.5 text-xs rc-text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useGradient}
                    onChange={(e) => setUseGradient(e.target.checked)}
                    className="accent-blue-600"
                  />
                  Gradient Fill
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {useGradient ? (
                  <>
                    <label className="block space-y-1">
                      <span className="text-[11px] rc-text-muted">From</span>
                      <input
                        type="color"
                        value={gradientFrom}
                        onChange={(e) => setGradientFrom(e.target.value)}
                        className="w-full h-9 rounded-lg rc-input p-0.5"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] rc-text-muted">To</span>
                      <input
                        type="color"
                        value={gradientTo}
                        onChange={(e) => setGradientTo(e.target.value)}
                        className="w-full h-9 rounded-lg rc-input p-0.5"
                      />
                    </label>
                  </>
                ) : (
                  <label className="block space-y-1 col-span-2">
                    <span className="text-[11px] rc-text-muted">Solid Color</span>
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-full h-9 rounded-lg rc-input p-0.5"
                    />
                  </label>
                )}
                <label className="block space-y-1">
                  <span className="text-[11px] rc-text-muted">Stroke</span>
                  <input
                    type="color"
                    value={strokeColor}
                    onChange={(e) => setStrokeColor(e.target.value)}
                    className="w-full h-9 rounded-lg rc-input p-0.5"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted">Text Animation</span>
                <select
                  value={animation}
                  onChange={(e) => setAnimation(e.target.value as TypographyAnimation)}
                  className="w-full min-h-[40px] px-3 rounded-xl rc-input text-xs"
                >
                  {ANIMATIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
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

            <button
              type="button"
              onClick={handleAddTitleToTimeline}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Styled Typography to Timeline
            </button>

            <p className="text-[11px] rc-text-muted flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              Supports Devanagari Unicode text shaping &amp; FFmpeg drawtext export rendering.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
