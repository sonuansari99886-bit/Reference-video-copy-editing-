import { useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Film,
  FolderOpen,
  Layers,
  Pencil,
  Play,
  Plus,
  Settings,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Project, ReferenceBlueprint } from '../engine/types';
import { formatTimecode, getProjectDuration } from '../engine/timelineMath';
import {
  formatTutorialProgress,
  HINDI_TUTORIALS,
  TUTORIAL_CATEGORIES,
  type TutorialAvailability,
  type TutorialPracticeTarget,
} from '../engine/tutorials';

interface HomeDashboardProps {
  projects: Project[];
  templates: ReferenceBlueprint[];
  completedTutorialIds: string[];
  tutorialAvailability: Record<string, TutorialAvailability>;
  onNewAiProject: () => void;
  onImportReference: () => void;
  onStartManualProject: () => void;
  onOpenProject: (projectId: string) => void;
  onRenameProject: (projectId: string, name: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onExportProjectFile: (project: Project) => void;
  onImportProjectFile: (file: File) => void;
  onUseTemplate: (template: ReferenceBlueprint) => void;
  onOpenTutorials: (lessonId?: string) => void;
  onPracticeFromTutorial: (target: TutorialPracticeTarget) => void;
  onOpenSettings: () => void;
}

export function HomeDashboard({
  projects,
  templates,
  completedTutorialIds,
  tutorialAvailability,
  onNewAiProject,
  onImportReference,
  onStartManualProject,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onExportProjectFile,
  onImportProjectFile,
  onUseTemplate,
  onOpenTutorials,
  onPracticeFromTutorial,
  onOpenSettings,
}: HomeDashboardProps) {
  const importInputRef = useRef<HTMLInputElement>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const startRename = (proj: Project) => {
    setRenamingId(proj.id);
    setRenameDraft(proj.name);
  };

  const commitRename = (projectId: string) => {
    if (renameDraft.trim()) {
      onRenameProject(projectId, renameDraft.trim());
    }
    setRenamingId(null);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10 pb-24 md:pb-12">
      {/* Hero Launch Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-[#12141B] border border-[#262A38] p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-sm font-medium text-blue-400 mb-2">Reference-Driven Video Studio</p>
            <h1
              className="text-3xl sm:text-4xl font-bold text-[#F1F3F8] tracking-tight mb-3"
              style={{ textWrap: 'balance' }}
            >
              Match any editing style, customize every frame.
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed mb-6">
              Analyze pacing, transitions, zooms, color grades, and beat timing from any reference
              video, then refine on a multi-track timeline and export clean MP4 video with zero watermarks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onNewAiProject}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              New AI Editing Project
            </button>
            <button
              type="button"
              onClick={onImportReference}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#191C26] hover:bg-[#222634] border border-[#2B3042] text-sm font-medium text-slate-100 flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-blue-400" aria-hidden="true" />
              Import Reference Video
            </button>
            <button
              type="button"
              onClick={onStartManualProject}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#191C26] hover:bg-[#222634] border border-[#2B3042] text-sm font-medium text-slate-100 flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Layers className="w-4 h-4 text-violet-400" aria-hidden="true" />
              Start Manual Editing
            </button>
          </div>
        </div>

        {/* Workspace Quick Tools */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="rounded-2xl bg-[#12141B] hover:bg-[#171A23] border border-[#262A38] p-5 text-left transition-colors flex flex-col justify-between min-h-[124px]"
          >
            <FolderOpen className="w-5 h-5 text-blue-400" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold text-[#F1F3F8]">Import Project</div>
              <div className="text-xs text-slate-400 mt-1">Open .rcut.json file</div>
            </div>
          </button>

          <button
            type="button"
            onClick={onNewAiProject}
            className="rounded-2xl bg-[#12141B] hover:bg-[#171A23] border border-[#262A38] p-5 text-left transition-colors flex flex-col justify-between min-h-[124px]"
          >
            <Sliders className="w-5 h-5 text-violet-400" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold text-[#F1F3F8]">Style Blueprints</div>
              <div className="text-xs text-slate-400 mt-1">{templates.length} saved presets</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenTutorials()}
            className="rounded-2xl bg-[#12141B] hover:bg-[#171A23] border border-[#262A38] p-5 text-left transition-colors flex flex-col justify-between min-h-[124px]"
          >
            <BookOpen className="w-5 h-5 text-blue-400" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold text-[#F1F3F8]">सीखें / Hindi Tutorials</div>
              <div className="text-xs text-slate-400 mt-1">24 मुफ्त हिंदी वीडियो पाठ</div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-2xl bg-[#12141B] hover:bg-[#171A23] border border-[#262A38] p-5 text-left transition-colors flex flex-col justify-between min-h-[124px]"
          >
            <Settings className="w-5 h-5 text-slate-300" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold text-[#F1F3F8]">Studio Settings</div>
              <div className="text-xs text-slate-400 mt-1">Export & privacy controls</div>
            </div>
          </button>

          <input
            ref={importInputRef}
            type="file"
            accept=".json,.rcut.json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportProjectFile(file);
              e.target.value = '';
            }}
          />
        </div>
      </section>

      {/* Recent Projects */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold text-[#F1F3F8]">Recent Projects</h2>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {projects.length} {projects.length === 1 ? 'project' : 'projects'}
          </span>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-10 text-center space-y-3">
            <Film className="w-8 h-8 text-slate-500 mx-auto" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#F1F3F8]">No projects yet</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Start an AI-assisted edit using a reference video or open an empty multi-track timeline.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onNewAiProject}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-colors"
              >
                Create First Project
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((proj) => {
              const duration = getProjectDuration(proj.clips, proj.captions);
              const thumb =
                proj.thumbnailUrl ||
                proj.assets.find((a) => a.thumbnailUrl)?.thumbnailUrl;

              return (
                <article
                  key={proj.id}
                  className="rounded-2xl bg-[#12141B] border border-[#262A38] overflow-hidden flex flex-col justify-between"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj.id)}
                    className="group relative aspect-video w-full bg-[#0F1117] overflow-hidden text-left focus-visible:outline-2 focus-visible:outline-blue-500"
                    aria-label={`Open project ${proj.name}`}
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={proj.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#141824] to-[#0B0C10]">
                        <Film className="w-8 h-8 text-slate-600" aria-hidden="true" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs font-mono text-slate-200 tabular-nums">
                      <span>{proj.aspectRatio}</span>
                      <span>{formatTimecode(duration)}</span>
                    </div>
                  </button>

                  <div className="p-4 space-y-3">
                    {renamingId === proj.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitRename(proj.id);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          autoFocus
                          aria-label="Project name"
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#0B0C10] border border-blue-500 text-sm text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-xs font-medium text-white"
                        >
                          Save
                        </button>
                      </form>
                    ) : (
                      <div>
                        <h3 className="text-base font-semibold text-[#F1F3F8] truncate">
                          {proj.name}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                          <span>{proj.resolution}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{proj.fps} fps</span>
                          <span aria-hidden="true">·</span>
                          <span>{proj.clips.length} clips</span>
                        </p>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-[#1F2330]">
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj.id)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#191C26] hover:bg-[#232838] text-xs font-medium text-blue-400 transition-colors"
                      >
                        Open Editor
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startRename(proj)}
                          aria-label={`Rename ${proj.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-[#191C26] transition-colors"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(proj.id)}
                          aria-label={`Duplicate ${proj.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-[#191C26] transition-colors"
                        >
                          <Copy className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportProjectFile(proj)}
                          aria-label={`Export project file for ${proj.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-[#191C26] transition-colors"
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          aria-label={`Delete ${proj.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-[#191C26] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* सीखें / Hindi Tutorials Section */}
      <section className="space-y-4" aria-labelledby="home-hindi-tutorials-heading">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="home-hindi-tutorials-heading" className="text-xl font-semibold text-[#F1F3F8]">
              सीखें / Hindi Tutorials
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              आसान हिंदी में वीडियो एडिटिंग सीखें · {formatTutorialProgress(completedTutorialIds, HINDI_TUTORIALS).completedCount} / 24 पाठ पूरे · सभी कोर्स मुफ्त हैं
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenTutorials()}
            className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap transition-colors"
          >
            सभी 24 ट्यूटोरियल देखें
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {TUTORIAL_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                const first = HINDI_TUTORIALS.find((l) => l.category === cat.id);
                onOpenTutorials(first?.id);
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#12141B] hover:bg-[#191C26] border border-[#262A38] text-xs text-slate-200 transition-colors"
            >
              {cat.labelHi}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {['tut-01', 'tut-05', 'tut-08', 'tut-23'].map((tutId) => {
            const lesson = HINDI_TUTORIALS.find((t) => t.id === tutId);
            if (!lesson) return null;
            const avail = tutorialAvailability[lesson.id];
            const isReady = Boolean(avail?.available);
            const isDone = completedTutorialIds.includes(lesson.id);

            return (
              <article
                key={lesson.id}
                className="rounded-2xl bg-[#12141B] border border-[#262A38] overflow-hidden flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => onOpenTutorials(lesson.id)}
                  className="group relative aspect-video w-full bg-[#0F1117] text-left overflow-hidden focus-visible:outline-2 focus-visible:outline-blue-500"
                  aria-label={`Open Hindi tutorial ${lesson.titleHi}`}
                >
                  {isReady && avail?.posterUrl ? (
                    <img
                      src={avail.posterUrl}
                      alt={lesson.titleHi}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full p-3.5 pb-10 flex flex-col justify-center gap-1 bg-gradient-to-br from-[#141824] to-[#0B0C10]">
                      <span className="text-[11px] font-mono text-amber-300/90">जल्द उपलब्ध</span>
                      <span className="text-xs font-semibold text-slate-200 line-clamp-2">
                        {lesson.titleHi}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-slate-200">
                    <span className="font-mono tabular-nums flex items-center gap-1.5">
                      {isReady ? (
                        <>
                          <Play className="w-3.5 h-3.5 text-blue-400" />
                          <span>{formatTimecode(avail.durationSec)}</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5 text-amber-400" />
                          <span className="text-amber-300">Coming Soon</span>
                        </>
                      )}
                    </span>
                    {isDone && (
                      <span className="text-emerald-400 flex items-center gap-1 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Done
                      </span>
                    )}
                  </div>
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                      <span className="font-mono text-blue-400">
                        {String(lesson.number).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{lesson.category}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#F1F3F8] mt-1 leading-snug">
                      {lesson.titleHi}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1F2330]">
                    <button
                      type="button"
                      onClick={() => onOpenTutorials(lesson.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#191C26] hover:bg-[#232838] text-xs font-medium text-blue-400"
                    >
                      {isReady ? 'Watch' : 'Read Guide'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onPracticeFromTutorial(lesson.practiceTarget)}
                      className="min-h-[36px] px-2.5 rounded-lg bg-blue-600/15 hover:bg-blue-600 border border-blue-500/40 text-xs font-semibold text-blue-300 hover:text-white flex items-center gap-1 transition-colors"
                    >
                      <Sparkles className="w-3 h-3" />
                      Practice
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Saved Style Templates */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-[#F1F3F8]">Saved Style Blueprints</h2>
          <span className="text-xs text-slate-400">Reusable reference pacing & color profiles</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-base font-semibold text-[#F1F3F8]">{tpl.name}</h3>
                  <div className="flex items-center gap-1.5 shrink-0" aria-label="Extracted color palette">
                    {tpl.colorProfile.palette.slice(0, 4).map((hex, i) => (
                      <span
                        key={`${hex}-${i}`}
                        className="w-4 h-4 rounded-sm border border-white/15"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
                  <span className="font-mono tabular-nums">{tpl.bpm} BPM</span>
                  <span aria-hidden="true">·</span>
                  <span>{tpl.cutFrequency} pacing</span>
                  <span aria-hidden="true">·</span>
                  <span>{tpl.scenes.length} scene beats</span>
                </p>
                <p className="text-sm text-slate-300 leading-relaxed">{tpl.summary}</p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#1F2330]">
                <span className="text-xs text-slate-400">
                  LUT: {tpl.colorProfile.grade.lutName}
                </span>
                <button
                  type="button"
                  onClick={() => onUseTemplate(tpl)}
                  className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#191C26] hover:bg-blue-600 text-xs font-semibold text-white transition-colors"
                >
                  Apply to New Project
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
