import { useState } from 'react';
import { Copy, Download, Film, History, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import type { Project } from '../engine/types';
import { formatTimecode, getProjectDuration } from '../engine/timelineMath';

interface LibraryViewProps {
  projects: Project[];
  lastAutoSavedAt?: string;
  onOpenProject: (projectId: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onSaveSnapshot: (projectId: string) => void;
  onRestoreSnapshot: (projectId: string, snapshotId: string) => void;
  onExportProjectFile: (project: Project) => void;
  onCreateProject: () => void;
}

export function LibraryView({
  projects,
  lastAutoSavedAt,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
  onSaveSnapshot,
  onRestoreSnapshot,
  onExportProjectFile,
  onCreateProject,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [ratioFilter, setRatioFilter] = useState<'all' | '16:9' | '9:16' | '1:1'>('all');

  const filtered = projects.filter((p) => {
    const matchesQuery = p.name.toLowerCase().includes(query.toLowerCase());
    const matchesRatio = ratioFilter === 'all' || p.aspectRatio === ratioFilter;
    return matchesQuery && matchesRatio;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold rc-text">My Projects &amp; Recovery</h1>
          <p className="text-sm rc-text-muted mt-1">
            Auto-saved locally &amp; synced to server. Save manual recovery snapshots before major edits.
            {lastAutoSavedAt ? ` · Last auto-save: ${new Date(lastAutoSavedAt).toLocaleTimeString()}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateProject}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2 self-start"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 rc-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects..."
            aria-label="Search projects"
            className="w-full min-h-[42px] pl-10 pr-4 rounded-xl rc-input text-sm"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl rc-surface self-start">
          {(['all', '16:9', '9:16', '1:1'] as const).map((ratio) => (
            <button
              key={ratio}
              type="button"
              onClick={() => setRatioFilter(ratio)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                ratioFilter === ratio
                  ? 'bg-blue-600 text-white'
                  : 'rc-text-muted hover:rc-text'
              }`}
            >
              {ratio === 'all' ? 'All Formats' : ratio}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl rc-surface p-12 text-center space-y-3">
          <Film className="w-8 h-8 rc-text-muted mx-auto" />
          <p className="text-sm font-medium rc-text">No matching projects found</p>
          <p className="text-xs rc-text-muted">Try clearing your search or create a new editing project.</p>
        </div>
      ) : (
        <div className="rounded-2xl rc-surface divide-y rc-divider overflow-hidden">
          {filtered.map((proj) => {
            const dur = getProjectDuration(proj.clips, proj.captions);
            const snapshots = proj.snapshots || [];
            return (
              <div
                key={proj.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-blue-600/5 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-20 h-12 rounded-lg rc-elevated overflow-hidden shrink-0 flex items-center justify-center">
                    {proj.thumbnailUrl ? (
                      <img
                        src={proj.thumbnailUrl}
                        alt={proj.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Film className="w-4 h-4 rc-text-muted" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold rc-text truncate">{proj.name}</h3>
                    <p className="text-xs rc-text-muted mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{proj.aspectRatio}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatTimecode(dur)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.clips.length} timeline clips</span>
                      {snapshots.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-blue-500">{snapshots.length} recovery snapshot(s)</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj.id)}
                    className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveSnapshot(proj.id)}
                    title="Save recovery snapshot"
                    className="min-h-[40px] px-3 rounded-xl rc-btn-secondary text-xs font-medium flex items-center gap-1.5"
                  >
                    <History className="w-3.5 h-3.5 text-blue-500" />
                    Snapshot
                  </button>
                  {snapshots.length > 0 && (
                    <div className="flex items-center gap-1">
                      <select
                        aria-label={`Restore snapshot for ${proj.name}`}
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) {
                            onRestoreSnapshot(proj.id, e.target.value);
                            e.target.value = '';
                          }
                        }}
                        className="min-h-[40px] px-2.5 rounded-xl rc-input text-xs"
                      >
                        <option value="" disabled>
                          Restore ({snapshots.length})...
                        </option>
                        {snapshots.map((s) => (
                          <option key={s.id} value={s.id}>
                            {new Date(s.savedAt).toLocaleTimeString()} · {s.clipCount} clips
                          </option>
                        ))}
                      </select>
                      <RotateCcw className="w-3.5 h-3.5 rc-text-muted hidden sm:block" aria-hidden="true" />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => onDuplicateProject(proj.id)}
                    aria-label={`Duplicate ${proj.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl rc-btn-secondary"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportProjectFile(proj)}
                    aria-label={`Export JSON for ${proj.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl rc-btn-secondary"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProject(proj.id)}
                    aria-label={`Delete ${proj.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl rc-btn-secondary hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
