import { useState } from 'react';
import { ArrowRight, Check, Film, Layers, Mic, Sliders } from 'lucide-react';

interface OnboardingModalProps {
  onComplete: () => void;
}

const STEPS = [
  {
    title: 'Welcome to ReferenceCut AI',
    subtitle: 'Create professional videos using any editing reference.',
    description:
      'Upload a reference video you admire. ReferenceCut extracts its pacing, transitions, camera motion, color grade, and beat timing—never copying creator footage or watermarks.',
    icon: Film,
  },
  {
    title: 'Reference Video Analysis',
    subtitle: 'Turn editing rhythm into an adjustable blueprint.',
    description:
      'Inspect detected scene boundaries, shot durations, zoom patterns, and tempo BPM before applying the style to your own footage.',
    icon: Sliders,
  },
  {
    title: 'Voice, Script & B-Roll',
    subtitle: 'Record narration, write scripts, and place cutaways.',
    description:
      'Import audio, record voiceover right in the studio, import or edit scripts, generate timed SRT captions, and match B-roll to key sentences.',
    icon: Mic,
  },
  {
    title: 'AI Assembly + Manual Precision',
    subtitle: 'Full multi-track timeline with watermark-free export.',
    description:
      'Let AI assemble your first cut at Light, Balanced, or Dynamic intensity—then refine every clip, keyframe, speed ramp, mask, and color grade manually.',
    icon: Layers,
  },
];

export function OnboardingModal({ onComplete }: OnboardingModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const current = STEPS[stepIndex];
  const Icon = current.icon;
  const isLast = stepIndex === STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#12141B] border border-[#262A38] p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            Step {stepIndex + 1} of {STEPS.length}
          </span>
          <button
            type="button"
            onClick={onComplete}
            className="min-h-[40px] px-3 text-sm font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap"
          >
            Skip
          </button>
        </div>

        <div className="w-12 h-12 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 mb-5">
          <Icon className="w-6 h-6" aria-hidden="true" />
        </div>

        <h2
          id="onboarding-title"
          className="text-2xl font-bold text-[#F1F3F8] tracking-tight mb-2"
          style={{ textWrap: 'balance' }}
        >
          {current.title}
        </h2>
        <p className="text-base font-medium text-blue-400 mb-3">{current.subtitle}</p>
        <p className="text-sm leading-relaxed text-slate-300 mb-8">{current.description}</p>

        <div className="flex items-center justify-between gap-4 pt-4 border-t border-[#262A38]">
          <div className="flex items-center gap-2" aria-label="Onboarding progress">
            {STEPS.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Go to step ${idx + 1}`}
                onClick={() => setStepIndex(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIndex ? 'w-7 bg-blue-500' : 'w-2 bg-[#2C3142] hover:bg-slate-500'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-3">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#2C3142] text-sm font-medium text-slate-300 hover:text-white hover:bg-[#1A1D27] transition-colors whitespace-nowrap"
              >
                Back
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={onComplete}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                Get Started
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.min(STEPS.length - 1, i + 1))}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                Next
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
