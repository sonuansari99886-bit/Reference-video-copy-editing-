import { useState } from 'react';
import { Copy, Download, Film, Plus, Search, Trash2 } from 'lucide-react';
import type { Project } from '../engine/types';
import { formatTimecode, getProjectDuration } from '../engine/timelineMath';

interface LibraryViewProps {
  projects: Project[];
  onOpenProject: (projectId: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onExportProjectFile: (project: Project) => void;
  onCreateProject: () => void;
}

export function LibraryView({
  projects,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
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
          <h1 className="text-2xl font-bold text-[#F1F3F8]">Project Library</h1>
          <p className="text-sm text-slate-400 mt-1">
            All editable timelines, extracted blueprints, and project files saved locally on your device.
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
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects..."
            aria-label="Search projects"
            className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-[#12141B] border border-[#262A38] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#12141B] border border-[#262A38] self-start">
          {(['all', '16:9', '9:16', '1:1'] as const).map((ratio) => (
            <button
              key={ratio}
              type="button"
              onClick={() => setRatioFilter(ratio)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                ratioFilter === ratio
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {ratio === 'all' ? 'All Formats' : ratio}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-12 text-center space-y-3">
          <Film className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-sm font-medium text-slate-200">No matching projects found</p>
          <p className="text-xs text-slate-400">Try clearing your search or create a new editing project.</p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#12141B] border border-[#262A38] divide-y divide-[#1F2330] overflow-hidden">
          {filtered.map((proj) => {
            const dur = getProjectDuration(proj.clips, proj.captions);
            return (
              <div
                key={proj.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#161922] transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-20 h-12 rounded-lg bg-[#0F1117] overflow-hidden shrink-0 flex items-center justify-center border border-[#262A38]">
                    {proj.thumbnailUrl ? (
                      <img
                        src={proj.thumbnailUrl}
                        alt={proj.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Film className="w-4 h-4 text-slate-600" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white truncate">{proj.name}</h3>
                    <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{proj.aspectRatio}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatTimecode(dur)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.clips.length} timeline clips</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj.id)}
                    className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateProject(proj.id)}
                    aria-label={`Duplicate ${proj.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#191C26] hover:bg-[#232838] text-slate-300"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportProjectFile(proj)}
                    aria-label={`Export JSON for ${proj.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#191C26] hover:bg-[#232838] text-slate-300"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProject(proj.id)}
                    aria-label={`Delete ${proj.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#191C26] hover:text-red-400 text-slate-300"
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
