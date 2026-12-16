import { useState } from 'react';
import { Check, Loader2, Moon, Server, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import type { AspectRatio, ExportFps, ExportResolution, StudioSettings } from '../engine/types';
import {
  clearServerTempCache,
  fetchCapabilities,
  getApiBaseUrl,
  isStandaloneCapacitorWithoutBackend,
  setApiBaseUrl,
  type ServerCapabilities,
} from '../utils/api';

interface SettingsViewProps {
  settings: StudioSettings;
  capabilities: ServerCapabilities | null;
  onSaveSettings: (settings: StudioSettings) => void;
  onResetAllProjects: () => void;
  onBackendChanged?: () => void;
}

export function SettingsView({
  settings,
  capabilities,
  onSaveSettings,
  onResetAllProjects,
  onBackendChanged,
}: SettingsViewProps) {
  const [cacheCleared, setCacheCleared] = useState(false);
  const [backendUrlInput, setBackendUrlInput] = useState<string>(() => getApiBaseUrl());
  const [testingBackend, setTestingBackend] = useState(false);
  const [backendStatus, setBackendStatus] = useState<{
    kind: 'ok' | 'error' | 'info';
    text: string;
  } | null>(null);

  const handleClearTemp = async () => {
    await clearServerTempCache().catch(() => undefined);
    setCacheCleared(true);
    setTimeout(() => setCacheCleared(false), 3000);
  };

  const handleSaveAndTestBackend = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextUrl = backendUrlInput.trim().replace(/\/+$/, '');
    if (nextUrl && !/^https?:\/\//i.test(nextUrl)) {
      setBackendStatus({
        kind: 'error',
        text: 'Enter a valid URL starting with https:// or http:// (or leave empty for on-device mode).',
      });
      return;
    }

    setApiBaseUrl(nextUrl);
    setBackendUrlInput(getApiBaseUrl());

    if (!nextUrl && isStandaloneCapacitorWithoutBackend()) {
      setBackendStatus({
        kind: 'info',
        text: 'Switched to standalone On-Device Mode using bundled sample clips.',
      });
      onBackendChanged?.();
      return;
    }

    setTestingBackend(true);
    setBackendStatus(null);
    try {
      const caps = await fetchCapabilities();
      onBackendChanged?.();
      setBackendStatus({
        kind: 'ok',
        text: `Connected (${caps.ffmpegAvailable ? 'FFmpeg Ready' : 'No FFmpeg'}${
          caps.geminiConfigured ? ' · Gemini Active' : ''
        }).`,
      });
    } catch (err) {
      onBackendChanged?.();
      setBackendStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to reach backend /api/health endpoint.',
      });
    } finally {
      setTestingBackend(false);
    }
  };

  const handleResetBackend = () => {
    setApiBaseUrl('');
    setBackendUrlInput(getApiBaseUrl());
    setBackendStatus({
      kind: 'info',
      text: 'Cleared custom server URL.',
    });
    onBackendChanged?.();
  };

  const isOfflineMode =
    isStandaloneCapacitorWithoutBackend() || (capabilities !== null && !capabilities.ok);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-24 md:pb-12">
      <div>
        <h1 className="text-2xl font-bold rc-text">Studio Settings</h1>
        <p className="text-sm rc-text-muted mt-1">
          Configure appearance theme, default export resolution (up to 4K), backend server URL, and temporary storage cleanup.
        </p>
      </div>

      {/* Theme Appearance */}
      <section className="rounded-2xl rc-surface p-5 space-y-3">
        <h2 className="text-base font-semibold rc-text">Appearance Theme</h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onSaveSettings({ ...settings, theme: 'dark' })}
            className={`min-h-[48px] px-4 py-3 rounded-xl border flex items-center justify-center gap-2 text-sm font-semibold transition-colors ${
              settings.theme === 'dark'
                ? 'bg-blue-600 text-white border-blue-500'
                : 'rc-elevated rc-text'
            }`}
          >
            <Moon className="w-4 h-4" /> Dark Studio
          </button>
          <button
            type="button"
            onClick={() => onSaveSettings({ ...settings, theme: 'light' })}
            className={`min-h-[48px] px-4 py-3 rounded-xl border flex items-center justify-center gap-2 text-sm font-semibold transition-colors ${
              settings.theme === 'light'
                ? 'bg-blue-600 text-white border-blue-500'
                : 'rc-elevated rc-text'
            }`}
          >
            <Sun className="w-4 h-4" /> Light Daylight
          </button>
        </div>
      </section>

      {/* Export Defaults */}
      <section className="rounded-2xl rc-surface p-5 space-y-4">
        <h2 className="text-base font-semibold rc-text">Default Project &amp; Export Settings</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs rc-text-muted">Default Resolution</span>
            <select
              value={settings.defaultResolution}
              onChange={(e) =>
                onSaveSettings({ ...settings, defaultResolution: e.target.value as ExportResolution })
              }
              className="w-full min-h-[42px] px-3 rounded-xl rc-input text-sm"
            >
              <option value="480p">480p SD</option>
              <option value="720p">720p HD</option>
              <option value="1080p">1080p Full HD</option>
              <option value="2k">2K QHD</option>
              <option value="4k">4K Ultra HD</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs rc-text-muted">Default Frame Rate</span>
            <select
              value={settings.defaultFps}
              onChange={(e) =>
                onSaveSettings({ ...settings, defaultFps: Number(e.target.value) as ExportFps })
              }
              className="w-full min-h-[42px] px-3 rounded-xl rc-input text-sm"
            >
              <option value={24}>24 FPS</option>
              <option value={30}>30 FPS</option>
              <option value={60}>60 FPS</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs rc-text-muted">Default Aspect Ratio</span>
            <select
              value={settings.defaultAspectRatio}
              onChange={(e) =>
                onSaveSettings({ ...settings, defaultAspectRatio: e.target.value as AspectRatio })
              }
              className="w-full min-h-[42px] px-3 rounded-xl rc-input text-sm"
            >
              <option value="16:9">16:9 Landscape</option>
              <option value="9:16">9:16 Vertical</option>
              <option value="1:1">1:1 Square</option>
            </select>
          </label>
        </div>
      </section>

      {/* Backend Server Connection */}
      <section className="rounded-2xl rc-surface p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Server className="w-5 h-5 text-blue-500" aria-hidden="true" />
          <h2 className="text-base font-semibold rc-text">Backend Server Connection</h2>
        </div>

        <p className="text-xs rc-text-secondary leading-relaxed">
          In the browser, ReferenceCut AI connects to its same-origin Express server automatically. Inside the Android APK, leave blank for On-Device Mode or enter your deployed HTTPS backend URL for 4K FFmpeg export, chunked uploads, and Gemini AI services.
        </p>

        <form onSubmit={handleSaveAndTestBackend} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={backendUrlInput}
            onChange={(e) => setBackendUrlInput(e.target.value)}
            placeholder="https://your-referencecut-server.example.com"
            aria-label="Backend Server URL"
            className="flex-1 min-w-0 min-h-[42px] px-3.5 rounded-xl rc-input text-sm"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={testingBackend}
              className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              {testingBackend ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Save &amp; Test Connection
            </button>
            {backendUrlInput && (
              <button
                type="button"
                onClick={handleResetBackend}
                className="min-h-[42px] px-3 rounded-xl rc-btn-secondary text-xs font-medium"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        {backendStatus && (
          <div
            className={`rounded-xl border p-3 text-xs ${
              backendStatus.kind === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                : backendStatus.kind === 'error'
                  ? 'bg-red-500/10 border-red-500/30 text-red-400'
                  : 'bg-blue-500/10 border-blue-500/30 text-blue-400'
            }`}
          >
            {backendStatus.text}
          </div>
        )}
      </section>

      {/* Processing & Privacy Disclosure */}
      <section className="rounded-2xl rc-surface p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-blue-500" aria-hidden="true" />
          <h2 className="text-base font-semibold rc-text">Processing &amp; Storage Diagnostics</h2>
        </div>

        <div className="rounded-xl rc-elevated p-4 space-y-2 text-xs">
          <div className="flex justify-between gap-4">
            <span className="rc-text-muted">FFmpeg / FFprobe Video Engine</span>
            <span className={capabilities?.ffmpegAvailable ? 'text-emerald-500 font-medium' : 'text-amber-400'}>
              {capabilities === null
                ? 'Checking...'
                : capabilities.ffmpegAvailable
                  ? 'Available (4K MP4/MOV)'
                  : isOfflineMode
                    ? 'Not Connected (On-Device Mode)'
                    : 'Unavailable on Server'}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="rc-text-muted">Gemini Multimodal &amp; Chat Engine</span>
            <span className={capabilities?.geminiConfigured ? 'text-emerald-500 font-medium' : 'text-amber-400'}>
              {capabilities?.geminiConfigured
                ? 'Configured on Server'
                : 'Local Heuristic Planner Active'}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="rc-text-muted">Resumable Chunked Uploads</span>
            <span className="text-emerald-500 font-medium">Enabled</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleClearTemp}
            className="min-h-[42px] px-4 rounded-xl rc-btn-secondary text-xs font-medium flex items-center gap-2"
          >
            {cacheCleared ? <Check className="w-4 h-4 text-emerald-500" /> : <Trash2 className="w-4 h-4" />}
            {cacheCleared ? 'Temporary Media Cleared' : 'Clear Server Temporary Files'}
          </button>

          <button
            type="button"
            onClick={onResetAllProjects}
            className="min-h-[42px] px-4 rounded-xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-xs font-medium text-red-400"
          >
            Reset Local Projects to Demo Seed
          </button>
        </div>
      </section>
    </div>
  );
}
