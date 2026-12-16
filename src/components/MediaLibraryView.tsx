import { useEffect, useState } from 'react';
import {
  Download,
  FileText,
  Film,
  HardDrive,
  Image as ImageIcon,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type {
  DownloadHistoryItem,
  MediaAsset,
  MediaKind,
  Project,
  StorageQuotaInfo,
  UploadHistoryItem,
} from '../engine/types';
import { DEFAULT_COLOR_GRADE, DEFAULT_MASK } from '../engine/presets';
import { deleteUploadedMedia, fetchStorageQuota } from '../utils/api';
import { chunkedUploadManager, type ChunkUploadRecord } from '../utils/chunkedUpload';

interface MediaLibraryViewProps {
  project: Project;
  onUpdateProject: (updatedProject: Project) => void;
  onOpenEditor: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function MediaLibraryView({
  project,
  onUpdateProject,
  onOpenEditor,
}: MediaLibraryViewProps) {
  const [filter, setFilter] = useState<'all' | MediaKind>('all');
  const [quota, setQuota] = useState<StorageQuotaInfo | null>(null);
  const [uploadHistory, setUploadHistory] = useState<UploadHistoryItem[]>([]);
  const [downloadHistory, setDownloadHistory] = useState<DownloadHistoryItem[]>([]);
  const [queueRecords, setQueueRecords] = useState<ChunkUploadRecord[]>(() =>
    chunkedUploadManager.getRecords(),
  );
  const [activeTab, setActiveTab] = useState<'assets' | 'uploads' | 'downloads'>('assets');
  const [banner, setBanner] = useState<string | null>(null);

  const refreshQuota = async () => {
    try {
      const data = await fetchStorageQuota();
      setQuota(data.quota);
      setUploadHistory(data.uploadHistory || []);
      setDownloadHistory(data.downloadHistory || []);
    } catch {
      // Standalone mode safely skips
    }
  };

  useEffect(() => {
    refreshQuota();
    return chunkedUploadManager.subscribe((recs) => {
      setQueueRecords(recs);
    });
  }, []);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const added: MediaAsset[] = [];
    for (const file of Array.from(files)) {
      try {
        const asset = await chunkedUploadManager.enqueueAndUpload(file, 'upload');
        added.push(asset);
      } catch {
        // Queue status captures pause/failure
      }
    }
    if (added.length > 0) {
      onUpdateProject({
        ...project,
        assets: [...added, ...project.assets],
        updatedAt: new Date().toISOString(),
      });
      refreshQuota();
      setBanner(`Uploaded ${added.length} file(s) using resumable chunk transfer.`);
      setTimeout(() => setBanner(null), 3500);
    }
  };

  const handleDeleteAsset = async (asset: MediaAsset) => {
    await deleteUploadedMedia(asset.url).catch(() => undefined);
    onUpdateProject({
      ...project,
      assets: project.assets.filter((a) => a.id !== asset.id),
      updatedAt: new Date().toISOString(),
    });
    refreshQuota();
  };

  const handleAddAssetToTimeline = (asset: MediaAsset) => {
    if (asset.kind === 'font' || asset.kind === 'document') return;
    const trackId = asset.kind === 'audio' ? 'track-music' : 'track-main';
    const startTime = Math.max(
      0,
      ...project.clips.filter((c) => c.trackId === trackId).map((c) => c.startTime + c.duration),
    );
    const clip = {
      id: `clip-lib-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      assetId: asset.id,
      trackId,
      name: asset.name,
      startTime: Number(startTime.toFixed(2)),
      duration: Math.max(2, Math.min(12, asset.duration || 5)),
      sourceStart: 0,
      speed: 1,
      speedRamp: 'uniform' as const,
      volume: trackId === 'track-music' ? 0.5 : 1.0,
      fadeIn: 0,
      fadeOut: 0,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      keyframes: [],
      transitionIn: 'fade' as const,
      transitionInDuration: 0.3,
      transitionOut: 'none' as const,
      transitionOutDuration: 0,
      colorGrade: { ...DEFAULT_COLOR_GRADE },
      mask: { ...DEFAULT_MASK },
    };
    onUpdateProject({
      ...project,
      clips: [...project.clips, clip],
      updatedAt: new Date().toISOString(),
    });
    setBanner(`Inserted "${asset.name}" onto ${trackId === 'track-music' ? 'A2 Music' : 'V1 Main Video'}.`);
    setTimeout(() => setBanner(null), 3000);
  };

  const filteredAssets = project.assets.filter((a) => filter === 'all' || a.kind === filter);
  const effectiveCeiling = quota
    ? Math.max(1, Math.min(quota.configuredCapBytes, quota.diskFreeBytes + quota.usedBytes))
    : 100 * 1024 * 1024 * 1024;
  const pct = quota ? Math.min(100, Math.round((quota.usedBytes / effectiveCeiling) * 100)) : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-24 md:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold rc-text">Media Library &amp; Storage</h1>
          <p className="text-sm rc-text-muted mt-1">
            Upload videos, audio, images, custom fonts, and scripts with resumable chunks (supports up to 100 GB architecture when server disk allows).
          </p>
        </div>

        <label className="min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white cursor-pointer flex items-center gap-2">
          <Upload className="w-4 h-4" />
          Upload Media (Resumable)
          <input
            type="file"
            multiple
            accept="video/*,audio/*,image/*,.ttf,.otf,.woff2,.txt,.pdf,.srt"
            className="sr-only"
            onChange={(e) => handleUploadFiles(e.target.files)}
          />
        </label>
      </div>

      {banner && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-500 flex items-center justify-between">
          <span>{banner}</span>
          <button type="button" onClick={onOpenEditor} className="underline font-semibold">
            Open Timeline
          </button>
        </div>
      )}

      {/* Storage Quota Card */}
      <div className="rc-surface rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-blue-500" />
            <span className="text-sm font-semibold rc-text">Server Storage Quota &amp; Usage</span>
          </div>
          <button
            type="button"
            onClick={refreshQuota}
            className="text-xs text-blue-500 flex items-center gap-1 font-medium"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        <div className="h-2.5 rounded-full rc-elevated overflow-hidden">
          <div className="h-full bg-blue-600 transition-all" style={{ width: `${Math.max(2, pct)}%` }} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs rc-text-muted font-mono">
          <span>
            Used: {formatBytes(quota?.usedBytes || 0)} · {quota?.fileCount || 0} stored files
          </span>
          <span>
            Available Now: {formatBytes(quota?.availableBytes || 0)} (Cap: {formatBytes(quota?.configuredCapBytes || 100 * 1024 ** 3)} · Host Disk Free: {formatBytes(quota?.diskFreeBytes || 0)})
          </span>
        </div>
      </div>

      {/* Active Chunked Upload Queue */}
      {queueRecords.length > 0 && (
        <div className="rc-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold rc-text">Resumable Upload Queue ({queueRecords.length})</h2>
            <button
              type="button"
              onClick={() => chunkedUploadManager.clearCompleted()}
              className="text-xs rc-text-muted hover:text-blue-500"
            >
              Clear Finished
            </button>
          </div>
          <div className="space-y-2">
            {queueRecords.map((rec) => (
              <div key={rec.id} className="rc-elevated rounded-xl p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold rc-text truncate max-w-[260px]">{rec.fileName}</span>
                  <div className="flex items-center gap-2 font-mono rc-text-muted">
                    <span>{rec.progress}% ({formatBytes(rec.bytesUploaded)} / {formatBytes(rec.totalSize)})</span>
                    <span className="uppercase">{rec.status}</span>
                  </div>
                </div>
                <div className="h-1.5 rounded-full rc-surface overflow-hidden">
                  <div
                    className={`h-full transition-all ${rec.status === 'failed' ? 'bg-red-500' : 'bg-blue-600'}`}
                    style={{ width: `${rec.progress}%` }}
                  />
                </div>
                <div className="flex items-center gap-2">
                  {rec.status === 'uploading' && (
                    <button
                      type="button"
                      onClick={() => chunkedUploadManager.pause(rec.id)}
                      className="px-2.5 py-1 rounded-lg rc-btn-secondary text-[11px] flex items-center gap-1"
                    >
                      <Pause className="w-3 h-3" /> Pause
                    </button>
                  )}
                  {(rec.status === 'paused' || rec.status === 'failed') && (
                    <button
                      type="button"
                      onClick={() => chunkedUploadManager.resume(rec.id).catch(() => undefined)}
                      className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" /> Resume
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => chunkedUploadManager.cancel(rec.id)}
                    className="px-2.5 py-1 rounded-lg rc-btn-secondary text-[11px] text-red-400 flex items-center gap-1"
                  >
                    <X className="w-3 h-3" /> Cancel
                  </button>
                  {rec.error && <span className="text-[11px] text-amber-400 truncate">{rec.error}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(
            [
              ['assets', `Media Assets (${project.assets.length})`],
              ['uploads', `Upload History (${uploadHistory.length})`],
              ['downloads', `Export Downloads (${downloadHistory.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold ${
                activeTab === id ? 'bg-blue-600 text-white' : 'rc-btn-secondary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'assets' && (
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'video', 'audio', 'image', 'font', 'document'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`px-3 py-1.5 rounded-lg text-xs capitalize ${
                  filter === k ? 'bg-blue-600/20 text-blue-500 border border-blue-500/40 font-semibold' : 'rc-surface rc-text-muted'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === 'assets' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAssets.map((asset) => {
            const Icon =
              asset.kind === 'video'
                ? Film
                : asset.kind === 'audio'
                  ? Music
                  : asset.kind === 'image'
                    ? ImageIcon
                    : asset.kind === 'font'
                      ? Type
                      : FileText;
            return (
              <div key={asset.id} className="rc-surface rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg rc-elevated flex items-center justify-center text-blue-500 shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold rc-text truncate">{asset.name}</p>
                      <p className="text-[11px] rc-text-muted capitalize">
                        {asset.kind} · {asset.duration.toFixed(1)}s {asset.sizeBytes ? `· ${formatBytes(asset.sizeBytes)}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${asset.name}`}
                    onClick={() => handleDeleteAsset(asset)}
                    className="p-1.5 rc-text-muted hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {asset.thumbnailUrl && (
                  <img
                    src={asset.thumbnailUrl}
                    alt={asset.name}
                    className="w-full h-28 object-cover rounded-lg border rc-divider"
                  />
                )}

                <div className="flex items-center gap-2">
                  {asset.kind !== 'font' && asset.kind !== 'document' && (
                    <button
                      type="button"
                      onClick={() => handleAddAssetToTimeline(asset)}
                      className="flex-1 min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add to Timeline
                    </button>
                  )}
                  <a
                    href={asset.url}
                    download={asset.name}
                    className="min-h-[36px] px-3 rounded-lg rc-btn-secondary text-xs flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'uploads' && (
        <div className="rc-surface rounded-2xl divide-y rc-divider">
          {uploadHistory.length === 0 ? (
            <p className="p-6 text-xs rc-text-muted text-center">No server uploads recorded yet.</p>
          ) : (
            uploadHistory.map((item) => (
              <div key={item.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold rc-text truncate">{item.fileName}</p>
                  <p className="rc-text-muted">
                    {item.kind} · {formatBytes(item.sizeBytes)} · {new Date(item.uploadedAt).toLocaleString()}
                  </p>
                </div>
                <span className="text-emerald-500 font-semibold uppercase text-[11px]">{item.status}</span>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'downloads' && (
        <div className="rc-surface rounded-2xl divide-y rc-divider">
          {downloadHistory.length === 0 ? (
            <p className="p-6 text-xs rc-text-muted text-center">No exported renders completed yet.</p>
          ) : (
            downloadHistory.map((item) => (
              <div key={item.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold rc-text truncate">{item.projectName}</p>
                  <p className="rc-text-muted">
                    {item.format.toUpperCase()} · {item.resolution} · {formatBytes(item.sizeBytes)} ·{' '}
                    {new Date(item.downloadedAt).toLocaleString()}
                  </p>
                </div>
                {item.outputUrl && (
                  <a
                    href={item.outputUrl}
                    download
                    className="min-h-[34px] px-3 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
