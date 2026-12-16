import { useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clapperboard,
  Clock,
  Copy,
  Download,
  Film,
  FolderOpen,
  HardDrive,
  Layers,
  MessageSquare,
  Mic,
  Pencil,
  Play,
  Plus,
  Settings,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Wand2,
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
import { BrandLogo } from './BrandLogo';

interface HomeDashboardProps {
  projects: Project[];
  templates: ReferenceBlueprint[];
  completedTutorialIds: string[];
  tutorialAvailability: Record<string, TutorialAvailability>;
  onNewAiProject: () => void;
  onImportReference: () => void;
  onStartManualProject: () => void;
  onOpenStudioScreen: (
    screen: 'motion' | 'documentary' | 'typography' | 'chat' | 'audio' | 'media' | 'library',
  ) => void;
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
  onOpenStudioScreen,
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
      {/* Beginner-Friendly Hero + Studio Suite Launchpad */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-2xl rc-surface p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <BrandLogo size="lg" showTagline />
            <h1
              className="text-3xl sm:text-4xl font-bold rc-text tracking-tight leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              One Complete AI Studio for Every Kind of Video.
            </h1>
            <p className="text-sm sm:text-base rc-text-secondary max-w-2xl leading-relaxed">
              Match any reference video&apos;s cuts and color, direct edits by AI chat, build documentaries, design motion graphics &amp; Hindi typography, and export up to 4K without watermarks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onNewAiProject}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              New AI Video Project
            </button>
            <button
              type="button"
              onClick={onStartManualProject}
              className="min-h-[48px] px-4 py-2.5 rounded-xl rc-btn-secondary text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
            >
              <Layers className="w-4 h-4 text-blue-500" aria-hidden="true" />
              Open Timeline Editor
            </button>
            <button
              type="button"
              onClick={() => onOpenStudioScreen('chat')}
              className="min-h-[48px] px-4 py-2.5 rounded-xl rc-btn-secondary text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
            >
              <MessageSquare className="w-4 h-4 text-indigo-500" aria-hidden="true" />
              Ask AI Copilot
            </button>
          </div>
        </div>

        {/* Beginner Quick Action Grid */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onImportReference}
            className="rounded-2xl rc-surface hover:border-blue-500/50 p-5 text-left transition-colors flex flex-col justify-between min-h-[124px]"
          >
            <Upload className="w-5 h-5 text-blue-500" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold rc-text">Match Reference Style</div>
              <div className="text-xs rc-text-muted mt-1">Copy pacing &amp; LUTs cleanly</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="rounded-2xl rc-surface hover:border-blue-500/50 p-5 text-left transition-colors flex flex-col justify-between min-h-[124px]"
          >
            <FolderOpen className="w-5 h-5 text-violet-500" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold rc-text">Import .rcut.json</div>
              <div className="text-xs rc-text-muted mt-1">Restore saved timelines</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenTutorials()}
            className="rounded-2xl rc-surface hover:border-blue-500/50 p-5 text-left transition-colors flex flex-col justify-between min-h-[124px]"
          >
            <BookOpen className="w-5 h-5 text-emerald-500" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold rc-text">Master Guide + 24 Hindi</div>
              <div className="text-xs rc-text-muted mt-1">Step-by-step video lessons</div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-2xl rc-surface hover:border-blue-500/50 p-5 text-left transition-colors flex flex-col justify-between min-h-[124px]"
          >
            <Settings className="w-5 h-5 rc-text-secondary" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold rc-text">Theme &amp; Settings</div>
              <div className="text-xs rc-text-muted mt-1">Dark/Light mode &amp; server URL</div>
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

      {/* Dedicated Creative Studios (Large Clearly Labeled Buttons) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold rc-text">All Creative Studios</h2>
          <span className="text-xs rc-text-muted">Click any workspace to launch directly</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: 'Reference AI Studio',
              desc: 'Analyze reference cuts, BPM beats, B-roll & assemble edits automatically.',
              icon: Wand2,
              accent: 'text-blue-500',
              onClick: onNewAiProject,
            },
            {
              title: 'Motion Graphics',
              desc: 'Build animated title reveals, lower thirds, logo pulses & data charts.',
              icon: Sparkles,
              accent: 'text-cyan-500',
              onClick: () => onOpenStudioScreen('motion'),
            },
            {
              title: 'Documentary Maker',
              desc: 'Turn topics & notes into chronological timelines, chapters & narration.',
              icon: Clapperboard,
              accent: 'text-amber-500',
              onClick: () => onOpenStudioScreen('documentary'),
            },
            {
              title: 'Hindi & English Typography',
              desc: 'Devanagari + display fonts, custom TTF uploads, gradients & kinetic text.',
              icon: Type,
              accent: 'text-violet-500',
              onClick: () => onOpenStudioScreen('typography'),
            },
            {
              title: 'AI Chat Director',
              desc: 'Prompt color grades, speed ramps, silence trims & preview diffs first.',
              icon: MessageSquare,
              accent: 'text-indigo-500',
              onClick: () => onOpenStudioScreen('chat'),
            },
            {
              title: 'Voice, SFX & Audio Mix',
              desc: 'Record narration, clean noise, add built-in SFX pads & mix tracks.',
              icon: Mic,
              accent: 'text-rose-500',
              onClick: () => onOpenStudioScreen('audio'),
            },
            {
              title: 'Media & 100GB Queue',
              desc: 'Resumable chunked uploads, real server storage quota & export history.',
              icon: HardDrive,
              accent: 'text-emerald-500',
              onClick: () => onOpenStudioScreen('media'),
            },
            {
              title: 'Saved Blueprints',
              desc: `${templates.length} reusable editing rhythm, transition & LUT presets.`,
              icon: Sliders,
              accent: 'text-sky-500',
              onClick: onNewAiProject,
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.title}
                type="button"
                onClick={card.onClick}
                className="rc-surface hover:border-blue-500/60 rounded-2xl p-5 text-left transition-colors flex flex-col justify-between gap-4 min-h-[144px]"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl rc-elevated flex items-center justify-center">
                    <Icon className={`w-5 h-5 ${card.accent}`} />
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold rc-text">{card.title}</h3>
                  <p className="text-xs rc-text-muted mt-1 leading-relaxed">{card.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Projects */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold rc-text">Recent Projects</h2>
          <button
            type="button"
            onClick={() => onOpenStudioScreen('library')}
            className="text-xs font-semibold text-blue-500 hover:underline"
          >
            View All &amp; Recovery ({projects.length})
          </button>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-2xl rc-surface p-10 text-center space-y-3">
            <Film className="w-8 h-8 rc-text-muted mx-auto" aria-hidden="true" />
            <h3 className="text-base font-semibold rc-text">No projects yet</h3>
            <p className="text-sm rc-text-muted max-w-md mx-auto">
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
            {projects.slice(0, 6).map((proj) => {
              const duration = getProjectDuration(proj.clips, proj.captions);
              const thumb =
                proj.thumbnailUrl ||
                proj.assets.find((a) => a.thumbnailUrl)?.thumbnailUrl;

              return (
                <article
                  key={proj.id}
                  className="rounded-2xl rc-surface overflow-hidden flex flex-col justify-between"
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
                        <Film className="w-8 h-8 text-slate-500" aria-hidden="true" />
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
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg rc-input text-sm"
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
                        <h3 className="text-base font-semibold rc-text truncate">{proj.name}</h3>
                        <p className="text-xs rc-text-muted mt-1 flex items-center gap-2">
                          <span>{proj.resolution}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{proj.fps} fps</span>
                          <span aria-hidden="true">·</span>
                          <span>{proj.clips.length} clips</span>
                        </p>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t rc-divider">
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj.id)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg rc-btn-secondary text-xs font-medium text-blue-500"
                      >
                        Open Editor
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startRename(proj)}
                          aria-label={`Rename ${proj.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg rc-text-muted hover:rc-text"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(proj.id)}
                          aria-label={`Duplicate ${proj.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg rc-text-muted hover:rc-text"
                        >
                          <Copy className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportProjectFile(proj)}
                          aria-label={`Export project file for ${proj.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg rc-text-muted hover:rc-text"
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          aria-label={`Delete ${proj.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg rc-text-muted hover:text-red-400"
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

      {/* सीखें / Hindi Tutorials & Master Class Section */}
      <section className="space-y-4" aria-labelledby="home-hindi-tutorials-heading">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="home-hindi-tutorials-heading" className="text-xl font-semibold rc-text">
              सीखें / Master Class &amp; Hindi Tutorials
            </h2>
            <p className="text-xs rc-text-muted mt-0.5">
              आसान हिंदी में वीडियो एडिटिंग सीखें · {formatTutorialProgress(completedTutorialIds, HINDI_TUTORIALS).completedCount} / 24 पाठ पूरे · सभी कोर्स मुफ्त हैं
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenTutorials()}
            className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap transition-colors"
          >
            Watch Master Video &amp; All 24 Lessons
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
              className="min-h-[36px] px-3 py-1.5 rounded-xl rc-surface hover:border-blue-500/40 text-xs rc-text-secondary transition-colors"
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
                className="rounded-2xl rc-surface overflow-hidden flex flex-col justify-between"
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
                    <div className="text-[11px] rc-text-muted flex items-center gap-1.5">
                      <span className="font-mono text-blue-500">
                        {String(lesson.number).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{lesson.category}</span>
                    </div>
                    <h3 className="text-sm font-semibold rc-text mt-1 leading-snug">
                      {lesson.titleHi}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t rc-divider">
                    <button
                      type="button"
                      onClick={() => onOpenTutorials(lesson.id)}
                      className="min-h-[36px] px-3 rounded-lg rc-btn-secondary text-xs font-medium text-blue-500"
                    >
                      {isReady ? 'Watch' : 'Read Guide'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onPracticeFromTutorial(lesson.practiceTarget)}
                      className="min-h-[36px] px-2.5 rounded-lg bg-blue-600/15 hover:bg-blue-600 border border-blue-500/40 text-xs font-semibold text-blue-500 hover:text-white flex items-center gap-1 transition-colors"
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
          <h2 className="text-xl font-semibold rc-text">Saved Style Blueprints</h2>
          <span className="text-xs rc-text-muted">Reusable reference pacing &amp; color profiles</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl rc-surface p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-base font-semibold rc-text">{tpl.name}</h3>
                  <div className="flex items-center gap-1.5 shrink-0" aria-label="Extracted color palette">
                    {tpl.colorProfile.palette.slice(0, 4).map((hex, i) => (
                      <span
                        key={`${hex}-${i}`}
                        className="w-4 h-4 rounded-sm border border-black/20 dark:border-white/15"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs rc-text-muted flex flex-wrap items-center gap-2">
                  <span className="font-mono tabular-nums">{tpl.bpm} BPM</span>
                  <span aria-hidden="true">·</span>
                  <span>{tpl.cutFrequency} pacing</span>
                  <span aria-hidden="true">·</span>
                  <span>{tpl.scenes.length} scene beats</span>
                </p>
                <p className="text-sm rc-text-secondary leading-relaxed">{tpl.summary}</p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t rc-divider">
                <span className="text-xs rc-text-muted">
                  LUT: {tpl.colorProfile.grade.lutName}
                </span>
                <button
                  type="button"
                  onClick={() => onUseTemplate(tpl)}
                  className="min-h-[40px] px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors"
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
