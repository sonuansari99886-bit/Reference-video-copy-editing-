import { useState } from 'react';
import {
  AudioLines,
  Check,
  FileAudio,
  Layers,
  Loader2,
  Mic,
  Music,
  Play,
  Plus,
  Sparkles,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import type { AudioCleanupConfig, MediaAsset, Project } from '../engine/types';
import { DEFAULT_COLOR_GRADE, DEFAULT_MASK } from '../engine/presets';
import { generateAiVoiceover, transcribeAudioAsset, uploadMediaFile } from '../utils/api';
import { chunkedUploadManager } from '../utils/chunkedUpload';
import { VoiceRecorder } from './VoiceRecorder';

interface AudioStudioProps {
  project: Project;
  sampleAssets: MediaAsset[];
  onUpdateProject: (updatedProject: Project) => void;
  onOpenEditor: () => void;
}

const BUILTIN_SFX = [
  { id: 'sfx-whoosh', name: 'Cinematic Whoosh Transition', kind: 'whoosh' as const, duration: 1.4 },
  { id: 'sfx-impact', name: 'Documentary Bass Impact', kind: 'impact' as const, duration: 1.8 },
  { id: 'sfx-pop', name: 'Crisp UI Caption Pop', kind: 'pop' as const, duration: 0.4 },
  { id: 'sfx-beat', name: 'Lo-Fi Pulse Groove (4s)', kind: 'beat' as const, duration: 4.0 },
];

function synthesizeWavBlob(kind: 'whoosh' | 'impact' | 'pop' | 'beat', durationSec: number): Blob {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    if (kind === 'whoosh') {
      const env = Math.sin((t / durationSec) * Math.PI);
      const noise = Math.sin(t * 240 + Math.sin(t * 50) * 6) * 0.5 + (Math.random() - 0.5) * 0.4;
      sample = noise * env * 0.65;
    } else if (kind === 'impact') {
      const freq = 140 * Math.exp(-t * 2.5) + 42;
      const env = Math.exp(-t * 2.2);
      sample = Math.sin(2 * Math.PI * freq * t) * env * 0.85;
    } else if (kind === 'pop') {
      const freq = 420 + (1 - t / durationSec) * 480;
      const env = Math.exp(-t * 14);
      sample = Math.sin(2 * Math.PI * freq * t) * env * 0.75;
    } else {
      const beatPhase = (t * 2) % 1; // 120 BPM
      const kick = Math.exp(-beatPhase * 12) * Math.sin(2 * Math.PI * (110 * Math.exp(-beatPhase * 6) + 45) * beatPhase);
      const pad = 0.25 * Math.sin(2 * Math.PI * 220 * t) + 0.15 * Math.sin(2 * Math.PI * 330 * t);
      sample = kick * 0.6 + pad;
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped * 32767, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export function AudioStudio({
  project,
  sampleAssets,
  onUpdateProject,
  onOpenEditor,
}: AudioStudioProps) {
  const [ttsText, setTtsText] = useState(
    project.scriptText || 'Every frame tells a deeper story when sound and rhythm align.',
  );
  const [ttsVoice, setTtsVoice] = useState('Kore');
  const [generatingTts, setGeneratingTts] = useState(false);
  const [transcribingId, setTranscribingId] = useState<string | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [attachingSfxId, setAttachingSfxId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const audioAssets = [
    ...project.assets.filter((a) => a.kind === 'audio'),
    ...sampleAssets.filter((a) => a.kind === 'audio' && !project.assets.some((p) => p.id === a.id)),
  ];
  const voiceClips = project.clips.filter((c) => c.trackId === 'track-voice');
  const musicClips = project.clips.filter((c) => c.trackId === 'track-music');

  const activeCleanup: AudioCleanupConfig = voiceClips[0]?.audioCleanup || {
    noiseReduction: false,
    voiceEnhance: false,
    highpass: false,
  };

  const attachAudioAssetToTrack = (asset: MediaAsset, trackId: 'track-voice' | 'track-music') => {
    const startTime = Math.max(
      0,
      ...project.clips.filter((c) => c.trackId === trackId).map((c) => c.startTime + c.duration),
    );
    const clip = {
      id: `clip-aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      assetId: asset.id,
      trackId,
      name: asset.name,
      startTime: Number(startTime.toFixed(2)),
      duration: Math.max(1, Math.min(20, asset.duration || 5)),
      sourceStart: 0,
      speed: 1,
      speedRamp: 'uniform' as const,
      volume: trackId === 'track-voice' ? 1.0 : 0.45,
      fadeIn: 0.25,
      fadeOut: 0.4,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      audioCleanup: { ...activeCleanup },
      keyframes: [],
      transitionIn: 'none' as const,
      transitionInDuration: 0,
      transitionOut: 'none' as const,
      transitionOutDuration: 0,
      colorGrade: { ...DEFAULT_COLOR_GRADE },
      mask: { ...DEFAULT_MASK },
    };

    const nextAssets = project.assets.some((a) => a.id === asset.id)
      ? project.assets
      : [asset, ...project.assets];

    onUpdateProject({
      ...project,
      assets: nextAssets,
      clips: [...project.clips, clip],
      updatedAt: new Date().toISOString(),
    });
    setBanner(`Added "${asset.name}" to ${trackId === 'track-voice' ? 'A1 Voiceover' : 'A2 Music & SFX'}.`);
    setTimeout(() => setBanner(null), 3500);
  };

  const handleUploadAudio = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploadingAudio(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const asset = await chunkedUploadManager.enqueueAndUpload(file, 'upload');
        attachAudioAssetToTrack(asset, 'track-music');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audio upload failed.');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleGenerateTts = async () => {
    if (!ttsText.trim()) return;
    setGeneratingTts(true);
    setError(null);
    try {
      const asset = await generateAiVoiceover({ text: ttsText.trim(), voice: ttsVoice });
      attachAudioAssetToTrack(asset, 'track-voice');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Voiceover unavailable.');
    } finally {
      setGeneratingTts(false);
    }
  };

  const handleTranscribe = async (asset: MediaAsset) => {
    setTranscribingId(asset.id);
    setError(null);
    try {
      const transcript = await transcribeAudioAsset(asset.url);
      setTtsText(transcript);
      onUpdateProject({
        ...project,
        scriptText: transcript,
        updatedAt: new Date().toISOString(),
      });
      setBanner('Transcribed speech into project script.');
      setTimeout(() => setBanner(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transcription unavailable.');
    } finally {
      setTranscribingId(null);
    }
  };

  const handlePlayOrAttachSfx = async (
    sfx: (typeof BUILTIN_SFX)[number],
    attach: boolean,
  ) => {
    const blob = synthesizeWavBlob(sfx.kind, sfx.duration);
    if (!attach) {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      audio.play().catch(() => undefined);
      return;
    }
    setAttachingSfxId(sfx.id);
    try {
      const asset = await uploadMediaFile(blob, `${sfx.name}.wav`, 'generated');
      attachAudioAssetToTrack(asset, 'track-music');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not attach generated SFX.');
    } finally {
      setAttachingSfxId(null);
    }
  };

  const updateVoiceCleanup = (patch: Partial<AudioCleanupConfig>) => {
    const nextCfg = { ...activeCleanup, ...patch };
    onUpdateProject({
      ...project,
      clips: project.clips.map((c) =>
        c.trackId === 'track-voice'
          ? { ...c, audioCleanup: { ...(c.audioCleanup || activeCleanup), ...nextCfg } }
          : c,
      ),
      updatedAt: new Date().toISOString(),
    });
  };

  const setTrackVolume = (trackId: 'track-voice' | 'track-music', vol: number) => {
    onUpdateProject({
      ...project,
      clips: project.clips.map((c) => (c.trackId === trackId ? { ...c, volume: vol } : c)),
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-24 md:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold rc-text">Voice, Audio &amp; Music Studio</h1>
          <p className="text-sm rc-text-muted mt-1">
            Record voiceover, clean background noise, generate AI narration, add SFX beats, and balance audio tracks.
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
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-500 font-medium flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Recorder, AI TTS & Track Mixing */}
        <div className="lg:col-span-6 space-y-5">
          <VoiceRecorder onVoiceReady={(asset) => attachAudioAssetToTrack(asset, 'track-voice')} />

          {/* Audio Cleanup & Track Mix */}
          <div className="rc-surface rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-semibold rc-text flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-blue-500" />
              Voice Cleanup &amp; Multi-Track Mix
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  ['noiseReduction', 'Noise Reduction'],
                  ['voiceEnhance', 'Vocal Clarity EQ'],
                  ['highpass', 'Highpass Filter'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="rc-elevated rounded-xl p-3 flex items-center justify-between gap-2 text-xs cursor-pointer"
                >
                  <span className="font-medium rc-text">{label}</span>
                  <input
                    type="checkbox"
                    checked={activeCleanup[key]}
                    onChange={(e) => updateVoiceCleanup({ [key]: e.target.checked })}
                    className="accent-blue-600"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <label className="block space-y-1.5">
                <span className="text-xs rc-text-muted flex items-center justify-between">
                  <span className="flex items-center gap-1"><Mic className="w-3.5 h-3.5" /> A1 Voiceover Level</span>
                  <span className="font-mono">{Math.round((voiceClips[0]?.volume ?? 1) * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={voiceClips[0]?.volume ?? 1}
                  onChange={(e) => setTrackVolume('track-voice', Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs rc-text-muted flex items-center justify-between">
                  <span className="flex items-center gap-1"><Music className="w-3.5 h-3.5" /> A2 Music / SFX Level</span>
                  <span className="font-mono">{Math.round((musicClips[0]?.volume ?? 0.45) * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={musicClips[0]?.volume ?? 0.45}
                  onChange={(e) => setTrackVolume('track-music', Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </label>
            </div>
          </div>

          {/* AI Narration (TTS) */}
          <div className="rc-surface rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold rc-text flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-500" />
              AI Script-to-Speech Narration
            </h2>
            <textarea
              rows={3}
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              placeholder="Enter Hindi or English voiceover script..."
              className="w-full p-3 rounded-xl rc-input text-xs leading-relaxed"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl rc-input text-xs"
              >
                <option value="Kore">Kore (Balanced Studio)</option>
                <option value="Charon">Charon (Deep Documentary)</option>
                <option value="Aoede">Aoede (Warm Storytelling)</option>
                <option value="Puck">Puck (Energetic Reel)</option>
              </select>
              <button
                type="button"
                disabled={generatingTts || !ttsText.trim()}
                onClick={handleGenerateTts}
                className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                {generatingTts ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
                {generatingTts ? 'Generating...' : 'Generate AI Voiceover'}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Upload Audio, SFX Generator & Audio Asset Pool */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rc-surface rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold rc-text flex items-center gap-2">
                <AudioLines className="w-4 h-4 text-blue-500" />
                Built-In Sound Effects &amp; Beat Pads
              </h2>
              <label className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                {uploadingAudio ? 'Uploading...' : 'Upload MP3 / WAV'}
                <input
                  type="file"
                  multiple
                  accept="audio/*"
                  className="sr-only"
                  onChange={(e) => handleUploadAudio(e.target.files)}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BUILTIN_SFX.map((sfx) => (
                <div key={sfx.id} className="rc-elevated rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold rc-text">{sfx.name}</span>
                    <span className="text-[11px] font-mono rc-text-muted">{sfx.duration}s</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePlayOrAttachSfx(sfx, false)}
                      className="min-h-[34px] px-2.5 rounded-lg rc-btn-secondary text-xs flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" /> Audition
                    </button>
                    <button
                      type="button"
                      disabled={attachingSfxId === sfx.id}
                      onClick={() => handlePlayOrAttachSfx(sfx, true)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white flex items-center gap-1 disabled:opacity-50"
                    >
                      <Plus className="w-3 h-3" />
                      {attachingSfxId === sfx.id ? 'Adding...' : 'Add to A2 Track'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rc-surface rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold rc-text flex items-center gap-2">
              <FileAudio className="w-4 h-4 text-blue-500" />
              Project Audio &amp; Beat Markers ({audioAssets.length})
            </h2>
            {audioAssets.length === 0 ? (
              <p className="text-xs rc-text-muted py-4">
                Record a voiceover or upload an audio track above to see detected beat markers and transcribe speech.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {audioAssets.map((asset) => (
                  <div key={asset.id} className="rc-elevated rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold rc-text truncate">{asset.name}</span>
                      <span className="text-[11px] font-mono rc-text-muted shrink-0">
                        {asset.duration.toFixed(1)}s · {asset.beats?.length || 0} beats
                      </span>
                    </div>
                    <audio src={asset.url} controls className="w-full h-8" />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => attachAudioAssetToTrack(asset, 'track-voice')}
                        className="px-2.5 py-1 rounded-lg rc-btn-secondary text-[11px] font-medium"
                      >
                        + A1 Voiceover
                      </button>
                      <button
                        type="button"
                        onClick={() => attachAudioAssetToTrack(asset, 'track-music')}
                        className="px-2.5 py-1 rounded-lg rc-btn-secondary text-[11px] font-medium"
                      >
                        + A2 Music
                      </button>
                      <button
                        type="button"
                        disabled={transcribingId === asset.id}
                        onClick={() => handleTranscribe(asset)}
                        className="px-2.5 py-1 rounded-lg bg-blue-600/15 text-blue-500 border border-blue-500/30 text-[11px] font-medium"
                      >
                        {transcribingId === asset.id ? 'Transcribing...' : 'Transcribe Speech'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
