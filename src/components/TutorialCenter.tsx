import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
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
  TUTORIAL_CATEGORIES,
  type TutorialAvailability,
  type TutorialCategory,
  type TutorialPracticeTarget,
} from '../engine/tutorials';
import { formatTimecode } from '../engine/timelineMath';
import { TutorialVideoPlayer } from './TutorialVideoPlayer';

interface TutorialCenterProps {
  selectedLessonId: string;
  onSelectLessonId: (lessonId: string) => void;
  completedIds: string[];
  availabilityMap: Record<string, TutorialAvailability>;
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
  onToggleCompleted,
  onMarkCompleted,
  onPracticeNow,
  onReplayOnboarding,
}: TutorialCenterProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | TutorialCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8 pb-24 md:pb-12">
      {/* Header & Free Course Progress */}
      <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-blue-400">
            सीखें / Hindi Video Tutorial Center · 100% मुफ्त और बिना वॉटरमार्क
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F1F3F8]">
            हिंदी में पूरा वीडियो एडिटिंग कोर्स (24 पाठ)
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl">
            ReferenceCut AI का हर फीचर आसान हिंदी में सीखें — असली ऐप स्क्रीन रिकॉर्डिंग, हिंदी सबटाइटल और सीधे अभ्यास (Practice Now) के साथ।
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
          <div className="rounded-xl bg-[#0F1117] border border-[#262A38] px-4 py-3 min-w-[230px] space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">आपकी प्रगति (Progress)</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {progress.completedCount} / {progress.total} ({progress.percent}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#1C202E] overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-300"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              {availableVideoCount} / 24 स्क्रीन-रिकॉर्डिंग वीडियो उपलब्ध
            </div>
          </div>

          <button
            type="button"
            onClick={onReplayOnboarding}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#191C26] hover:bg-[#232838] border border-[#2B3042] text-xs font-semibold text-white flex items-center justify-center gap-2"
          >
            <Layers className="w-4 h-4 text-blue-400" />
            Show Welcome Guide
          </button>
        </div>
      </div>

      {/* Active Tutorial Player Stage */}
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
          <h2 className="text-xl font-semibold text-[#F1F3F8]">
            सभी कोर्स और पाठ (All 7 Courses · 24 Tutorials)
          </h2>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="खोजें... जैसे zoom, split, export"
              aria-label="Search Hindi tutorials"
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#12141B] border border-[#262A38] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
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
                : 'bg-[#12141B] border-[#262A38] text-slate-300 hover:text-white'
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
                    : 'bg-[#12141B] border-[#262A38] text-slate-300 hover:text-white'
                }`}
              >
                {cat.labelHi} · {cat.id} ({count})
              </button>
            );
          })}
        </div>

        {/* Lesson Grid */}
        {filteredLessons.length === 0 ? (
          <div className="rounded-2xl bg-[#12141B] border border-[#262A38] p-8 text-center text-sm text-slate-400">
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
                  className={`rounded-2xl bg-[#12141B] border overflow-hidden flex flex-col justify-between transition-colors ${
                    isCurrent ? 'border-blue-500 ring-1 ring-blue-500/40' : 'border-[#262A38]'
                  }`}
                >
                  {/* Real Recording Frame Thumbnail or Honest Coming Soon Cover */}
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
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                        <span className="font-mono text-blue-400">
                          {String(lesson.number).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{lesson.category}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#F1F3F8] leading-snug">
                        {lesson.titleHi}
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                        {lesson.summaryHi}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1F2330]">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectLessonId(lesson.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="min-h-[38px] px-3 rounded-lg bg-[#191C26] hover:bg-[#232838] text-xs font-medium text-blue-400"
                      >
                        {isReady ? 'Watch Lesson' : 'Read Steps'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onPracticeNow(lesson.practiceTarget)}
                        className="min-h-[38px] px-3 rounded-lg bg-blue-600/15 hover:bg-blue-600 border border-blue-500/40 text-xs font-semibold text-blue-300 hover:text-white flex items-center gap-1 transition-colors"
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
      <section className="rounded-2xl bg-[#12141B] border border-[#262A38] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Keyboard className="w-5 h-5 text-slate-300" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#F1F3F8]">
            टाइमलाइन कीबोर्ड शॉर्टकट्स (Timeline Keyboard Shortcuts)
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3 flex items-center justify-between">
            <span className="text-slate-300">वीडियो चलाएं / रोकें (Play / Pause)</span>
            <kbd className="px-2 py-1 rounded bg-[#191C26] font-mono text-white">Space</kbd>
          </div>
          <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3 flex items-center justify-between">
            <span className="text-slate-300">क्लिप काटें (Split at Playhead)</span>
            <kbd className="px-2 py-1 rounded bg-[#191C26] font-mono text-white">S</kbd>
          </div>
          <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-3 flex items-center justify-between">
            <span className="text-slate-300">क्लिप हटाएं (Delete Selected Clip)</span>
            <kbd className="px-2 py-1 rounded bg-[#191C26] font-mono text-white">Delete</kbd>
          </div>
        </div>
      </section>
    </div>
  );
}
