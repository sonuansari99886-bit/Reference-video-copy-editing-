import { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, Loader2, Share2, X, AlertCircle } from 'lucide-react';
import type {
  AspectRatio,
  ExportFormat,
  ExportFps,
  ExportResolution,
  ExportSettings,
  Project,
  RenderJobStatus,
} from '../engine/types';
import {
  estimateExportFileSizeBytes,
  exportToSrt,
  formatFileSize,
  formatTimecode,
  getProjectDuration,
  getResolutionDimensions,
} from '../engine/timelineMath';
import { cancelExportRender, getExportStatus, startExportRender } from '../utils/api';

interface ExportModalProps {
  project: Project;
  onClose: () => void;
}

export function ExportModal({ project, onClose }: ExportModalProps) {
  const [settings, setSettings] = useState<ExportSettings>({
    resolution: project.resolution || '1080p',
    fps: project.fps || 30,
    aspectRatio: project.aspectRatio || '16:9',
    format: 'mp4',
    customWidth: project.customWidth || 1920,
    customHeight: project.customHeight || 1080,
    includeCaptions: true,
  });

  const [job, setJob] = useState<RenderJobStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const duration = Math.max(2, getProjectDuration(project.clips, project.captions));
  const dims = getResolutionDimensions(
    settings.resolution,
    settings.aspectRatio,
    settings.customWidth,
    settings.customHeight,
  );
  const estBytes = estimateExportFileSizeBytes(
    duration,
    settings.resolution,
    settings.fps,
    settings.format,
  );

  useEffect(() => {
    if (!job || (job.status !== 'rendering' && job.status !== 'verifying' && job.status !== 'queued')) {
      return;
    }

    const interval = window.setInterval(async () => {
      try {
        const updated = await getExportStatus(job.jobId);
        setJob(updated);
        if (updated.status === 'failed') {
          setError(updated.error || 'Video rendering failed.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Lost connection to render worker.');
      }
    }, 650);

    return () => window.clearInterval(interval);
  }, [job]);

  const handleStartExport = async () => {
    setError(null);
    try {
      const res = await startExportRender(project, settings);
      setJob(res.status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start export.');
    }
  };

  const handleCancel = async () => {
    if (!job) return;
    try {
      const updated = await cancelExportRender(job.jobId);
      setJob(updated);
    } catch {
      onClose();
    }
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

  const handleShare = async () => {
    if (!job?.outputUrl || !navigator.share) return;
    try {
      await navigator.share({
        title: project.name,
        text: `Exported ${project.name} (${dims.width}x${dims.height})`,
        url: job.outputUrl.startsWith('http')
          ? job.outputUrl
          : window.location.origin + job.outputUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const isRendering = job && (job.status === 'rendering' || job.status === 'verifying' || job.status === 'queued');
  const isCompleted = job && job.status === 'completed';
  const ext = settings.format === 'mov' ? 'mov' : 'mp4';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-xl rounded-2xl rc-surface p-6 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between border-b rc-divider pb-4">
          <div>
            <h2 id="export-modal-title" className="text-lg font-bold rc-text">
              {isCompleted
                ? 'Export Verified & Complete'
                : isRendering
                  ? `Rendering ${ext.toUpperCase()} Video`
                  : 'Export Settings'}
            </h2>
            <p className="text-xs rc-text-muted mt-0.5">
              MP4 &amp; MOV · 480p up to 4K Ultra HD · Zero watermarks
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl rc-text-muted hover:rc-text"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SETTINGS VIEW */}
        {!isRendering && !isCompleted && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs rc-text-muted">Resolution</span>
                <select
                  value={settings.resolution}
                  onChange={(e) => setSettings({ ...settings, resolution: e.target.value as ExportResolution })}
                  className="w-full min-h-[42px] px-3 rounded-xl rc-input text-xs font-medium"
                >
                  <option value="480p">480p SD</option>
                  <option value="720p">720p HD</option>
                  <option value="1080p">1080p Full HD</option>
                  <option value="2k">2K QHD (1440p)</option>
                  <option value="4k">4K UHD (2160p)</option>
                  <option value="custom">Custom Size</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs rc-text-muted">Frame Rate</span>
                <select
                  value={settings.fps}
                  onChange={(e) => setSettings({ ...settings, fps: Number(e.target.value) as ExportFps })}
                  className="w-full min-h-[42px] px-3 rounded-xl rc-input text-xs font-medium"
                >
                  <option value={24}>24 FPS</option>
                  <option value={30}>30 FPS</option>
                  <option value={60}>60 FPS</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs rc-text-muted">Aspect Ratio</span>
                <select
                  value={settings.aspectRatio}
                  onChange={(e) => setSettings({ ...settings, aspectRatio: e.target.value as AspectRatio })}
                  className="w-full min-h-[42px] px-3 rounded-xl rc-input text-xs font-medium"
                >
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                  <option value="1:1">1:1</option>
                  <option value="custom">Custom</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs rc-text-muted">Format</span>
                <select
                  value={settings.format}
                  onChange={(e) => setSettings({ ...settings, format: e.target.value as ExportFormat })}
                  className="w-full min-h-[42px] px-3 rounded-xl rc-input text-xs font-medium"
                >
                  <option value="mp4">MP4 (H.264)</option>
                  <option value="mov">MOV (QuickTime)</option>
                </select>
              </label>
            </div>

            {(settings.resolution === 'custom' || settings.aspectRatio === 'custom') && (
              <div className="grid grid-cols-2 gap-3 rc-elevated rounded-xl p-3">
                <label className="block space-y-1">
                  <span className="text-xs rc-text-muted">Custom Width (px)</span>
                  <input
                    type="number"
                    min={320}
                    max={4096}
                    step={2}
                    value={settings.customWidth || 1920}
                    onChange={(e) => setSettings({ ...settings, customWidth: Number(e.target.value) })}
                    className="w-full min-h-[38px] px-3 rounded-lg rc-input text-xs font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs rc-text-muted">Custom Height (px)</span>
                  <input
                    type="number"
                    min={320}
                    max={4096}
                    step={2}
                    value={settings.customHeight || 1080}
                    onChange={(e) => setSettings({ ...settings, customHeight: Number(e.target.value) })}
                    className="w-full min-h-[38px] px-3 rounded-lg rc-input text-xs font-mono"
                  />
                </label>
              </div>
            )}

            {project.captions.length > 0 && (
              <label className="flex items-center gap-2.5 text-sm rc-text-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.includeCaptions}
                  onChange={(e) => setSettings({ ...settings, includeCaptions: e.target.checked })}
                  className="rounded accent-blue-600"
                />
                <span>Burn timed captions into exported video ({project.captions.length} segments)</span>
              </label>
            )}

            <div className="rounded-xl rc-elevated p-4 grid grid-cols-3 gap-3 text-xs">
              <div>
                <div className="rc-text-muted">Dimensions</div>
                <div className="font-mono rc-text tabular-nums mt-0.5 font-semibold">
                  {dims.width}×{dims.height}
                </div>
              </div>
              <div>
                <div className="rc-text-muted">Duration</div>
                <div className="font-mono rc-text tabular-nums mt-0.5 font-semibold">{formatTimecode(duration)}</div>
              </div>
              <div>
                <div className="rc-text-muted">Est. File Size</div>
                <div className="font-mono text-blue-500 tabular-nums mt-0.5 font-semibold">~{formatFileSize(estBytes)}</div>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-400 flex items-center gap-2" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl rc-btn-secondary text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStartExport}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Render {ext.toUpperCase()}
              </button>
            </div>
          </div>
        )}

        {/* PROGRESS VIEW */}
        {isRendering && job && (
          <div className="space-y-5 py-4">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 rc-text-secondary">
                <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                <span>{job.stage}</span>
              </div>
              <span className="font-mono text-blue-500 tabular-nums font-semibold">{job.progress}%</span>
            </div>

            <div className="h-3 w-full rounded-full rc-elevated overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${Math.max(3, job.progress)}%` }}
              />
            </div>

            <div className="flex justify-between items-center pt-2">
              <span className="text-xs rc-text-muted">
                Encoding {dims.width}×{dims.height} @ {settings.fps} FPS ({ext.toUpperCase()})
              </span>
              <button
                type="button"
                onClick={handleCancel}
                className="min-h-[40px] px-4 rounded-xl rc-btn-secondary text-xs font-medium text-red-400"
              >
                Cancel Render
              </button>
            </div>
          </div>
        )}

        {/* COMPLETED VERIFIED VIDEO VIEW */}
        {isCompleted && job?.outputUrl && (
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-center gap-2.5 text-xs text-emerald-500 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Verified {ext.toUpperCase()} ({job.verifiedWidth}×{job.verifiedHeight}, {formatFileSize(job.fileSizeBytes || 0)},{' '}
                {job.verifiedDuration?.toFixed(2)}s) · Zero watermarks
              </span>
            </div>

            <div className="aspect-video rounded-xl overflow-hidden bg-black border rc-divider">
              <video
                src={`${job.outputUrl}?inline=1`}
                controls
                preload="metadata"
                playsInline
                className="w-full h-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                {project.captions.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadSrt}
                    className="min-h-[42px] px-3.5 rounded-xl rc-btn-secondary text-xs font-medium flex items-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" />
                    Save .SRT
                  </button>
                )}
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={handleShare}
                    className="min-h-[42px] px-3.5 rounded-xl rc-btn-secondary text-xs font-medium flex items-center gap-1.5"
                  >
                    <Share2 className="w-4 h-4" />
                    Share
                  </button>
                )}
              </div>

              <a
                href={job.outputUrl}
                download={`${project.name.replace(/[^a-z0-9-_]+/gi, '_')}.${ext}`}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Save {ext.toUpperCase()} to Device
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
