import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Film,
  Keyboard,
  Layers,
  Play,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  formatTutorialProgress,
  getAdjacentTutorials,
  HINDI_TUTORIALS,
  MASTER_TUTORIAL_CHAPTERS,
  MASTER_TUTORIAL_META,
  TUTORIAL_CATEGORIES,
  type TutorialAvailability,
  type TutorialCategory,
  type TutorialPracticeTarget,
} from '../engine/tutorials';
import { formatTimecode } from '../engine/timelineMath';
import type { MasterTutorialInfo } from '../utils/api';
import { TutorialVideoPlayer } from './TutorialVideoPlayer';

interface TutorialCenterProps {
  selectedLessonId: string;
  onSelectLessonId: (lessonId: string) => void;
  completedIds: string[];
  availabilityMap: Record<string, TutorialAvailability>;
  masterTutorial?: MasterTutorialInfo;
  onToggleCompleted: (lessonId: string) => void;
  onMarkCompleted: (lessonId: string) => void;
  onPracticeNow: (target: TutorialPracticeTarget) => void;
  onReplayOnboarding: () => void;
}

export function TutorialCenter({
  selectedLessonId,
  onSelectLessonId,
  completedIds,
  availabilityMap,
  masterTutorial,
  onToggleCompleted,
  onMarkCompleted,
  onPracticeNow,
  onReplayOnboarding,
}: TutorialCenterProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | TutorialCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const masterVideoRef = useRef<HTMLVideoElement | null>(null);

  const activeLesson =
    HINDI_TUTORIALS.find((t) => t.id === selectedLessonId) || HINDI_TUTORIALS[0];

  const progress = useMemo(
    () => formatTutorialProgress(completedIds, HINDI_TUTORIALS),
    [completedIds],
  );

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HINDI_TUTORIALS.filter((lesson) => {
      if (selectedCategory !== 'all' && lesson.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        lesson.title.toLowerCase().includes(q) ||
        lesson.titleHi.toLowerCase().includes(q) ||
        lesson.summaryHi.toLowerCase().includes(q) ||
        lesson.category.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchQuery]);

  const { prev, next } = getAdjacentTutorials(activeLesson.id, HINDI_TUTORIALS);

  const availableVideoCount = useMemo(
    () => HINDI_TUTORIALS.filter((l) => availabilityMap[l.id]?.available).length,
    [availabilityMap],
  );

  const handleJumpMasterChapter = (idx: number, timeSec: number) => {
    setActiveChapterIdx(idx);
    const v = masterVideoRef.current;
    if (v) {
      v.currentTime = timeSec;
      v.play().catch(() => undefined);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8 pb-24 md:pb-12">
      {/* Header & Free Course Progress */}
      <div className="rounded-2xl rc-surface p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-blue-500">
            सीखें / Master Studio Guide &amp; 24 Hindi Video Lessons · 100% मुफ्त
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold rc-text">
            Master Studio Walkthrough + 24 हिंदी वीडियो पाठ
          </h1>
          <p className="text-sm rc-text-secondary max-w-2xl">
            Watch the full 18-chapter ReferenceCut AI masterclass video below or master any individual workflow in simple Hindi.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
          <div className="rounded-xl rc-elevated px-4 py-3 min-w-[230px] space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="rc-text-muted">आपकी प्रगति (Progress)</span>
              <span className="font-mono font-semibold rc-text tabular-nums">
                {progress.completedCount} / {progress.total} ({progress.percent}%)
              </span>
            </div>
            <div className="h-2 rounded-full rc-surface overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <div className="text-[11px] rc-text-muted font-mono tabular-nums">
              {availableVideoCount} / 24 हिंदी पाठ + Master Guide
            </div>
          </div>

          <button
            type="button"
            onClick={onReplayOnboarding}
            className="min-h-[40px] px-3.5 rounded-xl rc-btn-secondary text-xs font-semibold flex items-center justify-center gap-2"
          >
            <Layers className="w-4 h-4 text-blue-500" />
            Show Welcome Guide
          </button>
        </div>
      </div>

      {/* Featured Master Tutorial Video (18 Clickable Chapters) */}
      <section className="rounded-2xl rc-surface p-5 space-y-4" aria-label="Master Studio Class Video">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold rc-text flex items-center gap-2">
              <Film className="w-5 h-5 text-blue-500" />
              {MASTER_TUTORIAL_META.title} · {MASTER_TUTORIAL_META.titleHi}
            </h2>
            <p className="text-xs rc-text-muted mt-0.5">
              Complete 18-chapter visual studio guide covering AI Editing, Motion Graphics, Documentary Maker, Typography, Audio, AI Chat &amp; 4K Export.
            </p>
          </div>
          <span className="text-xs font-mono text-blue-500 font-semibold">
            18 Chapters · {formatTimecode(masterTutorial?.durationSec || 108)}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-2">
            <div className="aspect-video rounded-xl overflow-hidden bg-black border rc-divider">
              {masterTutorial?.available && masterTutorial.videoUrl ? (
                <video
                  ref={masterVideoRef}
                  src={masterTutorial.videoUrl}
                  poster={masterTutorial.posterUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain"
                >
                  {masterTutorial.vttUrl && (
                    <track kind="subtitles" src={masterTutorial.vttUrl} srcLang="en" label="English + Hindi" default />
                  )}
                </video>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-300 space-y-2">
                  <Film className="w-8 h-8 text-blue-400" />
                  <p className="text-sm font-semibold">Master Studio Video Walkthrough</p>
                  <p className="text-xs text-slate-400">
                    Click any chapter on the right to jump straight into that tool inside ReferenceCut AI.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {MASTER_TUTORIAL_CHAPTERS.map((ch, idx) => {
              const active = idx === activeChapterIdx;
              return (
                <div
                  key={ch.id}
                  className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                    active ? 'bg-blue-600/15 border-blue-500' : 'rc-elevated'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleJumpMasterChapter(idx, ch.startSec)}
                    className="flex-1 min-w-0 text-left flex items-center gap-2.5"
                  >
                    <span className="text-[11px] font-mono text-blue-500 font-semibold shrink-0">
                      {formatTimecode(ch.startSec)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold rc-text truncate">
                        {ch.number}. {ch.title}
                      </p>
                      <p className="text-[11px] rc-text-muted truncate">{ch.titleHi}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onPracticeNow(
                        ch.targetScreen === 'export'
                          ? { screen: 'editor', openExport: true, labelHi: ch.titleHi }
                          : { screen: ch.targetScreen, labelHi: ch.titleHi },
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-[11px] font-semibold text-white shrink-0"
                  >
                    Open
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Active Individual Lesson Player Stage */}
      <section aria-label="Active Hindi Tutorial Player">
        <TutorialVideoPlayer
          lesson={activeLesson}
          availability={availabilityMap[activeLesson.id]}
          isCompleted={completedIds.includes(activeLesson.id)}
          hasPrev={Boolean(prev)}
          hasNext={Boolean(next)}
          onPrev={() => prev && onSelectLessonId(prev.id)}
          onNext={() => next && onSelectLessonId(next.id)}
          onToggleCompleted={onToggleCompleted}
          onMarkCompleted={onMarkCompleted}
          onPracticeNow={onPracticeNow}
        />
      </section>

      {/* Category Filter & Search */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="text-xl font-semibold rc-text">
            सभी कोर्स और पाठ (All 7 Courses · 24 Tutorials)
          </h2>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 rc-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="खोजें... जैसे zoom, split, export"
              aria-label="Search Hindi tutorials"
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl rc-input text-xs"
            />
          </div>
        </div>

        {/* 7 Course Category Tabs */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              selectedCategory === 'all'
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'rc-surface rc-text-secondary hover:rc-text'
            }`}
          >
            सभी पाठ (24)
          </button>

          {TUTORIAL_CATEGORIES.map((cat) => {
            const count = HINDI_TUTORIALS.filter((l) => l.category === cat.id).length;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'rc-surface rc-text-secondary hover:rc-text'
                }`}
              >
                {cat.labelHi} · {cat.id} ({count})
              </button>
            );
          })}
        </div>

        {/* Lesson Grid */}
        {filteredLessons.length === 0 ? (
          <div className="rounded-2xl rc-surface p-8 text-center text-sm rc-text-muted">
            कोई ट्यूटोरियल नहीं मिला। दूसरा शब्द लिखकर खोजें।
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredLessons.map((lesson) => {
              const avail = availabilityMap[lesson.id];
              const isReady = Boolean(avail?.available);
              const isDone = completedIds.includes(lesson.id);
              const isCurrent = lesson.id === activeLesson.id;

              return (
                <article
                  key={lesson.id}
                  className={`rounded-2xl rc-surface overflow-hidden flex flex-col justify-between transition-colors ${
                    isCurrent ? 'border-blue-500 ring-1 ring-blue-500/40' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLessonId(lesson.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="group relative aspect-video w-full bg-[#0F1117] text-left overflow-hidden focus-visible:outline-2 focus-visible:outline-blue-500"
                    aria-label={`Open tutorial ${lesson.number}: ${lesson.titleHi}`}
                  >
                    {isReady && avail?.posterUrl ? (
                      <img
                        src={avail.posterUrl}
                        alt={lesson.titleHi}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full p-4 pb-10 flex flex-col justify-center gap-1.5 bg-gradient-to-br from-[#151824] to-[#0B0C10]">
                        <span className="text-[11px] font-mono text-amber-300/90">
                          {isReady ? 'स्क्रीन रिकॉर्डिंग' : 'वीडियो रिकॉर्डिंग जल्द उपलब्ध होगी'}
                        </span>
                        <div className="text-sm font-semibold text-slate-200 line-clamp-2">
                          {lesson.titleHi}
                        </div>
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />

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
                    <div className="space-y-1">
                      <div className="text-[11px] rc-text-muted flex items-center gap-1.5">
                        <span className="font-mono text-blue-500">
                          {String(lesson.number).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{lesson.category}</span>
                      </div>
                      <h3 className="text-sm font-semibold rc-text leading-snug">
                        {lesson.titleHi}
                      </h3>
                      <p className="text-xs rc-text-muted line-clamp-2 leading-relaxed">
                        {lesson.summaryHi}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t rc-divider">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectLessonId(lesson.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="min-h-[38px] px-3 rounded-lg rc-btn-secondary text-xs font-medium text-blue-500"
                      >
                        {isReady ? 'Watch Lesson' : 'Read Steps'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onPracticeNow(lesson.practiceTarget)}
                        className="min-h-[38px] px-3 rounded-lg bg-blue-600/15 hover:bg-blue-600 border border-blue-500/40 text-xs font-semibold text-blue-500 hover:text-white flex items-center gap-1 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Practice Now
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Keyboard Shortcuts Reference Preserved */}
      <section className="rounded-2xl rc-surface p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Keyboard className="w-5 h-5 rc-text-secondary" aria-hidden="true" />
          <h2 className="text-base font-semibold rc-text">
            टाइमलाइन कीबोर्ड शॉर्टकट्स (Timeline Keyboard Shortcuts)
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl rc-elevated p-3 flex items-center justify-between">
            <span className="rc-text-secondary">वीडियो चलाएं / रोकें (Play / Pause)</span>
            <kbd className="px-2 py-1 rounded rc-surface font-mono rc-text">Space</kbd>
          </div>
          <div className="rounded-xl rc-elevated p-3 flex items-center justify-between">
            <span className="rc-text-secondary">क्लिप काटें (Split at Playhead)</span>
            <kbd className="px-2 py-1 rounded rc-surface font-mono rc-text">S</kbd>
          </div>
          <div className="rounded-xl rc-elevated p-3 flex items-center justify-between">
            <span className="rc-text-secondary">क्लिप हटाएं (Delete Selected Clip)</span>
            <kbd className="px-2 py-1 rounded rc-surface font-mono rc-text">Delete</kbd>
          </div>
        </div>
      </section>
    </div>
  );
}
