import { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, Loader2, Share2, X, AlertCircle } from 'lucide-react';
import type {
  AspectRatio,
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
    includeCaptions: true,
  });

  const [job, setJob] = useState<RenderJobStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const duration = Math.max(2, getProjectDuration(project.clips, project.captions));
  const dims = getResolutionDimensions(settings.resolution, settings.aspectRatio);
  const estBytes = estimateExportFileSizeBytes(duration, settings.resolution, settings.fps);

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#12141B] border border-[#262A38] p-6 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#262A38] pb-4">
          <div>
            <h2 id="export-modal-title" className="text-lg font-bold text-[#F1F3F8]">
              {isCompleted ? 'Export Verified & Complete' : isRendering ? 'Rendering MP4 Video' : 'Export Settings'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              H.264 MP4 · No watermarks · Full-resolution pipeline
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-[#191C26]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SETTINGS VIEW */}
        {!isRendering && !isCompleted && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs text-slate-400">Resolution</span>
                <select
                  value={settings.resolution}
                  onChange={(e) => setSettings({ ...settings, resolution: e.target.value as ExportResolution })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0F1117] border border-[#262A38] text-sm text-white"
                >
                  <option value="480p">480p SD</option>
                  <option value="720p">720p HD</option>
                  <option value="1080p">1080p Full HD</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-slate-400">Frame Rate</span>
                <select
                  value={settings.fps}
                  onChange={(e) => setSettings({ ...settings, fps: Number(e.target.value) as ExportFps })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0F1117] border border-[#262A38] text-sm text-white"
                >
                  <option value={24}>24 FPS</option>
                  <option value={30}>30 FPS</option>
                  <option value={60}>60 FPS</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-slate-400">Aspect Ratio</span>
                <select
                  value={settings.aspectRatio}
                  onChange={(e) => setSettings({ ...settings, aspectRatio: e.target.value as AspectRatio })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0F1117] border border-[#262A38] text-sm text-white"
                >
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                  <option value="1:1">1:1</option>
                </select>
              </label>
            </div>

            {project.captions.length > 0 && (
              <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.includeCaptions}
                  onChange={(e) => setSettings({ ...settings, includeCaptions: e.target.checked })}
                  className="rounded border-[#2B3042] bg-[#0F1117]"
                />
                <span>Burn timed captions into exported video ({project.captions.length} segments)</span>
              </label>
            )}

            <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-4 grid grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-slate-400">Dimensions</div>
                <div className="font-mono text-white tabular-nums mt-0.5">
                  {dims.width}×{dims.height}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Duration</div>
                <div className="font-mono text-white tabular-nums mt-0.5">{formatTimecode(duration)}</div>
              </div>
              <div>
                <div className="text-slate-400">Est. File Size</div>
                <div className="font-mono text-blue-400 tabular-nums mt-0.5">~{formatFileSize(estBytes)}</div>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-300 flex items-center gap-2" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#2B3042] text-sm font-medium text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStartExport}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Render MP4
              </button>
            </div>
          </div>
        )}

        {/* PROGRESS VIEW */}
        {isRendering && job && (
          <div className="space-y-5 py-4">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 text-slate-200">
                <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                <span>{job.stage}</span>
              </div>
              <span className="font-mono text-blue-400 tabular-nums font-semibold">{job.progress}%</span>
            </div>

            <div className="h-3 w-full rounded-full bg-[#0F1117] border border-[#262A38] overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${Math.max(3, job.progress)}%` }}
              />
            </div>

            <div className="flex justify-between items-center pt-2">
              <span className="text-xs text-slate-400">
                Encoding {dims.width}×{dims.height} @ {settings.fps} FPS
              </span>
              <button
                type="button"
                onClick={handleCancel}
                className="min-h-[40px] px-4 rounded-xl bg-[#191C26] hover:bg-red-600/20 border border-[#2B3042] text-xs font-medium text-red-300"
              >
                Cancel Render
              </button>
            </div>
          </div>
        )}

        {/* COMPLETED VERIFIED VIDEO VIEW */}
        {isCompleted && job?.outputUrl && (
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-center gap-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Verified MP4 ({job.verifiedWidth}×{job.verifiedHeight}, {formatFileSize(job.fileSizeBytes || 0)},{' '}
                {job.verifiedDuration?.toFixed(2)}s) · Zero watermarks
              </span>
            </div>

            <div className="aspect-video rounded-xl overflow-hidden bg-black border border-[#262A38]">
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
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#191C26] hover:bg-[#232838] text-xs font-medium text-slate-200 flex items-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" />
                    Save .SRT
                  </button>
                )}
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={handleShare}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#191C26] hover:bg-[#232838] text-xs font-medium text-slate-200 flex items-center gap-1.5"
                  >
                    <Share2 className="w-4 h-4" />
                    Share
                  </button>
                )}
              </div>

              <a
                href={job.outputUrl}
                download={`${project.name.replace(/[^a-z0-9-_]+/gi, '_')}.mp4`}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Save MP4 to Device
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
