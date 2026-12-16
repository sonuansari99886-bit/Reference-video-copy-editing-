import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Check,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music,
  Plus,
  Search,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type {
  AspectRatio,
  BrollSuggestion,
  EditingIntensity,
  ExportResolution,
  MediaAsset,
  Project,
  ReferenceBlueprint,
} from '../engine/types';
import {
  analyzeReferenceVideo,
  assembleAiTimeline,
  fetchBrollSuggestions,
  generateAiVoiceover,
  importStockMedia,
  searchFreeStockMedia,
  transcribeAudioAsset,
  type ServerCapabilities,
  type StockVideoItem,
} from '../utils/api';
import { trimSilencesFromProject } from '../engine/projectOps';
import { exportToSrt, formatFileSize, formatTimecode } from '../engine/timelineMath';
import { chunkedUploadManager } from '../utils/chunkedUpload';
import { VoiceRecorder } from './VoiceRecorder';

export type AIStudioWizardTab = 'reference' | 'media' | 'voice' | 'assemble';

interface AIStudioFlowProps {
  project: Project;
  samples: MediaAsset[];
  templates: ReferenceBlueprint[];
  capabilities: ServerCapabilities | null;
  initialTab?: AIStudioWizardTab;
  navigationKey?: number;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onSaveTemplate: (blueprint: ReferenceBlueprint) => void;
  onOpenTimelineEditor: () => void;
}

export function AIStudioFlow({
  project,
  samples,
  templates,
  capabilities,
  initialTab = 'reference',
  navigationKey = 0,
  onUpdateProject,
  onSaveTemplate,
  onOpenTimelineEditor,
}: AIStudioFlowProps) {
  const [activeTab, setActiveTab] = useState<AIStudioWizardTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, navigationKey]);
  const [refAsset, setRefAsset] = useState<MediaAsset | null>(
    samples.find((s) => s.kind === 'video') || null,
  );

  useEffect(() => {
    if (samples.length === 0) return;
    setRefAsset((prev) => {
      if (!prev) return samples.find((s) => s.kind === 'video') || null;
      const updatedSample = samples.find((s) => s.id === prev.id);
      return updatedSample || prev;
    });
  }, [samples]);

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisWarning, setAnalysisWarning] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [brollSuggestions, setBrollSuggestions] = useState<BrollSuggestion[]>([]);
  const [suggestingBroll, setSuggestingBroll] = useState(false);
  const [stockQuery, setStockQuery] = useState('');
  const [stockResults, setStockResults] = useState<StockVideoItem[]>([]);
  const [stockMessage, setStockMessage] = useState<string | null>(null);
  const [searchingStock, setSearchingStock] = useState(false);
  const [importingStockId, setImportingStockId] = useState<string | null>(null);

  const [ttsVoice, setTtsVoice] = useState('Kore');
  const [generatingTts, setGeneratingTts] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [targetDuration, setTargetDuration] = useState<number>(10);
  const [autoTrimSilences, setAutoTrimSilences] = useState<boolean>(true);
  const [assembling, setAssembling] = useState(false);
  const [assembleError, setAssembleError] = useState<string | null>(null);
  const [templateSaved, setTemplateSaved] = useState(false);

  const refUploadInput = useRef<HTMLInputElement>(null);
  const mainUploadInput = useRef<HTMLInputElement>(null);
  const brollUploadInput = useRef<HTMLInputElement>(null);
  const audioUploadInput = useRef<HTMLInputElement>(null);
  const scriptImportInput = useRef<HTMLInputElement>(null);

  const blueprint = project.referenceBlueprint;

  const mainAssets = project.assets.filter(
    (a) => a.kind !== 'audio' && !a.id.startsWith('broll-'),
  );
  const brollAssets = project.assets.filter(
    (a) => a.kind !== 'audio' && (a.id.startsWith('broll-') || samples.slice(2, 4).some((s) => s.id === a.id)),
  );
  const voiceAsset = project.assets.find(
    (a) => a.kind === 'audio' && (a.source === 'recording' || a.source === 'tts' || a.id.startsWith('voice-')),
  );
  const musicAsset = project.assets.find(
    (a) => a.kind === 'audio' && a.id !== voiceAsset?.id,
  );

  const handleUploadReferences = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setAnalysisError(null);
    try {
      const addedRefs: MediaAsset[] = [];
      for (const file of Array.from(files)) {
        const asset = await chunkedUploadManager.enqueueAndUpload(file, 'upload', (rec) => {
          setUploadStatusText(`Uploading ${rec.fileName} (${rec.progress}%)`);
        });
        if (asset.kind !== 'video') {
          throw new Error('Please upload video files (MP4, MOV, or WebM) as references.');
        }
        addedRefs.push(asset);
      }
      if (addedRefs.length > 0) {
        setRefAsset(addedRefs[0]);
        onUpdateProject((prev) => ({
          ...prev,
          referenceVideos: [...(prev.referenceVideos || []), ...addedRefs],
          updatedAt: new Date().toISOString(),
        }));
      }
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Reference upload failed.');
    } finally {
      setUploading(false);
      setUploadStatusText(null);
    }
  };

  const handleAnalyzeReference = async () => {
    if (!refAsset) {
      setAnalysisError('Select or upload a reference video first.');
      return;
    }
    setAnalyzing(true);
    setAnalysisError(null);
    setAnalysisWarning(null);
    setTemplateSaved(false);
    try {
      const result = await analyzeReferenceVideo({
        assetUrl: refAsset.url,
        assetName: refAsset.name,
        useAi: true,
      });
      if (result.warning) setAnalysisWarning(result.warning);
      onUpdateProject((prev) => ({
        ...prev,
        referenceBlueprint: result.blueprint,
        updatedAt: new Date().toISOString(),
      }));
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAddAssets = async (files: FileList | null, role: 'main' | 'broll' | 'voice' | 'music') => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadError(null);
    setVoiceError(null);
    try {
      const uploaded: MediaAsset[] = [];
      for (const file of Array.from(files)) {
        const asset = await chunkedUploadManager.enqueueAndUpload(file, 'upload', (rec) => {
          setUploadStatusText(`Uploading ${rec.fileName} (${rec.progress}%)`);
        });
        if (role === 'broll') asset.id = `broll-${asset.id}`;
        if (role === 'voice') asset.id = `voice-${asset.id}`;
        uploaded.push(asset);
      }
      onUpdateProject((prev) => ({
        ...prev,
        assets: [...prev.assets, ...uploaded],
        thumbnailUrl: prev.thumbnailUrl || uploaded.find((u) => u.thumbnailUrl)?.thumbnailUrl,
        updatedAt: new Date().toISOString(),
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Media upload failed.';
      if (role === 'voice' || role === 'music') setVoiceError(msg);
      else setUploadError(msg);
    } finally {
      setUploading(false);
      setUploadStatusText(null);
    }
  };

  const toggleSampleInProject = (sample: MediaAsset, asBroll = false) => {
    const targetId = asBroll ? `broll-${sample.id}` : sample.id;
    const exists = project.assets.some((a) => a.id === targetId);
    onUpdateProject((prev) => ({
      ...prev,
      assets: exists
        ? prev.assets.filter((a) => a.id !== targetId)
        : [...prev.assets, { ...sample, id: targetId }],
      thumbnailUrl: prev.thumbnailUrl || sample.thumbnailUrl,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleRemoveAsset = (assetId: string) => {
    onUpdateProject((prev) => ({
      ...prev,
      assets: prev.assets.filter((a) => a.id !== assetId),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSuggestBroll = async () => {
    setSuggestingBroll(true);
    setUploadError(null);
    try {
      const res = await fetchBrollSuggestions({
        scriptText: project.scriptText,
        availableAssets: project.assets.map((a) => ({ id: a.id, name: a.name, kind: a.kind })),
      });
      setBrollSuggestions(res.suggestions);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'B-roll suggestion failed.');
    } finally {
      setSuggestingBroll(false);
    }
  };

  const handleStockSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockQuery.trim()) return;
    setSearchingStock(true);
    setStockMessage(null);
    try {
      const res = await searchFreeStockMedia(stockQuery.trim());
      setStockResults(res.items || []);
      if (!res.configured) {
        setStockMessage(res.message || 'Stock API is not configured.');
      } else if ((res.items || []).length === 0) {
        setStockMessage(`No results found on ${res.provider || 'stock library'}.`);
      }
    } catch (err) {
      setStockMessage(err instanceof Error ? err.message : 'Stock search failed.');
    } finally {
      setSearchingStock(false);
    }
  };

  const handleImportStock = async (item: StockVideoItem) => {
    setImportingStockId(item.id);
    setStockMessage(null);
    try {
      const asset = await importStockMedia(item);
      onUpdateProject((prev) => ({
        ...prev,
        assets: [...prev.assets, asset],
        updatedAt: new Date().toISOString(),
      }));
      setStockMessage(`Added "${asset.name}" to B-Roll Cutaway Clips.`);
    } catch (err) {
      setStockMessage(err instanceof Error ? err.message : 'Failed to import stock video.');
    } finally {
      setImportingStockId(null);
    }
  };

  const handleGenerateTts = async () => {
    setGeneratingTts(true);
    setVoiceError(null);
    try {
      const asset = await generateAiVoiceover({
        text: project.scriptText,
        voice: ttsVoice,
      });
      onUpdateProject((prev) => ({
        ...prev,
        assets: [...prev.assets.filter((a) => a.source !== 'tts'), asset],
        updatedAt: new Date().toISOString(),
      }));
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'AI Voiceover failed.');
    } finally {
      setGeneratingTts(false);
    }
  };

  const handleTranscribeVoice = async () => {
    if (!voiceAsset) {
      setVoiceError('Attach or record a voice track first.');
      return;
    }
    setTranscribing(true);
    setVoiceError(null);
    try {
      const text = await transcribeAudioAsset(voiceAsset.url);
      if (text) {
        onUpdateProject((prev) => ({
          ...prev,
          scriptText: text,
          updatedAt: new Date().toISOString(),
        }));
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Transcription failed.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleImportScriptTxt = async (file: File) => {
    const text = await file.text();
    onUpdateProject((prev) => ({
      ...prev,
      scriptText: text,
      updatedAt: new Date().toISOString(),
    }));
  };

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

  const handleAssembleEdit = async () => {
    const activeBlueprint = blueprint || templates[0];
    if (!activeBlueprint) {
      setAssembleError('Analyze a reference video or select a saved style blueprint first.');
      return;
    }
    const usableMain = project.assets.filter((a) => a.kind !== 'audio' && !a.id.startsWith('broll-'));
    const usableBroll = project.assets.filter((a) => a.kind !== 'audio' && a.id.startsWith('broll-'));

    if (usableMain.length === 0 && usableBroll.length === 0) {
      setAssembleError('Add at least one video or image clip in Footage & B-Roll before generating an edit.');
      return;
    }

    setAssembling(true);
    setAssembleError(null);
    try {
      const result = await assembleAiTimeline({
        blueprint: activeBlueprint,
        mainAssets: usableMain.length > 0 ? usableMain : usableBroll,
        brollAssets: usableBroll,
        voiceAsset,
        musicAsset,
        scriptText: project.scriptText,
        intensity: project.intensity,
        targetDuration,
      });

      onUpdateProject((prev) => {
        const updated: Project = {
          ...prev,
          referenceBlueprint: activeBlueprint,
          clips: result.clips,
          captions: result.captions,
          updatedAt: new Date().toISOString(),
        };
        return autoTrimSilences ? trimSilencesFromProject(updated).project : updated;
      });
      onOpenTimelineEditor();
    } catch (err) {
      setAssembleError(err instanceof Error ? err.message : 'AI assembly failed.');
    } finally {
      setAssembling(false);
    }
  };

  const tabs: Array<{ id: AIStudioWizardTab; label: string; step: string }> = [
    { id: 'reference', label: 'Reference Analysis', step: '01' },
    { id: 'media', label: 'Footage & B-Roll', step: '02' },
    { id: 'voice', label: 'Voice & Script', step: '03' },
    { id: 'assemble', label: 'AI Auto-Edit', step: '04' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12 space-y-6">
      {/* Studio Workflow Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#262A38] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#F1F3F8]">{project.name}</h1>
          <p className="text-sm text-slate-400 mt-1">
            Extract reference pacing and build an editable multi-track project without modifying original media.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors ${
                activeTab === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#12141B] text-slate-300 border border-[#262A38] hover:text-white'
              }`}
            >
              <span className="font-mono opacity-75">{t.step}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: REFERENCE VIDEO ANALYSIS ENGINE */}
      {activeTab === 'reference' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Reference Upload & Preview */}
          <div className="lg:col-span-5 rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#F1F3F8]">Reference Video Source</h2>
              <button
                type="button"
                onClick={() => refUploadInput.current?.click()}
                disabled={uploading}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#191C26] hover:bg-[#232838] border border-[#2B3042] text-xs font-medium text-white flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                {uploading ? uploadStatusText || 'Uploading...' : 'Upload Reference(s)'}
              </button>
              <input
                ref={refUploadInput}
                type="file"
                multiple
                accept="video/mp4,video/quicktime,video/webm,video/*"
                className="hidden"
                onChange={(e) => {
                  handleUploadReferences(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {project.referenceVideos && project.referenceVideos.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-blue-400">
                  Uploaded Reference Queue ({project.referenceVideos.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {project.referenceVideos.map((rv) => (
                    <button
                      key={rv.id}
                      type="button"
                      onClick={() => setRefAsset(rv)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] border truncate max-w-[180px] ${
                        refAsset?.id === rv.id
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-[#0F1117] border-[#262A38] text-slate-300'
                      }`}
                    >
                      {rv.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {refAsset ? (
              <div className="space-y-3">
                <div className="aspect-video rounded-xl overflow-hidden bg-black border border-[#262A38]">
                  <video
                    src={refAsset.url}
                    poster={refAsset.thumbnailUrl}
                    controls
                    preload="metadata"
                    playsInline
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="truncate font-medium text-slate-200">{refAsset.name}</span>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatTimecode(refAsset.duration)} · {refAsset.width}x{refAsset.height}
                  </span>
                </div>
              </div>
            ) : (
              <div className="aspect-video rounded-xl border border-dashed border-[#2C3142] flex flex-col items-center justify-center p-6 text-center">
                <Film className="w-8 h-8 text-slate-500 mb-2" aria-hidden="true" />
                <p className="text-sm text-slate-300">Upload an MP4 or MOV reference video</p>
                <p className="text-xs text-slate-500 mt-1">Or select a sample reference clip below</p>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-400">Sample Reference Clips</p>
              <div className="grid grid-cols-2 gap-2">
                {samples
                  .filter((s) => s.kind === 'video')
                  .slice(0, 4)
                  .map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setRefAsset(s)}
                      className={`p-2 rounded-xl border text-left transition-colors ${
                        refAsset?.id === s.id
                          ? 'bg-blue-600/15 border-blue-500 text-white'
                          : 'bg-[#0F1117] border-[#262A38] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="text-xs font-medium truncate">{s.name}</div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                        {formatTimecode(s.duration)}
                      </div>
                    </button>
                  ))}
              </div>
            </div>

            {analysisError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-300" role="alert">
                {analysisError}
              </div>
            )}

            {analysisWarning && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200">
                {analysisWarning}
              </div>
            )}

            <button
              type="button"
              onClick={handleAnalyzeReference}
              disabled={analyzing || !refAsset}
              title="AI से रेफरेंस वीडियो के कट्स, बीट्स, ज़ूम और कलर ग्रेड निकालें"
              className="w-full min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Extracting Pacing, Beats & Grade...
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" aria-hidden="true" />
                  Analyze Reference Style
                </>
              )}
            </button>
          </div>

          {/* Right: Visual Blueprint Report & Style Controls */}
          <div className="lg:col-span-7 rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F1F3F8]">
                  Extracted Editing Blueprint
                </h2>
                <p className="text-xs text-slate-400">
                  Preview and fine-tune style characteristics before applying them to your footage.
                </p>
              </div>
              {blueprint && (
                <button
                  type="button"
                  onClick={() => {
                    onSaveTemplate(blueprint);
                    setTemplateSaved(true);
                  }}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#191C26] hover:bg-[#232838] border border-[#2B3042] text-xs font-medium text-slate-200 flex items-center gap-1.5"
                >
                  {templateSaved ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Plus className="w-3.5 h-3.5" />}
                  {templateSaved ? 'Saved to Templates' : 'Save Template'}
                </button>
              )}
            </div>

            {!blueprint ? (
              <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-8 text-center space-y-4">
                <Sliders className="w-7 h-7 text-slate-500 mx-auto" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-slate-200">No blueprint extracted yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Click &ldquo;Analyze Reference Style&rdquo; on the left, or load one of your saved blueprints below.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          referenceBlueprint: tpl,
                        }))
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#191C26] hover:bg-blue-600/20 border border-[#2B3042] text-xs text-slate-200"
                    >
                      Load: {tpl.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3">
                    <div className="text-xs text-slate-400">Cut Rhythm</div>
                    <div className="text-base font-semibold text-white capitalize mt-0.5">
                      {blueprint.cutFrequency}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3">
                    <div className="text-xs text-slate-400">Avg Shot</div>
                    <div className="text-base font-semibold font-mono text-white tabular-nums mt-0.5">
                      {blueprint.avgShotDuration.toFixed(1)}s
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3">
                    <div className="text-xs text-slate-400">Audio Tempo</div>
                    <div className="text-base font-semibold font-mono text-blue-400 tabular-nums mt-0.5">
                      {blueprint.bpm} BPM
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3">
                    <div className="text-xs text-slate-400">B-Roll Density</div>
                    <div className="text-base font-semibold text-white capitalize mt-0.5">
                      {blueprint.brollDensity}
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed">{blueprint.summary}</p>

                {/* Scene Breakdown */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-400">
                    Scene & Transition Structure ({blueprint.scenes.length} segments)
                  </h3>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {blueprint.scenes.map((sc, idx) => (
                      <div
                        key={sc.id}
                        className="rounded-xl bg-[#0F1117] border border-[#262A38] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-blue-400 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="font-medium text-white truncate">{sc.label}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-slate-400">
                          <span className="font-mono tabular-nums">
                            {sc.startTime.toFixed(1)}s–{sc.endTime.toFixed(1)}s
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{sc.transition}</span>
                          <span aria-hidden="true">·</span>
                          <span>{sc.zoomPattern}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{sc.speedFactor}x</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Color Grading Preview & Adjustment */}
                <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">
                      Color Profile: {blueprint.colorProfile.mood}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {blueprint.colorProfile.palette.map((hex, i) => (
                        <span
                          key={`${hex}-${i}`}
                          className="w-4 h-4 rounded border border-white/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                    {(['contrast', 'saturation', 'temperature'] as const).map((field) => (
                      <label key={field} className="block space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400 capitalize">{field}</span>
                          <span className="font-mono text-slate-200 tabular-nums">
                            {blueprint.colorProfile.grade[field]}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-60}
                          max={60}
                          value={blueprint.colorProfile.grade[field]}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            onUpdateProject((prev) => ({
                              ...prev,
                              referenceBlueprint: prev.referenceBlueprint
                                ? {
                                    ...prev.referenceBlueprint,
                                    colorProfile: {
                                      ...prev.referenceBlueprint.colorProfile,
                                      grade: {
                                        ...prev.referenceBlueprint.colorProfile.grade,
                                        [field]: val,
                                      },
                                    },
                                  }
                                : prev.referenceBlueprint,
                            }));
                          }}
                          className="w-full studio-slider"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveTab('media')}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2"
                  >
                    Continue to Footage & B-Roll
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FOOTAGE & B-ROLL SYSTEM */}
      {activeTab === 'media' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: User Footage + B-Roll Assets */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#F1F3F8]">Your Main Footage & Photos</h2>
                  <p className="text-xs text-slate-400">Original files are preserved untouched.</p>
                </div>
                <button
                  type="button"
                  onClick={() => mainUploadInput.current?.click()}
                  disabled={uploading}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  Upload Media
                </button>
                <input
                  ref={mainUploadInput}
                  type="file"
                  multiple
                  accept="video/*,image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleAddAssets(e.target.files, 'main');
                    e.target.value = '';
                  }}
                />
              </div>

              {uploadError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-300" role="alert">
                  {uploadError}
                </div>
              )}

              {mainAssets.length === 0 ? (
                <div className="rounded-xl bg-[#0F1117] border border-dashed border-[#2B3042] p-6 text-center text-xs text-slate-400">
                  No main clips added yet. Upload your own video/photos or select sample footage below.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {mainAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3 flex items-center gap-3"
                    >
                      <div className="w-16 h-11 rounded-lg bg-[#191C26] overflow-hidden shrink-0 flex items-center justify-center">
                        {asset.thumbnailUrl ? (
                          <img
                            src={asset.thumbnailUrl}
                            alt={asset.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-slate-500" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-white truncate">{asset.name}</div>
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                          {asset.kind} · {formatTimecode(asset.duration)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAsset(asset.id)}
                        aria-label={`Remove ${asset.name}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[#1F2330]">
                <p className="text-xs text-slate-400 mb-2">Studio Sample Clips (Real MP4s)</p>
                <div className="flex flex-wrap gap-2">
                  {samples
                    .filter((s) => s.kind === 'video')
                    .map((s) => {
                      const active = project.assets.some((a) => a.id === s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleSampleInProject(s, false)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                              : 'bg-[#0F1117] border-[#262A38] text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {s.name}
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* Dedicated B-Roll Pool */}
            <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#F1F3F8]">B-Roll Cutaway Clips</h2>
                  <p className="text-xs text-slate-400">Placed on V2 over key sentences or beat transitions.</p>
                </div>
                <button
                  type="button"
                  onClick={() => brollUploadInput.current?.click()}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#191C26] hover:bg-[#232838] border border-[#2B3042] text-xs font-medium text-white flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4 text-violet-400" />
                  Upload B-Roll
                </button>
                <input
                  ref={brollUploadInput}
                  type="file"
                  multiple
                  accept="video/*,image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleAddAssets(e.target.files, 'broll');
                    e.target.value = '';
                  }}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {samples
                  .filter((s) => s.kind === 'video')
                  .slice(2, 4)
                  .map((s) => {
                    const bId = `broll-${s.id}`;
                    const active = project.assets.some((a) => a.id === bId || a.id === s.id);
                    return (
                      <button
                        key={bId}
                        type="button"
                        onClick={() => toggleSampleInProject(s, true)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs border ${
                          active
                            ? 'bg-violet-600/20 border-violet-500 text-violet-200'
                            : 'bg-[#0F1117] border-[#262A38] text-slate-300'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}B-Roll: {s.name}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>

          {/* Right: AI B-Roll Suggestions & Free Stock Search */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#F1F3F8]">AI B-Roll Suggestions</h2>
                <button
                  type="button"
                  onClick={handleSuggestBroll}
                  disabled={suggestingBroll}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  {suggestingBroll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Suggest from Script
                </button>
              </div>

              {brollSuggestions.length === 0 ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  Add a script in Step 03 (or edit below) and click &ldquo;Suggest from Script&rdquo; to map visual B-roll ideas to each sentence.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-60 overflow-y-auto">
                  {brollSuggestions.map((sug) => (
                    <div
                      key={sug.id}
                      className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3 space-y-1.5"
                    >
                      <div className="text-xs font-medium text-white">&ldquo;{sug.sentence}&rdquo;</div>
                      <div className="text-[11px] text-slate-400">{sug.reason}</div>
                      <div className="text-[11px] font-mono text-blue-400">
                        Topics: {sug.keywords.join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Free Stock Media Search */}
            <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[#F1F3F8]">Free Stock Media Search</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {capabilities?.pexelsConfigured || capabilities?.pixabayConfigured
                    ? 'Connected to official licensed stock API.'
                    : 'Optional Pexels / Pixabay integration (requires server API key).'}
                </p>
              </div>

              <form onSubmit={handleStockSearch} className="flex gap-2">
                <input
                  type="text"
                  value={stockQuery}
                  onChange={(e) => setStockQuery(e.target.value)}
                  placeholder="Search technology, nature, studio..."
                  aria-label="Search free stock video"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#0F1117] border border-[#262A38] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={searchingStock}
                  className="min-h-[42px] px-4 rounded-xl bg-[#191C26] hover:bg-[#232838] border border-[#2B3042] text-xs font-medium text-white flex items-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  Search
                </button>
              </form>

              {stockMessage && (
                <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3 text-xs text-slate-300">
                  {stockMessage}
                </div>
              )}

              {stockResults.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {stockResults.map((item) => (
                    <div key={item.id} className="rounded-xl bg-[#0F1117] border border-[#262A38] overflow-hidden">
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-20 object-cover"
                      />
                      <div className="p-2 space-y-1.5">
                        <div className="text-[11px] font-medium text-white truncate">{item.title}</div>
                        <div className="text-[10px] text-slate-400 truncate">{item.attribution}</div>
                        <button
                          type="button"
                          onClick={() => handleImportStock(item)}
                          disabled={importingStockId === item.id}
                          className="w-full min-h-[32px] rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-[11px] font-medium text-blue-200 flex items-center justify-center gap-1 disabled:opacity-50"
                        >
                          {importingStockId === item.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Plus className="w-3 h-3" />
                          )}
                          {importingStockId === item.id ? 'Importing...' : 'Add to B-Roll'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveTab('voice')}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2"
              >
                Continue to Voice & Script
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: VOICE, SCRIPT, MUSIC & CAPTIONS */}
      {activeTab === 'voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-5">
            {/* Script Editor */}
            <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#F1F3F8]">Script & Captions Text</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => scriptImportInput.current?.click()}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#191C26] hover:bg-[#232838] text-xs font-medium text-slate-200"
                  >
                    Import .TXT
                  </button>
                  {project.captions.length > 0 && (
                    <button
                      type="button"
                      onClick={handleDownloadSrt}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#191C26] hover:bg-[#232838] text-xs font-medium text-blue-400 flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export .SRT
                    </button>
                  )}
                  <input
                    ref={scriptImportInput}
                    type="file"
                    accept=".txt,text/plain"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImportScriptTxt(file);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              <textarea
                rows={5}
                value={project.scriptText}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    scriptText: e.target.value,
                    updatedAt: new Date().toISOString(),
                  }))
                }
                placeholder="Write or paste your narration script here. Sentences automatically sync into timed captions..."
                aria-label="Video script"
                className="w-full rounded-xl bg-[#0F1117] border border-[#262A38] p-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />

              {/* Optional AI Voiceover (Transparent about Gemini API usage) */}
              <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-200">Optional AI Voiceover (Gemini TTS)</div>
                    <div className="text-[11px] text-slate-400">
                      Uses configured Gemini speech service; requires active server API key.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={ttsVoice}
                      onChange={(e) => setTtsVoice(e.target.value)}
                      aria-label="AI Voice preset"
                      className="min-h-[38px] px-2.5 rounded-lg bg-[#191C26] border border-[#2B3042] text-xs text-white"
                    >
                      <option value="Kore">Kore (Clear)</option>
                      <option value="Puck">Puck (Energetic)</option>
                      <option value="Charon">Charon (Deep)</option>
                      <option value="Fenrir">Fenrir (Crisp)</option>
                      <option value="Zephyr">Zephyr (Warm)</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleGenerateTts}
                      disabled={generatingTts || !project.scriptText.trim()}
                      className="min-h-[38px] px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white"
                    >
                      {generatingTts ? 'Synthesizing...' : 'Generate Voice'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Background Music */}
            <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#F1F3F8] flex items-center gap-2">
                  <Music className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  Background Music & Beat Track
                </h2>
                <button
                  type="button"
                  onClick={() => audioUploadInput.current?.click()}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#191C26] hover:bg-[#232838] text-xs font-medium text-white"
                >
                  Upload Audio
                </button>
                <input
                  ref={audioUploadInput}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    handleAddAssets(e.target.files, 'music');
                    e.target.value = '';
                  }}
                />
              </div>

              {musicAsset ? (
                <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-white truncate">{musicAsset.name}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveAsset(musicAsset.id)}
                      className="text-slate-400 hover:text-red-400"
                    >
                      Remove
                    </button>
                  </div>
                  <audio src={musicAsset.url} controls className="w-full h-9" />
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {samples
                    .filter((s) => s.kind === 'audio')
                    .map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleSampleInProject(s, false)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0F1117] hover:border-blue-500 border border-[#262A38] text-xs text-slate-200"
                      >
                        + Attach {s.name}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <VoiceRecorder
              onVoiceReady={(asset) => {
                onUpdateProject((prev) => ({
                  ...prev,
                  assets: [...prev.assets.filter((a) => a.source !== 'recording'), asset],
                  updatedAt: new Date().toISOString(),
                }));
              }}
            />

            {voiceError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-300" role="alert">
                {voiceError}
              </div>
            )}

            {voiceAsset && (
              <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">{voiceAsset.name}</div>
                    <div className="text-xs font-mono text-slate-400 tabular-nums">
                      {formatTimecode(voiceAsset.duration)} · {formatFileSize(voiceAsset.sizeBytes || 0)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleTranscribeVoice}
                    disabled={transcribing}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#191C26] hover:bg-[#232838] border border-[#2B3042] text-xs font-medium text-blue-400 flex items-center gap-1.5"
                  >
                    <AudioLines className="w-3.5 h-3.5" />
                    {transcribing ? 'Transcribing...' : 'Transcribe to Script'}
                  </button>
                </div>
                <audio src={voiceAsset.url} controls className="w-full h-9" />
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveTab('assemble')}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2"
              >
                Continue to AI Auto-Edit
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: AI AUTOMATIC EDITING ASSEMBLY */}
      {activeTab === 'assemble' && (
        <div className="max-w-3xl mx-auto rounded-2xl bg-[#12141B] border border-[#262A38] p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-xl font-bold text-[#F1F3F8]">AI Automatic Video Assembly</h2>
            <p className="text-sm text-slate-400 mt-1">
              Choose pacing intensity, output format, and duration. You can customize every cut afterward on the manual timeline.
            </p>
          </div>

          {/* Intensity Presets */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-300">Editing Intensity</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { id: 'light', title: 'Light', desc: 'Longer holds, gentle dissolves, minimal zooms' },
                  { id: 'balanced', title: 'Balanced', desc: 'Matches reference rhythm and beat cuts' },
                  { id: 'dynamic', title: 'Dynamic', desc: 'Faster cuts, punch zooms, speed ramps, B-roll' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      intensity: preset.id as EditingIntensity,
                    }))
                  }
                  className={`p-4 rounded-xl border text-left transition-colors ${
                    project.intensity === preset.id
                      ? 'bg-blue-600/15 border-blue-500 text-white'
                      : 'bg-[#0F1117] border-[#262A38] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="text-sm font-semibold">{preset.title}</div>
                  <div className="text-xs text-slate-400 mt-1">{preset.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Format & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs text-slate-400">Aspect Ratio</span>
              <select
                value={project.aspectRatio}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    aspectRatio: e.target.value as AspectRatio,
                  }))
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0F1117] border border-[#262A38] text-sm text-white"
              >
                <option value="16:9">16:9 (Landscape)</option>
                <option value="9:16">9:16 (Reels / Shorts)</option>
                <option value="1:1">1:1 (Square)</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs text-slate-400">Target Resolution</span>
              <select
                value={project.resolution}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    resolution: e.target.value as ExportResolution,
                  }))
                }
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0F1117] border border-[#262A38] text-sm text-white"
              >
                <option value="4k">4K Ultra HD</option>
                <option value="2k">2K QHD</option>
                <option value="1080p">1080p Full HD</option>
                <option value="720p">720p HD</option>
                <option value="480p">480p Fast Draft</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Target Duration</span>
                <span className="font-mono text-white tabular-nums">{targetDuration}s</span>
              </div>
              <input
                type="range"
                min={6}
                max={45}
                value={targetDuration}
                onChange={(e) => setTargetDuration(Number(e.target.value))}
                className="w-full studio-slider mt-3"
              />
            </label>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoTrimSilences}
              onChange={(e) => setAutoTrimSilences(e.target.checked)}
              className="accent-blue-600"
            />
            <span>Auto-trim silent dead-air gaps between cuts for tighter pacing</span>
          </label>

          {assembleError && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-300" role="alert">
              {assembleError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#262A38]">
            <button
              type="button"
              onClick={onOpenTimelineEditor}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#191C26] hover:bg-[#232838] text-sm font-medium text-slate-200 flex items-center gap-2"
            >
              <Layers className="w-4 h-4" />
              Open Manual Timeline Directly
            </button>

            <button
              type="button"
              onClick={handleAssembleEdit}
              disabled={assembling}
              title="रेफरेंस स्टाइल, अपनी फुटेज और स्क्रिप्ट से तुरंत टाइमलाइन बनाएं"
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white flex items-center gap-2"
            >
              {assembling ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Building Editable Timeline...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate AI Edit
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
