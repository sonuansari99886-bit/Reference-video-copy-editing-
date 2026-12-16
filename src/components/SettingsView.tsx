import { useState } from 'react';
import { Check, ShieldCheck, Trash2 } from 'lucide-react';
import type { AspectRatio, ExportFps, ExportResolution, StudioSettings } from '../engine/types';
import { clearServerTempCache, type ServerCapabilities } from '../utils/api';

interface SettingsViewProps {
  settings: StudioSettings;
  capabilities: ServerCapabilities | null;
  onSaveSettings: (settings: StudioSettings) => void;
  onResetAllProjects: () => void;
}

export function SettingsView({
  settings,
  capabilities,
  onSaveSettings,
  onResetAllProjects,
}: SettingsViewProps) {
  const [cacheCleared, setCacheCleared] = useState(false);

  const handleClearTemp = async () => {
    await clearServerTempCache().catch(() => undefined);
    setCacheCleared(true);
    setTimeout(() => setCacheCleared(false), 3000);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-24 md:pb-12">
      <div>
        <h1 className="text-2xl font-bold text-[#F1F3F8]">Studio Settings</h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure default export settings, privacy preferences, and temporary media cleanup.
        </p>
      </div>

      {/* Export Defaults */}
      <section className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-4">
        <h2 className="text-base font-semibold text-[#F1F3F8]">Default Project & Export Settings</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-slate-400">Default Resolution</span>
            <select
              value={settings.defaultResolution}
              onChange={(e) =>
                onSaveSettings({ ...settings, defaultResolution: e.target.value as ExportResolution })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#0F1117] border border-[#262A38] text-sm text-white"
            >
              <option value="480p">480p</option>
              <option value="720p">720p</option>
              <option value="1080p">1080p</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs text-slate-400">Default Frame Rate</span>
            <select
              value={settings.defaultFps}
              onChange={(e) =>
                onSaveSettings({ ...settings, defaultFps: Number(e.target.value) as ExportFps })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#0F1117] border border-[#262A38] text-sm text-white"
            >
              <option value={24}>24 FPS</option>
              <option value={30}>30 FPS</option>
              <option value={60}>60 FPS</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs text-slate-400">Default Aspect Ratio</span>
            <select
              value={settings.defaultAspectRatio}
              onChange={(e) =>
                onSaveSettings({ ...settings, defaultAspectRatio: e.target.value as AspectRatio })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#0F1117] border border-[#262A38] text-sm text-white"
            >
              <option value="16:9">16:9 Landscape</option>
              <option value="9:16">9:16 Vertical</option>
              <option value="1:1">1:1 Square</option>
            </select>
          </label>
        </div>
      </section>

      {/* Processing & Privacy Disclosure */}
      <section className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-blue-400" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#F1F3F8]">Processing & Privacy Disclosure</h2>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          ReferenceCut AI keeps all project timelines in your browser&apos;s local storage and renders MP4 exports without watermarks or subscription locks. Video frame analysis, speech transcription, and optional AI voiceover are sent to the configured server only when you trigger those features.
        </p>

        <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">FFmpeg / FFprobe Video Engine</span>
            <span className="text-emerald-400 font-medium">
              {capabilities?.ffmpegAvailable ? 'Available' : 'Checking...'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Gemini Multimodal & Speech Service</span>
            <span className={capabilities?.geminiConfigured ? 'text-emerald-400 font-medium' : 'text-amber-300'}>
              {capabilities?.geminiConfigured ? 'Configured on Server' : 'Not Configured (Local FFprobe Fallback Active)'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Free Stock Search (Pexels / Pixabay)</span>
            <span className="text-slate-300">
              {capabilities?.pexelsConfigured || capabilities?.pixabayConfigured
                ? 'API Key Configured'
                : 'Manual Uploads Only (No Server Key)'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleClearTemp}
            className="min-h-[42px] px-4 rounded-xl bg-[#191C26] hover:bg-[#232838] border border-[#2B3042] text-xs font-medium text-slate-200 flex items-center gap-2"
          >
            {cacheCleared ? <Check className="w-4 h-4 text-emerald-400" /> : <Trash2 className="w-4 h-4" />}
            {cacheCleared ? 'Temporary Media Cleared' : 'Clear Server Temporary Files'}
          </button>

          <button
            type="button"
            onClick={onResetAllProjects}
            className="min-h-[42px] px-4 rounded-xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-xs font-medium text-red-300"
          >
            Reset Local Projects to Demo Seed
          </button>
        </div>
      </section>
    </div>
  );
}
