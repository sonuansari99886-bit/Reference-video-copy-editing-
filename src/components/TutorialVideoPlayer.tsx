import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Captions,
  CheckCircle2,
  Circle,
  Clock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import {
  getActiveCueText,
  type TutorialAvailability,
  type TutorialLesson,
  type TutorialPracticeTarget,
} from '../engine/tutorials';
import { formatTimecode } from '../engine/timelineMath';

interface TutorialVideoPlayerProps {
  lesson: TutorialLesson;
  availability?: TutorialAvailability;
  isCompleted: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggleCompleted: (lessonId: string) => void;
  onMarkCompleted: (lessonId: string) => void;
  onPracticeNow: (target: TutorialPracticeTarget) => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;

export function TutorialVideoPlayer({
  lesson,
  availability,
  isCompleted,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onToggleCompleted,
  onMarkCompleted,
  onPracticeNow,
}: TutorialVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(availability?.durationSec || 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [subtitlesOn, setSubtitlesOn] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoLoadError, setVideoLoadError] = useState(false);

  const isVideoReady = Boolean(availability?.available && availability.videoUrl && !videoLoadError);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(availability?.durationSec || 0);
    setVideoLoadError(false);
    const vid = videoRef.current;
    if (vid) {
      vid.pause();
      vid.currentTime = 0;
      vid.playbackRate = playbackRate;
    }
  }, [lesson.id, availability?.durationSec]);

  useEffect(() => {
    const vid = videoRef.current;
    if (vid) {
      vid.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = async () => {
    const vid = videoRef.current;
    if (!vid || !isVideoReady) return;
    if (vid.paused) {
      try {
        await vid.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (nextTime: number) => {
    const vid = videoRef.current;
    const clamped = Math.max(0, Math.min(duration || 100, nextTime));
    setCurrentTime(clamped);
    if (vid) {
      vid.currentTime = clamped;
    }
  };

  const toggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframe contexts
    }
  };

  const activeCue = subtitlesOn ? getActiveCueText(lesson.cues, currentTime) : '';
  const videoSrc = availability?.videoUrl || lesson.videoUrl;
  const posterSrc = availability?.posterUrl || lesson.posterUrl;
  const vttSrc = availability?.vttUrl || lesson.vttUrl;

  return (
    <div className="rounded-2xl bg-[#12141B] border border-[#262A38] overflow-hidden">
      {/* Video Stage or Honest Coming Soon State */}
      <div ref={stageRef} className="bg-black relative">
        {isVideoReady ? (
          <div className="relative aspect-video w-full bg-black flex items-center justify-center">
            <video
              ref={videoRef}
              src={videoSrc}
              poster={posterSrc}
              preload="metadata"
              playsInline
              onClick={togglePlay}
              onLoadedMetadata={(e) => {
                const d = e.currentTarget.duration;
                if (Number.isFinite(d) && d > 0) setDuration(d);
                e.currentTarget.playbackRate = playbackRate;
              }}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => {
                setIsPlaying(false);
                onMarkCompleted(lesson.id);
              }}
              onError={() => setVideoLoadError(true)}
              className="w-full h-full object-contain cursor-pointer"
            >
              {vttSrc && (
                <track
                  kind="subtitles"
                  src={vttSrc}
                  srcLang="hi"
                  label="Hindi"
                />
              )}
            </video>

            {/* Synchronized Hindi Subtitle Overlay */}
            {subtitlesOn && activeCue && (
              <div
                aria-live="polite"
                className="pointer-events-none absolute bottom-4 left-4 right-4 flex justify-center px-2"
              >
                <p className="max-w-2xl rounded-lg bg-black/80 border border-white/15 px-3.5 py-1.5 text-center text-sm sm:text-base font-medium text-white shadow-lg">
                  {activeCue}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="aspect-video w-full bg-[#0F1117] border-b border-[#262A38] p-6 sm:p-10 flex flex-col items-center justify-center text-center space-y-3">
            <Clock className="w-9 h-9 text-amber-400" aria-hidden="true" />
            <div className="text-xs font-mono uppercase tracking-wider text-amber-300">
              Coming Soon · वीडियो रिकॉर्डिंग जल्द आ रही है
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-[#F1F3F8] max-w-xl">
              {String(lesson.number).padStart(2, '0')}. {lesson.titleHi}
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-lg leading-relaxed">
              इस पाठ की असली स्क्रीन-रिकॉर्डिंग वीडियो अभी तैयार की जा रही है। नीचे दिए गए आसान हिंदी स्टेप्स पढ़कर आप अभी &ldquo;Practice Now&rdquo; से इस फीचर का अभ्यास कर सकते हैं।
            </p>
          </div>
        )}

        {/* Custom Accessible Video Control Bar (shown when real video is ready) */}
        {isVideoReady && (
          <div className="bg-[#0F1117] border-t border-[#222634] px-3 sm:px-4 py-2.5 space-y-2">
            {/* Seek Scrubber */}
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono text-slate-300 tabular-nums shrink-0">
                {formatTimecode(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(1, duration)}
                step={0.1}
                value={Math.min(currentTime, Math.max(1, duration))}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="Tutorial video progress seek bar"
                className="flex-1 studio-slider"
              />
              <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                {formatTimecode(duration)}
              </span>
            </div>

            {/* Playback Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause tutorial video' : 'Play tutorial video'}
                  className="min-h-[38px] px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSeek(currentTime - 5)}
                  aria-label="Rewind 5 seconds"
                  title="5 सेकंड पीछे"
                  className="min-h-[38px] px-2.5 rounded-lg bg-[#191C26] hover:bg-[#232838] text-xs text-slate-200 flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  -5s
                </button>
                <button
                  type="button"
                  onClick={() => handleSeek(currentTime + 5)}
                  aria-label="Forward 5 seconds"
                  title="5 सेकंड आगे"
                  className="min-h-[38px] px-2.5 rounded-lg bg-[#191C26] hover:bg-[#232838] text-xs text-slate-200 flex items-center gap-1"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  +5s
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Playback Speed Selector */}
                <div className="flex items-center rounded-lg bg-[#191C26] border border-[#2B3042] p-0.5" role="group" aria-label="Playback speed">
                  {SPEED_OPTIONS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackRate(spd)}
                      className={`min-h-[32px] px-2 rounded-md text-[11px] font-mono transition-colors ${
                        playbackRate === spd
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>

                {/* Hindi Subtitles Toggle */}
                <button
                  type="button"
                  onClick={() => setSubtitlesOn((s) => !s)}
                  aria-pressed={subtitlesOn}
                  title="हिंदी सबटाइटल चालू/बंद करें"
                  className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 ${
                    subtitlesOn
                      ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                      : 'bg-[#191C26] border-[#2B3042] text-slate-400'
                  }`}
                >
                  <Captions className="w-4 h-4" />
                  <span>CC हिंदी</span>
                </button>

                {/* Fullscreen Toggle */}
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  title="फुलस्क्रीन"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#191C26] hover:bg-[#232838] border border-[#2B3042] text-slate-200"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Lesson Info, Step-by-Step Hindi Instructions, Completion & Practice Now */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
              <span className="font-mono text-blue-400">पाठ {String(lesson.number).padStart(2, '0')} / 24</span>
              <span aria-hidden="true">·</span>
              <span>{lesson.category}</span>
              <span aria-hidden="true">·</span>
              <span>{isVideoReady ? `अवधि ${formatTimecode(duration)}` : 'Coming Soon'}</span>
            </div>
            <h2 className="text-xl font-bold text-[#F1F3F8]">{lesson.titleHi}</h2>
            <p className="text-xs font-mono text-slate-400">{lesson.title}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleCompleted(lesson.id)}
              className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                isCompleted
                  ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                  : 'bg-[#191C26] border-[#2B3042] text-slate-200 hover:border-slate-500'
              }`}
            >
              {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
              {isCompleted ? 'Completed (पूरा हुआ)' : 'Mark Complete'}
            </button>

            <button
              type="button"
              onClick={() => onPracticeNow(lesson.practiceTarget)}
              className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Practice Now · {lesson.practiceTarget.labelHi}
            </button>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">{lesson.summaryHi}</p>

        {/* Step-by-Step Hindi Guide */}
        <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-4 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-300">स्टेप-बाय-स्टेप गाइड (Step-by-Step)</h3>
          <ol className="space-y-2">
            {lesson.stepsHi.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-slate-200 leading-relaxed">
                <span className="font-mono text-xs text-blue-400 mt-1 shrink-0">
                  {String(i + 1).padStart(2, '0')}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Previous & Next Tutorial Controls */}
        <div className="flex items-center justify-between pt-3 border-t border-[#1F2330]">
          <button
            type="button"
            onClick={onPrev}
            disabled={!hasPrev}
            className="min-h-[42px] px-4 rounded-xl bg-[#191C26] hover:bg-[#232838] disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Previous Tutorial
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!hasNext}
            className="min-h-[42px] px-4 rounded-xl bg-[#191C26] hover:bg-[#232838] disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-2"
          >
            Next Tutorial
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
