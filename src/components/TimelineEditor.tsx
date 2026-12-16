import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Crop,
  Download,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal,
  FlipVertical,
  Gauge,
  HelpCircle,
  KeyRound,
  Layers,
  Palette,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Scissors,
  SkipBack,
  SkipForward,
  Sliders,
  Snowflake,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import type {
  AspectRatio,
  EasingType,
  EffectPreset,
  KeyframeProperty,
  MediaAsset,
  Project,
  SpeedRampPreset,
  TimelineClip,
  TransitionType,
} from '../engine/types';
import { COLOR_LUTS, DEFAULT_COLOR_GRADE, DEFAULT_MASK } from '../engine/presets';
import {
  exportToSrt,
  formatTimecode,
  getProjectDuration,
  snapTimeToBeats,
  splitClipAtTime,
} from '../engine/timelineMath';
import { reorderClipTrack, trimSilencesFromProject } from '../engine/projectOps';
import { chunkedUploadManager } from '../utils/chunkedUpload';
import { VideoPreviewCanvas } from './VideoPreviewCanvas';

export type EditorInspectorTab = 'transform' | 'motion' | 'effects' | 'color' | 'text' | 'audio';

interface TimelineEditorProps {
  project: Project;
  samples: MediaAsset[];
  initialInspectorTab?: EditorInspectorTab;
  navigationKey?: number;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onOpenExport: () => void;
  onOpenAiStudio: () => void;
}

const INSPECTOR_HINTS_HI: Record<EditorInspectorTab, string> = {
  transform: 'Keys टिप: "+ Key" दबाकर किसी भी समय Scale, Position, Rotation या Opacity एनिमेट करें।',
  motion: 'Speed टिप: स्लो/फास्ट मोशन स्लाइडर चलाएं या Smooth Zoom In और Velocity Speed Ramp चुनें।',
  effects: 'FX टिप: दो क्लिप के बीच Transition In/Out जोड़ें या Circle/Rectangle Shape Mask लगाएं।',
  color: 'Color टिप: एक क्लिक में Film LUT चुनें या Contrast, Saturation और Temperature सेट करें।',
  text: 'Text टिप: "+ Add Title" से एनिमेटेड टेक्स्ट जोड़ें और नीचे Subtitles या .SRT एडिट करें।',
  audio: 'Audio टिप: वॉल्यूम, Fade In/Out और "Snap Clip Start to Nearest Beat" से बीट सिंक करें।',
};

const TRANSITIONS: TransitionType[] = [
  'none',
  'fade',
  'dissolve',
  'slide-left',
  'slide-right',
  'zoom-in',
  'zoom-out',
  'blur',
  'spin',
  'wipe',
];

const SPEED_RAMPS: Array<{ id: SpeedRampPreset; label: string }> = [
  { id: 'uniform', label: 'Uniform Speed' },
  { id: 'hero-slowmo', label: 'Hero Slow-Mo Dip' },
  { id: 'flash-ramp', label: 'Flash Speed Ramp' },
  { id: 'smooth-decel', label: 'Smooth Deceleration' },
  { id: 'ramp-up', label: 'Ramp Up' },
];

export function TimelineEditor({
  project,
  samples,
  initialInspectorTab = 'transform',
  navigationKey = 0,
  onUpdateProject,
  onOpenExport,
  onOpenAiStudio,
}: TimelineEditorProps) {
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.clips[0]?.id || null,
  );
  const [inspectorTab, setInspectorTab] = useState<EditorInspectorTab>(initialInspectorTab);
  const [showBeginnerTips, setShowBeginnerTips] = useState(false);

  useEffect(() => {
    setInspectorTab(initialInspectorTab);
  }, [initialInspectorTab, navigationKey]);
  const [pxPerSec, setPxPerSec] = useState(56);
  const [snapToBeats, setSnapToBeats] = useState(true);
  const [keyframeEasing, setKeyframeEasing] = useState<EasingType>('ease-out');
  const [history, setHistory] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);
  const [showAddMediaMenu, setShowAddMediaMenu] = useState(false);
  const [uploadingClip, setUploadingClip] = useState(false);
  const [editorNotice, setEditorNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragStateRef = useRef<{
    mode: 'move' | 'trim';
    clipId: string;
    startX: number;
    origStart: number;
    origDuration: number;
  } | null>(null);

  const duration = Math.max(8, getProjectDuration(project.clips, project.captions));
  const selectedClip = project.clips.find((c) => c.id === selectedClipId) || null;
  const beats = project.referenceBlueprint?.beatPositions || [];

  const commitChange = (updater: (prev: Project) => Project) => {
    setHistory((h) => [...h.slice(-19), project]);
    setFuture([]);
    onUpdateProject(updater);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [project, ...f]);
    onUpdateProject(() => prev);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h, project]);
    onUpdateProject(() => next);
  };

  const updateSelectedClip = (patch: Partial<TimelineClip>) => {
    if (!selectedClip) return;
    onUpdateProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.id === selectedClip.id ? { ...c, ...patch } : c)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSplitAtPlayhead = () => {
    const target =
      selectedClip &&
      currentTime > selectedClip.startTime + 0.2 &&
      currentTime < selectedClip.startTime + selectedClip.duration - 0.2
        ? selectedClip
        : project.clips.find(
            (c) => currentTime > c.startTime + 0.2 && currentTime < c.startTime + c.duration - 0.2,
          );
    if (!target) return;

    const split = splitClipAtTime(target, currentTime, `clip-${Date.now()}`);
    if (!split) return;
    const [left, right] = split;

    commitChange((prev) => ({
      ...prev,
      clips: prev.clips.flatMap((c) => (c.id === target.id ? [left, right] : [c])),
      updatedAt: new Date().toISOString(),
    }));
    setSelectedClipId(right.id);
  };

  const handleDuplicateSelected = () => {
    if (!selectedClip) return;
    const copy: TimelineClip = {
      ...selectedClip,
      id: `clip-dup-${Date.now()}`,
      startTime: Number((selectedClip.startTime + selectedClip.duration).toFixed(3)),
      keyframes: selectedClip.keyframes.map((k) => ({ ...k, id: `${k.id}-d` })),
    };
    commitChange((prev) => ({
      ...prev,
      clips: [...prev.clips, copy],
      updatedAt: new Date().toISOString(),
    }));
    setSelectedClipId(copy.id);
  };

  const handleDeleteSelected = () => {
    if (!selectedClip) return;
    commitChange((prev) => ({
      ...prev,
      clips: prev.clips.filter((c) => c.id !== selectedClip.id),
      updatedAt: new Date().toISOString(),
    }));
    setSelectedClipId(null);
  };

  const handleAddTextClip = () => {
    const newClip: TimelineClip = {
      id: `clip-txt-${Date.now()}`,
      assetId: 'text-title',
      trackId: 'track-text',
      name: 'Title Overlay',
      startTime: Number(currentTime.toFixed(2)),
      duration: 2.5,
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
        text: 'YOUR TITLE HERE',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 44,
        color: '#F8FAFC',
        align: 'center',
        strokeColor: '#0B0C10',
        strokeWidth: 4,
        shadowBlur: 10,
        backgroundColor: 'rgba(11, 12, 16, 0.5)',
        x: 0.5,
        y: 0.5,
        animation: 'slide-up',
      },
    };
    commitChange((prev) => ({
      ...prev,
      clips: [...prev.clips, newClip],
      updatedAt: new Date().toISOString(),
    }));
    setSelectedClipId(newClip.id);
    setInspectorTab('text');
  };

  const appendAssetToTimeline = (asset: MediaAsset, trackId?: string) => {
    const targetTrack =
      trackId ||
      (asset.kind === 'audio'
        ? asset.source === 'recording' || asset.source === 'tts'
          ? 'track-voice'
          : 'track-music'
        : 'track-main');

    const trackClips = project.clips.filter((c) => c.trackId === targetTrack);
    const endOfTrack = trackClips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);

    const newClip: TimelineClip = {
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      assetId: asset.id,
      trackId: targetTrack,
      name: asset.name,
      startTime: Number(endOfTrack.toFixed(2)),
      duration: Number(Math.min(8, Math.max(2, asset.duration || 4)).toFixed(2)),
      sourceStart: 0,
      speed: 1,
      speedRamp: 'uniform',
      volume: asset.kind === 'audio' ? 0.85 : 0.75,
      fadeIn: 0.2,
      fadeOut: 0.2,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      keyframes: [],
      transitionIn: targetTrack === 'track-main' ? 'dissolve' : 'none',
      transitionInDuration: 0.35,
      transitionOut: 'none',
      transitionOutDuration: 0,
      colorGrade: project.referenceBlueprint?.colorProfile.grade
        ? { ...project.referenceBlueprint.colorProfile.grade }
        : { ...DEFAULT_COLOR_GRADE },
      mask: { ...DEFAULT_MASK },
    };

    commitChange((prev) => ({
      ...prev,
      assets: prev.assets.some((a) => a.id === asset.id) ? prev.assets : [...prev.assets, asset],
      clips: [...prev.clips, newClip],
      thumbnailUrl: prev.thumbnailUrl || asset.thumbnailUrl,
      updatedAt: new Date().toISOString(),
    }));
    setSelectedClipId(newClip.id);
    setShowAddMediaMenu(false);
  };

  const handleUploadClip = async (file: File) => {
    setUploadingClip(true);
    try {
      const asset = await chunkedUploadManager.enqueueAndUpload(file, 'upload');
      appendAssetToTimeline(asset);
    } finally {
      setUploadingClip(false);
    }
  };

  const handleTrimSilences = () => {
    const res = trimSilencesFromProject(project, 0.25);
    if (res.removedSec <= 0) {
      setEditorNotice('Timeline is already tightly packed with no silence gaps > 0.25s.');
    } else {
      commitChange(() => res.project);
      setEditorNotice(`Trimmed ${res.removedSec.toFixed(2)}s of dead-air silence gaps across tracks.`);
    }
    setTimeout(() => setEditorNotice(null), 3500);
  };

  const addKeyframeAtPlayhead = (property: KeyframeProperty, value: number) => {
    if (!selectedClip) return;
    const localTime = Number(
      Math.max(0, Math.min(selectedClip.duration, currentTime - selectedClip.startTime)).toFixed(2),
    );
    const filtered = selectedClip.keyframes.filter(
      (k) => !(k.property === property && Math.abs(k.time - localTime) < 0.08),
    );
    updateSelectedClip({
      keyframes: [
        ...filtered,
        {
          id: `kf-${Date.now()}-${property}`,
          time: localTime,
          property,
          value,
          easing: keyframeEasing,
        },
      ],
    });
  };

  // Drag-move & drag-trim timeline listeners
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      const dt = dx / pxPerSec;

      onUpdateProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          if (c.id !== drag.clipId) return c;
          if (drag.mode === 'move') {
            let nextStart = Math.max(0, drag.origStart + dt);
            if (snapToBeats && beats.length > 0) {
              nextStart = snapTimeToBeats(nextStart, beats, 0.16);
            }
            return { ...c, startTime: Number(nextStart.toFixed(2)) };
          } else {
            const nextDur = Math.max(0.3, drag.origDuration + dt);
            return { ...c, duration: Number(nextDur.toFixed(2)) };
          }
        }),
      }));
    };

    const onUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [pxPerSec, snapToBeats, beats]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 's' || e.key === 'S') {
        handleSplitAtPlayhead();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedClipId) handleDeleteSelected();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleDownloadSrt = () => {
    const srt = exportToSrt(project.captions);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/[^a-z0-9-_]+/gi, '_')}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const timelineWidthPx = Math.max(760, Math.ceil((duration + 4) * pxPerSec));

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] min-h-[640px] bg-[#0B0C10] pb-16 md:pb-0">
      {/* Studio Sub-Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#12141B] border-b border-[#262A38]">
        <div className="flex items-center gap-3 min-w-0">
          <input
            type="text"
            value={project.name}
            onChange={(e) =>
              onUpdateProject((prev) => ({
                ...prev,
                name: e.target.value,
                updatedAt: new Date().toISOString(),
              }))
            }
            aria-label="Project title"
            className="bg-transparent border border-transparent hover:border-[#2B3042] focus:border-blue-500 rounded-lg px-2 py-1 text-sm font-semibold text-white truncate max-w-[200px] sm:max-w-[280px] focus:outline-none"
          />
          <select
            value={project.aspectRatio}
            onChange={(e) =>
              commitChange((prev) => ({
                ...prev,
                aspectRatio: e.target.value as AspectRatio,
              }))
            }
            aria-label="Canvas aspect ratio"
            className="min-h-[36px] px-2.5 rounded-lg bg-[#191C26] border border-[#2B3042] text-xs font-mono text-slate-200"
          >
            <option value="16:9">16:9</option>
            <option value="9:16">9:16</option>
            <option value="1:1">1:1</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            aria-label="Undo"
            title="पिछला बदलाव वापस लें (Undo)"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#191C26] hover:bg-[#232838] disabled:opacity-40 text-slate-300"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            aria-label="Redo"
            title="दोबारा लागू करें (Redo)"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#191C26] hover:bg-[#232838] disabled:opacity-40 text-slate-300"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenAiStudio}
            title="AI Studio में जाकर रेफरेंस स्टाइल या स्क्रिप्ट बदलें"
            className="min-h-[38px] px-3 rounded-lg bg-[#191C26] hover:bg-[#232838] border border-[#2B3042] text-xs font-medium text-slate-200 hidden sm:flex items-center gap-1.5"
          >
            <Wand2 className="w-3.5 h-3.5 text-blue-400" />
            AI Blueprint
          </button>
          <button
            type="button"
            onClick={onOpenExport}
            title="बिना वॉटरमार्क के 480p, 720p या 1080p MP4 वीडियो सेव करें"
            className="min-h-[38px] px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export MP4
          </button>
        </div>
      </div>

      {/* Upper Stage: Program Monitor + Inspector */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Program Monitor */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-[260px] p-3 gap-2.5 overflow-hidden">
          <div className="flex-1 min-h-0">
            <VideoPreviewCanvas
              project={project}
              currentTime={currentTime}
              isPlaying={isPlaying}
              duration={duration}
              onTimeUpdate={setCurrentTime}
              onPlaybackEnd={() => setIsPlaying(false)}
            />
          </div>

          {/* Transport Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#12141B] border border-[#262A38]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTime(0);
                }}
                aria-label="Jump to start"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-[#191C26]"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const frameSec = 1 / (project.fps || 30);
                  setCurrentTime((t) => Math.max(0, Number((t - frameSec).toFixed(3))));
                }}
                aria-label="Step back one frame"
                title="Previous frame (-1f)"
                className="min-h-[38px] px-2 flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-[#191C26] text-[11px] font-mono"
              >
                -1f
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? 'Pause playback' : 'Play timeline'}
                title="वीडियो चलाएं या रोकें (Space)"
                className="min-h-[38px] px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const frameSec = 1 / (project.fps || 30);
                  setCurrentTime((t) => Math.min(duration, Number((t + frameSec).toFixed(3))));
                }}
                aria-label="Step forward one frame"
                title="Next frame (+1f)"
                className="min-h-[38px] px-2 flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-[#191C26] text-[11px] font-mono"
              >
                +1f
              </button>
              <button
                type="button"
                onClick={() => setCurrentTime((t) => Math.min(duration, Number((t + 0.5).toFixed(2))))}
                aria-label="Step forward"
                title="0.5 सेकंड आगे बढ़ाएं"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-[#191C26]"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <span className="ml-2 text-xs font-mono text-slate-200 tabular-nums">
                {formatTimecode(currentTime)} <span className="text-slate-500">/ {formatTimecode(duration)}</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSplitAtPlayhead}
                title="प्लेहेड की जगह पर क्लिप को दो हिस्सों में काटें (S)"
                className="min-h-[36px] px-2.5 rounded-lg bg-[#191C26] hover:bg-[#232838] text-xs text-slate-200 flex items-center gap-1"
              >
                <Scissors className="w-3.5 h-3.5" />
                Split
              </button>
              <button
                type="button"
                onClick={handleDuplicateSelected}
                disabled={!selectedClip}
                title="चुनी हुई क्लिप की एक और कॉपी बनाएं"
                className="min-h-[36px] px-2.5 rounded-lg bg-[#191C26] hover:bg-[#232838] disabled:opacity-40 text-xs text-slate-200 flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                Duplicate
              </button>
              <button
                type="button"
                onClick={handleDeleteSelected}
                disabled={!selectedClip}
                aria-label="Delete selected clip"
                title="चुनी हुई क्लिप को टाइमलाइन से हटाएं (Delete)"
                className="min-h-[36px] px-2.5 rounded-lg bg-[#191C26] hover:text-red-400 disabled:opacity-40 text-xs text-slate-200 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Inspector Panel */}
        <aside className="lg:col-span-5 xl:col-span-4 bg-[#12141B] border-t lg:border-t-0 lg:border-l border-[#262A38] flex flex-col min-h-0 overflow-hidden">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-6 border-b border-[#262A38] bg-[#0F1117]">
            {(
              [
                { id: 'transform', label: 'Keys', icon: KeyRound, tip: 'कीफ्रेम्स, ज़ूम और पोज़िशन एनीमेशन' },
                { id: 'motion', label: 'Speed', icon: Gauge, tip: 'स्लो-मोशन, फास्ट मोशन और स्पीड रैंप' },
                { id: 'effects', label: 'FX', icon: Sliders, tip: 'ट्रांज़िशन और सर्कल/रेक्टैंगल मास्किंग' },
                { id: 'color', label: 'Color', icon: Palette, tip: 'फिल्टर LUTs और कलर ग्रेडिंग' },
                { id: 'text', label: 'Text', icon: Type, tip: 'एनिमेटेड टाइटल और सबटाइटल्स जोड़ें' },
                { id: 'audio', label: 'Audio', icon: Volume2, tip: 'वॉल्यूम, फेड और म्यूज़िक बीट सिंक' },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  title={tab.tip}
                  onClick={() => setInspectorTab(tab.id)}
                  className={`min-h-[44px] py-2 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors border-b-2 ${
                    inspectorTab === tab.id
                      ? 'border-blue-500 text-blue-400 bg-[#12141B]'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-4 pb-8 space-y-4">
            {!selectedClip && inspectorTab !== 'text' ? (
              <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-6 text-center space-y-2">
                <Layers className="w-6 h-6 text-slate-500 mx-auto" />
                <p className="text-xs font-medium text-slate-200">Select a clip on the timeline</p>
                <p className="text-[11px] text-slate-400">
                  Click any video, B-roll, text, or audio block below to edit keyframes, speed ramps, masks, or color grading.
                </p>
              </div>
            ) : (
              <>
                {selectedClip && (
                  <div className="flex items-center justify-between pb-2 border-b border-[#1F2330]">
                    <span className="text-xs font-semibold text-white truncate">{selectedClip.name}</span>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {formatTimecode(selectedClip.startTime)} · {selectedClip.duration.toFixed(2)}s
                    </span>
                  </div>
                )}

                {/* TRANSFORM & KEYFRAMES */}
                {inspectorTab === 'transform' && selectedClip && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-300">Keyframe Easing</span>
                      <select
                        value={keyframeEasing}
                        onChange={(e) => setKeyframeEasing(e.target.value as EasingType)}
                        className="px-2.5 py-1 rounded-lg bg-[#0F1117] border border-[#262A38] text-xs text-white"
                      >
                        <option value="linear">Linear</option>
                        <option value="ease-in">Ease In</option>
                        <option value="ease-out">Ease Out</option>
                        <option value="ease-in-out">Ease In-Out</option>
                      </select>
                    </div>

                    {(
                      [
                        { prop: 'scale', label: 'Scale', min: 0.3, max: 2.5, step: 0.02, val: selectedClip.scale },
                        { prop: 'x', label: 'Position X', min: -0.5, max: 0.5, step: 0.01, val: selectedClip.x },
                        { prop: 'y', label: 'Position Y', min: -0.5, max: 0.5, step: 0.01, val: selectedClip.y },
                        { prop: 'rotation', label: 'Rotation', min: -180, max: 180, step: 1, val: selectedClip.rotation },
                        { prop: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.02, val: selectedClip.opacity },
                      ] as const
                    ).map((ctrl) => (
                      <div key={ctrl.prop} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-400">{ctrl.label}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-slate-200 tabular-nums">{ctrl.val.toFixed(2)}</span>
                            <button
                              type="button"
                              onClick={() => addKeyframeAtPlayhead(ctrl.prop, ctrl.val)}
                              title={`Add ${ctrl.label} keyframe at playhead`}
                              className="px-2 py-0.5 rounded bg-[#191C26] hover:bg-blue-600 text-[10px] text-blue-300 hover:text-white"
                            >
                              + Key
                            </button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          step={ctrl.step}
                          value={ctrl.val}
                          onChange={(e) => updateSelectedClip({ [ctrl.prop]: Number(e.target.value) })}
                          className="w-full studio-slider"
                        />
                      </div>
                    ))}

                    {selectedClip.keyframes.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-[#1F2330]">
                        <div className="text-xs font-semibold text-slate-400">
                          Keyframes ({selectedClip.keyframes.length})
                        </div>
                        <div className="space-y-1 max-h-28 overflow-y-auto">
                          {selectedClip.keyframes.map((kf) => (
                            <div
                              key={kf.id}
                              className="flex items-center justify-between text-[11px] bg-[#0F1117] px-2.5 py-1.5 rounded-lg"
                            >
                              <span className="text-slate-200">
                                {kf.property} = <span className="font-mono">{kf.value.toFixed(2)}</span> @{' '}
                                <span className="font-mono text-blue-400">{kf.time.toFixed(2)}s</span> ({kf.easing})
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateSelectedClip({
                                    keyframes: selectedClip.keyframes.filter((k) => k.id !== kf.id),
                                  })
                                }
                                className="text-slate-500 hover:text-red-400"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Flip, Crop & Reorder Track */}
                    <div className="pt-3 border-t border-[#1F2330] space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => updateSelectedClip({ flipX: !selectedClip.flipX })}
                          className={`min-h-[36px] px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 ${
                            selectedClip.flipX
                              ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                              : 'bg-[#0F1117] border-[#262A38] text-slate-300'
                          }`}
                        >
                          <FlipHorizontal className="w-3.5 h-3.5" /> Flip H
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSelectedClip({ flipY: !selectedClip.flipY })}
                          className={`min-h-[36px] px-2.5 rounded-lg border text-xs flex items-center justify-center gap-1.5 ${
                            selectedClip.flipY
                              ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                              : 'bg-[#0F1117] border-[#262A38] text-slate-300'
                          }`}
                        >
                          <FlipVertical className="w-3.5 h-3.5" /> Flip V
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                          <Crop className="w-3.5 h-3.5" /> Crop Frame Width / Height
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block space-y-1">
                            <span className="text-[11px] text-slate-400">
                              Width ({Math.round((selectedClip.crop?.width ?? 1) * 100)}%)
                            </span>
                            <input
                              type="range"
                              min={0.3}
                              max={1}
                              step={0.05}
                              value={selectedClip.crop?.width ?? 1}
                              onChange={(e) => {
                                const w = Number(e.target.value);
                                const prev = selectedClip.crop || { x: 0, y: 0, width: 1, height: 1 };
                                updateSelectedClip({ crop: { ...prev, width: w, x: Number(((1 - w) / 2).toFixed(2)) } });
                              }}
                              className="w-full studio-slider"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-[11px] text-slate-400">
                              Height ({Math.round((selectedClip.crop?.height ?? 1) * 100)}%)
                            </span>
                            <input
                              type="range"
                              min={0.3}
                              max={1}
                              step={0.05}
                              value={selectedClip.crop?.height ?? 1}
                              onChange={(e) => {
                                const h = Number(e.target.value);
                                const prev = selectedClip.crop || { x: 0, y: 0, width: 1, height: 1 };
                                updateSelectedClip({ crop: { ...prev, height: h, y: Number(((1 - h) / 2).toFixed(2)) } });
                              }}
                              className="w-full studio-slider"
                            />
                          </label>
                        </div>
                      </div>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Move Clip to Track</span>
                        <select
                          value={selectedClip.trackId}
                          onChange={(e) =>
                            commitChange((prev) => reorderClipTrack(prev, selectedClip.id, e.target.value))
                          }
                          className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#0F1117] border border-[#262A38] text-xs text-white"
                        >
                          {project.tracks.map((tr) => (
                            <option key={tr.id} value={tr.id}>
                              {tr.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                )}

                {/* MOTION & SPEED RAMPING */}
                {inspectorTab === 'motion' && selectedClip && (
                  <div className="space-y-4">
                    <label className="block space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Base Playback Speed</span>
                        <span className="font-mono text-white tabular-nums">{selectedClip.speed.toFixed(2)}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={4}
                        step={0.05}
                        value={selectedClip.speed}
                        onChange={(e) => updateSelectedClip({ speed: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>

                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-slate-400">Velocity / Speed Ramp Curve</span>
                      <div className="grid grid-cols-1 gap-1.5">
                        {SPEED_RAMPS.map((sr) => (
                          <button
                            key={sr.id}
                            type="button"
                            onClick={() => updateSelectedClip({ speedRamp: sr.id })}
                            className={`px-3 py-2 rounded-xl border text-left text-xs font-medium ${
                              selectedClip.speedRamp === sr.id
                                ? 'bg-blue-600/20 border-blue-500 text-white'
                                : 'bg-[#0F1117] border-[#262A38] text-slate-300'
                            }`}
                          >
                            {sr.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[#1F2330]">
                      <span className="text-xs font-semibold text-slate-400">Quick Motion Presets</span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedClip({
                              keyframes: [
                                { id: `z1-${Date.now()}`, time: 0, property: 'scale', value: 1.0, easing: 'linear' },
                                { id: `z2-${Date.now()}`, time: selectedClip.duration, property: 'scale', value: 1.2, easing: 'ease-out' },
                              ],
                            })
                          }
                          className="min-h-[38px] px-3 rounded-xl bg-[#191C26] hover:bg-[#232838] text-xs text-slate-200"
                        >
                          Smooth Zoom In
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedClip({
                              keyframes: [
                                { id: `z1-${Date.now()}`, time: 0, property: 'scale', value: 1.2, easing: 'linear' },
                                { id: `z2-${Date.now()}`, time: selectedClip.duration, property: 'scale', value: 1.0, easing: 'ease-out' },
                              ],
                            })
                          }
                          className="min-h-[38px] px-3 rounded-xl bg-[#191C26] hover:bg-[#232838] text-xs text-slate-200"
                        >
                          Smooth Zoom Out
                        </button>
                      </div>
                    </div>

                    {/* Reverse & Freeze Frame */}
                    <div className="pt-2 border-t border-[#1F2330] grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateSelectedClip({ reversed: !selectedClip.reversed })}
                        className={`min-h-[38px] px-3 rounded-xl border text-xs flex items-center justify-center gap-1.5 ${
                          selectedClip.reversed
                            ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                            : 'bg-[#0F1117] border-[#262A38] text-slate-300'
                        }`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reverse Clip
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof selectedClip.freezeAt === 'number') {
                            updateSelectedClip({ freezeAt: undefined });
                          } else {
                            const localT = Math.max(0, Math.min(selectedClip.duration, currentTime - selectedClip.startTime));
                            updateSelectedClip({ freezeAt: Number(localT.toFixed(2)) });
                          }
                        }}
                        className={`min-h-[38px] px-3 rounded-xl border text-xs flex items-center justify-center gap-1.5 ${
                          typeof selectedClip.freezeAt === 'number'
                            ? 'bg-cyan-600/20 border-cyan-500 text-cyan-300'
                            : 'bg-[#0F1117] border-[#262A38] text-slate-300'
                        }`}
                      >
                        <Snowflake className="w-3.5 h-3.5" />
                        {typeof selectedClip.freezeAt === 'number' ? `Frozen @ ${selectedClip.freezeAt}s` : 'Freeze Frame'}
                      </button>
                    </div>
                  </div>
                )}

                {/* MASKING & TRANSITIONS */}
                {inspectorTab === 'effects' && selectedClip && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Transition In</span>
                        <select
                          value={selectedClip.transitionIn}
                          onChange={(e) =>
                            updateSelectedClip({ transitionIn: e.target.value as TransitionType })
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#0F1117] border border-[#262A38] text-xs text-white"
                        >
                          {TRANSITIONS.map((tr) => (
                            <option key={tr} value={tr}>
                              {tr}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs text-slate-400">Transition Out</span>
                        <select
                          value={selectedClip.transitionOut}
                          onChange={(e) =>
                            updateSelectedClip({ transitionOut: e.target.value as TransitionType })
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#0F1117] border border-[#262A38] text-xs text-white"
                        >
                          {TRANSITIONS.map((tr) => (
                            <option key={tr} value={tr}>
                              {tr}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="pt-2 border-t border-[#1F2330] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300">Shape Mask</span>
                        <select
                          value={selectedClip.mask.type}
                          onChange={(e) =>
                            updateSelectedClip({
                              mask: { ...selectedClip.mask, type: e.target.value as 'none' | 'rectangle' | 'circle' },
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#0F1117] border border-[#262A38] text-xs text-white"
                        >
                          <option value="none">None</option>
                          <option value="rectangle">Rectangle</option>
                          <option value="circle">Circle / Ellipse</option>
                        </select>
                      </div>

                      {selectedClip.mask.type !== 'none' && (
                        <div className="space-y-2.5">
                          {(
                            [
                              { field: 'width', label: 'Mask Width', min: 0.15, max: 1, step: 0.02 },
                              { field: 'height', label: 'Mask Height', min: 0.15, max: 1, step: 0.02 },
                              { field: 'x', label: 'Mask Offset X', min: -0.4, max: 0.4, step: 0.02 },
                              { field: 'y', label: 'Mask Offset Y', min: -0.4, max: 0.4, step: 0.02 },
                            ] as const
                          ).map((m) => (
                            <label key={m.field} className="block space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="text-slate-400">{m.label}</span>
                                <span className="font-mono text-slate-200 tabular-nums">
                                  {selectedClip.mask[m.field].toFixed(2)}
                                </span>
                              </div>
                              <input
                                type="range"
                                min={m.min}
                                max={m.max}
                                step={m.step}
                                value={selectedClip.mask[m.field]}
                                onChange={(e) =>
                                  updateSelectedClip({
                                    mask: { ...selectedClip.mask, [m.field]: Number(e.target.value) },
                                  })
                                }
                                className="w-full studio-slider"
                              />
                            </label>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Visual Effects & Chroma Key */}
                    <div className="pt-2 border-t border-[#1F2330] space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span className="text-xs text-slate-400">Visual Effect</span>
                          <select
                            value={selectedClip.effectPreset || 'none'}
                            onChange={(e) => updateSelectedClip({ effectPreset: e.target.value as EffectPreset })}
                            className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#0F1117] border border-[#262A38] text-xs text-white"
                          >
                            <option value="none">None</option>
                            <option value="blur">Soft Blur</option>
                            <option value="glow">Cinematic Glow</option>
                            <option value="film-grain">35mm Film Grain</option>
                            <option value="camera-shake">Camera Shake</option>
                            <option value="motion-blur">Motion Blur</option>
                          </select>
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs text-slate-400">
                            Intensity ({selectedClip.effectIntensity ?? 50}%)
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={selectedClip.effectIntensity ?? 50}
                            onChange={(e) => updateSelectedClip({ effectIntensity: Number(e.target.value) })}
                            className="w-full studio-slider mt-2.5"
                          />
                        </label>
                      </div>

                      <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3 space-y-2">
                        <label className="flex items-center justify-between text-xs cursor-pointer">
                          <span className="font-semibold text-slate-300">Chroma Key (Green Screen)</span>
                          <input
                            type="checkbox"
                            checked={Boolean(selectedClip.chromaKey?.enabled)}
                            onChange={(e) =>
                              updateSelectedClip({
                                chromaKey: {
                                  enabled: e.target.checked,
                                  color: selectedClip.chromaKey?.color || '#00FF00',
                                  similarity: selectedClip.chromaKey?.similarity || 0.22,
                                  blend: selectedClip.chromaKey?.blend || 0.08,
                                },
                              })
                            }
                            className="accent-blue-600"
                          />
                        </label>
                        {selectedClip.chromaKey?.enabled && (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <label className="block space-y-1">
                              <span className="text-[11px] text-slate-400">Key Color</span>
                              <input
                                type="color"
                                value={selectedClip.chromaKey.color}
                                onChange={(e) =>
                                  updateSelectedClip({
                                    chromaKey: { ...selectedClip.chromaKey!, color: e.target.value },
                                  })
                                }
                                className="w-full h-8 rounded bg-[#12141B] border border-[#262A38]"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="text-[11px] text-slate-400">
                                Similarity ({Math.round(selectedClip.chromaKey.similarity * 100)}%)
                              </span>
                              <input
                                type="range"
                                min={0.05}
                                max={0.5}
                                step={0.02}
                                value={selectedClip.chromaKey.similarity}
                                onChange={(e) =>
                                  updateSelectedClip({
                                    chromaKey: { ...selectedClip.chromaKey!, similarity: Number(e.target.value) },
                                  })
                                }
                                className="w-full studio-slider mt-2"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* COLOR GRADING */}
                {inspectorTab === 'color' && selectedClip && (
                  <div className="space-y-3.5">
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-400">Film LUT Presets</span>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.keys(COLOR_LUTS).map((lutName) => (
                          <button
                            key={lutName}
                            type="button"
                            onClick={() => updateSelectedClip({ colorGrade: { ...COLOR_LUTS[lutName] } })}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${
                              selectedClip.colorGrade.lutName === lutName
                                ? 'bg-blue-600/20 border-blue-500 text-white'
                                : 'bg-[#0F1117] border-[#262A38] text-slate-300'
                            }`}
                          >
                            {lutName}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(
                      [
                        'exposure',
                        'brightness',
                        'contrast',
                        'saturation',
                        'temperature',
                        'tint',
                        'highlights',
                        'shadows',
                      ] as const
                    ).map((field) => (
                      <label key={field} className="block space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400 capitalize">{field}</span>
                          <span className="font-mono text-slate-200 tabular-nums">
                            {selectedClip.colorGrade[field]}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-60}
                          max={60}
                          value={selectedClip.colorGrade[field]}
                          onChange={(e) =>
                            updateSelectedClip({
                              colorGrade: { ...selectedClip.colorGrade, [field]: Number(e.target.value) },
                            })
                          }
                          className="w-full studio-slider"
                        />
                      </label>
                    ))}
                    <label className="block space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Sharpen Detail</span>
                        <span className="font-mono text-slate-200 tabular-nums">
                          {selectedClip.colorGrade.sharpen || 0}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={selectedClip.colorGrade.sharpen || 0}
                        onChange={(e) =>
                          updateSelectedClip({
                            colorGrade: { ...selectedClip.colorGrade, sharpen: Number(e.target.value) },
                          })
                        }
                        className="w-full studio-slider"
                      />
                    </label>
                  </div>
                )}

                {/* TEXT & CAPTIONS */}
                {inspectorTab === 'text' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-300">Text Overlays</span>
                      <button
                        type="button"
                        onClick={handleAddTextClip}
                        className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Title
                      </button>
                    </div>

                    {selectedClip?.textConfig && (
                      <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3 space-y-3">
                        <input
                          type="text"
                          value={selectedClip.textConfig.text}
                          onChange={(e) =>
                            updateSelectedClip({
                              name: e.target.value || 'Text',
                              textConfig: { ...selectedClip.textConfig!, text: e.target.value },
                            })
                          }
                          aria-label="Title text"
                          className="w-full px-3 py-2 rounded-lg bg-[#12141B] border border-[#2B3042] text-xs text-white"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={selectedClip.textConfig.animation}
                            onChange={(e) =>
                              updateSelectedClip({
                                textConfig: {
                                  ...selectedClip.textConfig!,
                                  animation: e.target.value as 'none' | 'fade' | 'pop' | 'slide-up' | 'typewriter',
                                },
                              })
                            }
                            aria-label="Title animation"
                            className="px-2 py-1.5 rounded-lg bg-[#12141B] border border-[#2B3042] text-xs text-white"
                          >
                            <option value="none">No Animation</option>
                            <option value="fade">Fade</option>
                            <option value="slide-up">Slide Up</option>
                            <option value="pop">Pop Scale</option>
                            <option value="typewriter">Typewriter</option>
                          </select>
                          <input
                            type="color"
                            value={selectedClip.textConfig.color}
                            onChange={(e) =>
                              updateSelectedClip({
                                textConfig: { ...selectedClip.textConfig!, color: e.target.value },
                              })
                            }
                            aria-label="Text color"
                            className="w-full h-8 rounded-lg bg-[#12141B] border border-[#2B3042] cursor-pointer"
                          />
                        </div>
                      </div>
                    )}

                    {/* Captions List */}
                    <div className="pt-2 border-t border-[#1F2330] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300">
                          Subtitles ({project.captions.length})
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              commitChange((prev) => ({
                                ...prev,
                                captions: [
                                  ...prev.captions,
                                  {
                                    id: `cap-${Date.now()}`,
                                    startTime: Number(currentTime.toFixed(2)),
                                    endTime: Number((currentTime + 2.2).toFixed(2)),
                                    text: 'New subtitle line',
                                    position: 'bottom',
                                  },
                                ],
                              }))
                            }
                            className="text-xs text-blue-400 hover:underline"
                          >
                            + Add Caption
                          </button>
                          {project.captions.length > 0 && (
                            <button
                              type="button"
                              onClick={handleDownloadSrt}
                              className="text-xs text-slate-300 hover:text-white"
                            >
                              SRT
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {project.captions.map((cap) => (
                          <div key={cap.id} className="rounded-lg bg-[#0F1117] border border-[#262A38] p-2 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                              <span>
                                {cap.startTime.toFixed(1)}s – {cap.endTime.toFixed(1)}s
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  commitChange((prev) => ({
                                    ...prev,
                                    captions: prev.captions.filter((c) => c.id !== cap.id),
                                  }))
                                }
                                className="hover:text-red-400"
                              >
                                Remove
                              </button>
                            </div>
                            <input
                              type="text"
                              value={cap.text}
                              onChange={(e) =>
                                onUpdateProject((prev) => ({
                                  ...prev,
                                  captions: prev.captions.map((c) =>
                                    c.id === cap.id ? { ...c, text: e.target.value } : c,
                                  ),
                                }))
                              }
                              className="w-full px-2 py-1 rounded bg-[#12141B] border border-[#262A38] text-xs text-white"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* AUDIO & BEAT SYNC */}
                {inspectorTab === 'audio' && selectedClip && (
                  <div className="space-y-4">
                    {(
                      [
                        { field: 'volume', label: 'Clip Volume', min: 0, max: 1.5, step: 0.05 },
                        { field: 'fadeIn', label: 'Audio Fade In (s)', min: 0, max: 3, step: 0.05 },
                        { field: 'fadeOut', label: 'Audio Fade Out (s)', min: 0, max: 3, step: 0.05 },
                      ] as const
                    ).map((a) => (
                      <label key={a.field} className="block space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">{a.label}</span>
                          <span className="font-mono text-slate-200 tabular-nums">
                            {selectedClip[a.field].toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={a.min}
                          max={a.max}
                          step={a.step}
                          value={selectedClip[a.field]}
                          onChange={(e) => updateSelectedClip({ [a.field]: Number(e.target.value) })}
                          className="w-full studio-slider"
                        />
                      </label>
                    ))}

                    {/* Audio Cleanup */}
                    <div className="pt-2 border-t border-[#1F2330] space-y-2">
                      <span className="text-xs font-semibold text-slate-300">Audio Cleanup Filters</span>
                      <div className="space-y-1.5">
                        {(
                          [
                            ['noiseReduction', 'Background Noise Reduction'],
                            ['voiceEnhance', 'Vocal Clarity Boost'],
                            ['highpass', 'Low-Rumble Highpass Filter'],
                          ] as const
                        ).map(([k, label]) => (
                          <label
                            key={k}
                            className="flex items-center justify-between text-xs bg-[#0F1117] px-3 py-2 rounded-lg cursor-pointer"
                          >
                            <span className="text-slate-300">{label}</span>
                            <input
                              type="checkbox"
                              checked={Boolean(selectedClip.audioCleanup?.[k])}
                              onChange={(e) =>
                                updateSelectedClip({
                                  audioCleanup: {
                                    noiseReduction: Boolean(selectedClip.audioCleanup?.noiseReduction),
                                    voiceEnhance: Boolean(selectedClip.audioCleanup?.voiceEnhance),
                                    highpass: Boolean(selectedClip.audioCleanup?.highpass),
                                    [k]: e.target.checked,
                                  },
                                })
                              }
                              className="accent-blue-600"
                            />
                          </label>
                        ))}
                      </div>
                    </div>

                    {beats.length > 0 && (
                      <div className="pt-2 border-t border-[#1F2330] space-y-2">
                        <div className="text-xs text-slate-400">
                          Reference Beat Grid: {project.referenceBlueprint?.bpm || 120} BPM ({beats.length} beats)
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const snapped = snapTimeToBeats(selectedClip.startTime, beats, 0.5);
                            updateSelectedClip({ startTime: snapped });
                          }}
                          className="w-full min-h-[40px] rounded-xl bg-[#191C26] hover:bg-blue-600 text-xs font-semibold text-white transition-colors"
                        >
                          Snap Clip Start to Nearest Beat
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      </div>

      {/* Lower Stage: Multi-Track Interactive Timeline */}
      <div className="h-[250px] sm:h-[275px] bg-[#101218] border-t border-[#262A38] flex flex-col shrink-0">
        {/* Timeline Header Bar */}
        <div className="flex items-center justify-between gap-3 px-3 py-1.5 bg-[#12141B] border-b border-[#262A38]">
          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => setShowAddMediaMenu((v) => !v)}
              title="टाइमलाइन में नया वीडियो, फोटो या ऑडियो जोड़ें"
              className="min-h-[34px] px-3 rounded-lg bg-[#191C26] hover:bg-[#232838] border border-[#2B3042] text-xs font-medium text-white flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 text-blue-400" />
              Add Clip
            </button>
            <button
              type="button"
              onClick={handleAddTextClip}
              title="प्लेहेड की जगह पर नया एनिमेटेड टेक्स्ट टाइटल जोड़ें"
              className="min-h-[34px] px-2.5 rounded-lg bg-[#191C26] hover:bg-[#232838] text-xs text-slate-200 flex items-center gap-1"
            >
              <Type className="w-3.5 h-3.5" />
              Text
            </button>
            <button
              type="button"
              onClick={handleTrimSilences}
              title="Remove dead-air silent gaps across timeline tracks"
              className="min-h-[34px] px-2.5 rounded-lg bg-[#191C26] hover:bg-[#232838] text-xs text-slate-200 hidden sm:flex items-center gap-1"
            >
              <Scissors className="w-3.5 h-3.5 text-emerald-400" />
              Trim Silences
            </button>
            <button
              type="button"
              onClick={() => setShowBeginnerTips((v) => !v)}
              aria-pressed={showBeginnerTips}
              title="शुरुआती यूज़र्स के लिए हिंदी एडिटिंग गाइड दिखाएं/छिपाएं"
              className={`min-h-[34px] px-2.5 rounded-lg border text-xs flex items-center gap-1 ${
                showBeginnerTips
                  ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                  : 'bg-[#191C26] border-[#2B3042] text-slate-300 hover:text-white'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">हिंदी टिप्स</span>
            </button>
            {editorNotice && (
              <span className="text-[11px] text-emerald-400 font-medium hidden md:inline">{editorNotice}</span>
            )}

            {showAddMediaMenu && (
              <div className="absolute left-0 bottom-10 z-30 w-64 rounded-xl bg-[#171A23] border border-[#2B3042] p-2 shadow-2xl space-y-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingClip}
                  className="w-full px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white text-left"
                >
                  {uploadingClip ? 'Uploading...' : 'Upload Video / Photo / Audio'}
                </button>
                <div className="text-[10px] text-slate-400 px-1 pt-1">Project & Sample Media</div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {[...project.assets, ...samples.filter((s) => !project.assets.some((a) => a.id === s.id))].map(
                    (asset) => (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => appendAssetToTimeline(asset)}
                        className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#222634] text-left text-xs text-slate-200 flex items-center gap-2 truncate"
                      >
                        <Film className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{asset.name}</span>
                      </button>
                    ),
                  )}
                </div>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,audio/*,image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadClip(file);
                e.target.value = '';
              }}
            />
          </div>

          <div className="flex items-center gap-3">
            <label
              className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer"
              title="क्लिप ड्रैग करते समय म्यूज़िक की बीट पर ऑटो-स्नैप करें"
            >
              <input
                type="checkbox"
                checked={snapToBeats}
                onChange={(e) => setSnapToBeats(e.target.checked)}
                className="rounded border-[#2B3042] bg-[#0B0C10]"
              />
              <span>Beat Snap</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-400">Zoom</span>
              <input
                type="range"
                min={28}
                max={110}
                value={pxPerSec}
                onChange={(e) => setPxPerSec(Number(e.target.value))}
                aria-label="Timeline zoom"
                className="w-20 studio-slider"
              />
            </div>
          </div>
        </div>

        {showBeginnerTips && (
          <div className="px-3 py-1.5 bg-[#141824] border-b border-[#262A38] text-xs text-blue-200 flex flex-wrap items-center justify-between gap-2">
            <span>{INSPECTOR_HINTS_HI[inspectorTab]}</span>
            <span className="text-[11px] text-slate-400 font-mono">
              S = Split · Space = Play/Pause · दाएं किनारे से Trim करें
            </span>
          </div>
        )}

        {/* Scrollable Tracks + Ruler */}
        <div className="flex-1 overflow-auto relative flex">
          {/* Fixed Track Header Column */}
          <div className="w-36 sm:w-44 shrink-0 bg-[#12141B] border-r border-[#262A38] sticky left-0 z-20">
            <div className="h-7 border-b border-[#262A38] px-2 flex items-center text-[10px] font-mono text-slate-400">
              TRACKS
            </div>
            {project.tracks.map((track) => (
              <div
                key={track.id}
                className="h-10 border-b border-[#1B1F2B] px-2.5 flex items-center justify-between gap-1"
              >
                <span className="text-[11px] font-medium text-slate-300 truncate">{track.name}</span>
                <div className="flex items-center gap-0.5 shrink-0">
                  {track.type === 'audio' ? (
                    <button
                      type="button"
                      aria-label={`${track.muted ? 'Unmute' : 'Mute'} ${track.name}`}
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          tracks: prev.tracks.map((t) =>
                            t.id === track.id ? { ...t, muted: !t.muted } : t,
                          ),
                        }))
                      }
                      className="p-1 rounded text-slate-400 hover:text-white"
                    >
                      {track.muted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`${track.visible ? 'Hide' : 'Show'} ${track.name}`}
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          tracks: prev.tracks.map((t) =>
                            t.id === track.id ? { ...t, visible: !t.visible } : t,
                          ),
                        }))
                      }
                      className="p-1 rounded text-slate-400 hover:text-white"
                    >
                      {track.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-600" />}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Clips Grid Canvas */}
          <div className="relative flex-1" style={{ minWidth: `${timelineWidthPx}px` }}>
            {/* Time Ruler (Click to seek) */}
            <div
              className="h-7 bg-[#0F1117] border-b border-[#262A38] relative cursor-pointer select-none"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.max(0, e.clientX - rect.left);
                setCurrentTime(Number((x / pxPerSec).toFixed(2)));
              }}
            >
              {Array.from({ length: Math.ceil(duration + 4) }).map((_, sec) => (
                <div
                  key={sec}
                  className="absolute top-0 bottom-0 border-l border-[#262A38] pl-1 text-[10px] font-mono text-slate-500 tabular-nums"
                  style={{ left: `${sec * pxPerSec}px` }}
                >
                  {sec}s
                </div>
              ))}
              {/* Beat Markers */}
              {beats.map((b, i) => (
                <div
                  key={`beat-${i}`}
                  className="absolute bottom-0 w-0.5 h-2 bg-violet-400/70"
                  style={{ left: `${b * pxPerSec}px` }}
                  title={`Beat ${b}s`}
                />
              ))}
            </div>

            {/* Track Lanes */}
            {project.tracks.map((track) => {
              const laneClips = project.clips.filter((c) => c.trackId === track.id);
              const laneBg =
                track.type === 'video'
                  ? 'bg-blue-600/25 border-blue-500/60'
                  : track.type === 'broll'
                    ? 'bg-violet-600/25 border-violet-500/60'
                    : track.type === 'text'
                      ? 'bg-amber-500/20 border-amber-400/60'
                      : 'bg-emerald-600/20 border-emerald-500/60';

              return (
                <div key={track.id} className="h-10 border-b border-[#1B1F2B] relative">
                  {laneClips.map((clip) => {
                    const isSelected = clip.id === selectedClipId;
                    const leftPx = clip.startTime * pxPerSec;
                    const widthPx = Math.max(24, clip.duration * pxPerSec);
                    const asset = project.assets.find((a) => a.id === clip.assetId);

                    return (
                      <div
                        key={clip.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Select clip ${clip.name}`}
                        onClick={() => setSelectedClipId(clip.id)}
                        onPointerDown={(e) => {
                          setSelectedClipId(clip.id);
                          dragStateRef.current = {
                            mode: 'move',
                            clipId: clip.id,
                            startX: e.clientX,
                            origStart: clip.startTime,
                            origDuration: clip.duration,
                          };
                        }}
                        className={`absolute top-1 bottom-1 rounded-md border px-2 flex items-center justify-between overflow-hidden cursor-grab active:cursor-grabbing select-none ${laneBg} ${
                          isSelected ? 'ring-2 ring-white/80 z-10' : ''
                        }`}
                        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                      >
                        {/* Audio Waveform Strip inside audio clips */}
                        {track.type === 'audio' && asset?.waveform && (
                          <div className="absolute inset-0 flex items-center gap-px px-1 opacity-40 pointer-events-none">
                            {asset.waveform.slice(0, 32).map((peak, idx) => (
                              <div
                                key={idx}
                                className="flex-1 bg-emerald-300 rounded-full"
                                style={{ height: `${Math.max(12, Math.round(peak * 85))}%` }}
                              />
                            ))}
                          </div>
                        )}

                        <span className="relative z-10 text-[11px] font-medium text-white truncate pr-2">
                          {clip.name}
                        </span>

                        {/* Right Edge Trim Handle */}
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                            dragStateRef.current = {
                              mode: 'trim',
                              clipId: clip.id,
                              startX: e.clientX,
                              origStart: clip.startTime,
                              origDuration: clip.duration,
                            };
                          }}
                          className="relative z-10 w-2 h-full cursor-ew-resize hover:bg-white/40 shrink-0 -mr-1.5"
                          title="Drag to trim clip duration"
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Playhead Needle */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-red-500 pointer-events-none z-20"
              style={{ left: `${currentTime * pxPerSec}px` }}
            >
              <div className="w-2.5 h-2.5 bg-red-500 rotate-45 -ml-1 -mt-0.5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
