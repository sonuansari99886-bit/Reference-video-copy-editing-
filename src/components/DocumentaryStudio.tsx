import { useState } from 'react';
import { BookOpen, Clock, FileText, Film, Loader2, Mic, Music, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { DocumentaryPlan, MediaAsset, Project } from '../engine/types';
import { assembleDocumentaryProject } from '../engine/projectOps';
import { generateDocumentaryPlan } from '../utils/api';
import { chunkedUploadManager } from '../utils/chunkedUpload';

interface DocumentaryStudioProps {
  project: Project;
  sampleAssets: MediaAsset[];
  onBuildDocumentaryProject: (nextProject: Project) => void;
}

const DOC_TEMPLATES: Array<{
  id: DocumentaryPlan['templateId'];
  name: string;
  desc: string;
}> = [
  { id: 'history', name: 'History & Archives', desc: 'Chronological eras, archival cards & warm score' },
  { id: 'science', name: 'Science & Explainers', desc: 'Clear chapters, data beats & curious narration' },
  { id: 'biography', name: 'Human Biography', desc: 'Interview prompts, emotional arcs & portrait framing' },
  { id: 'investigative', name: 'Investigative Deep-Dive', desc: 'Tension pacing, evidence callouts & sharp cuts' },
];

export function DocumentaryStudio({
  project,
  sampleAssets,
  onBuildDocumentaryProject,
}: DocumentaryStudioProps) {
  const [templateId, setTemplateId] = useState<DocumentaryPlan['templateId']>(
    project.documentaryPlan?.templateId || 'history',
  );
  const [topic, setTopic] = useState(
    project.documentaryPlan?.topic || 'The Rise of Indian Spaceflight (ISRO)',
  );
  const [sourceText, setSourceText] = useState('');
  const [narratorVoice, setNarratorVoice] = useState('Charon');
  const [targetMinutes, setTargetMinutes] = useState(2);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [uploadingSource, setUploadingSource] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachedAssets, setAttachedAssets] = useState<MediaAsset[]>([]);

  const [plan, setPlan] = useState<DocumentaryPlan>(
    project.documentaryPlan || {
      id: 'doc-default',
      templateId: 'history',
      title: 'The Rise of Indian Spaceflight — Untold Story',
      topic: 'The Rise of Indian Spaceflight (ISRO)',
      historicalTimeline: [
        { year: '1969', headline: 'Humble Beginnings', summary: 'Scientists carrying rocket parts on bicycles near Thumba.', durationSec: 5 },
        { year: '1980', headline: 'First Indigenous Launch', summary: 'SLV-3 puts Rohini satellite into orbit.', durationSec: 5 },
        { year: '2014', headline: 'Mars on the First Try', summary: 'Mangalyaan enters Martian orbit on a fraction of global budgets.', durationSec: 5 },
      ],
      chapters: [
        {
          id: 'ch-1',
          title: 'I. The Bicycle & The Rocket',
          narration: 'In a quiet coastal village, engineers assembled India’s first rockets inside an old stone church.',
          brollKeyword: 'vintage rocket laboratory',
          durationSec: 5,
        },
        {
          id: 'ch-2',
          title: 'II. The Turning Point',
          narration: 'Decades of frugal engineering proved that constraint fuels extraordinary precision.',
          brollKeyword: 'mission control launch',
          durationSec: 5,
        },
        {
          id: 'ch-3',
          title: 'III. Human Voices',
          narration: 'Engineers remember working overnight through storms to make every calculation count.',
          brollKeyword: 'engineer interview portrait',
          durationSec: 5,
          includeInterview: true,
        },
        {
          id: 'ch-4',
          title: 'IV. Beyond the Moon',
          narration: 'From South Pole lunar landings to deep-space telescopes, the mission continues.',
          brollKeyword: 'moon space horizon',
          durationSec: 5,
        },
      ],
      interviewPrompts: [
        'What did the first launch pad look like in person?',
        'How did the team handle early setbacks?',
        'What advice would you give young engineers today?',
      ],
      musicMood: 'Atmospheric Documentary Strings & Piano',
      narratorVoice: 'Charon',
    },
  );

  const handleUploadResearch = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploadingSource(true);
    setError(null);
    try {
      const nextTexts: string[] = [];
      const newAssets: MediaAsset[] = [];
      for (const file of Array.from(files)) {
        if (/\.(txt|md|srt)$/i.test(file.name)) {
          const text = await file.text();
          nextTexts.push(text.slice(0, 6000));
        }
        const asset = await chunkedUploadManager.enqueueAndUpload(file, 'upload');
        newAssets.push(asset);
        if (asset.extractedText) nextTexts.push(asset.extractedText);
      }
      if (nextTexts.length > 0) {
        setSourceText((prev) => [prev.trim(), ...nextTexts].filter(Boolean).join('\n\n'));
      }
      setAttachedAssets((prev) => [...prev, ...newAssets]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import research media.');
    } finally {
      setUploadingSource(false);
    }
  };

  const handleGeneratePlan = async () => {
    if (!topic.trim()) {
      setError('Enter a documentary topic first.');
      return;
    }
    setLoadingPlan(true);
    setError(null);
    try {
      const res = await generateDocumentaryPlan({
        topic: topic.trim(),
        templateId,
        sourceText,
        targetMinutes,
        narratorVoice,
      });
      setPlan(res.plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate documentary blueprint.');
    } finally {
      setLoadingPlan(false);
    }
  };

  const handleBuildTimeline = () => {
    const combinedAssets = [
      ...attachedAssets,
      ...project.assets,
      ...sampleAssets.filter((s) => !project.assets.some((p) => p.id === s.id)),
    ];

    const assembledProject = assembleDocumentaryProject(project, plan, combinedAssets);
    onBuildDocumentaryProject(assembledProject);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-24 md:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold rc-text">Documentary Creation Studio</h1>
          <p className="text-sm rc-text-muted mt-1">
            Plan structured documentary scripts, historical timelines, and interview prompts — then build an editable multi-track cut in one click.
          </p>
        </div>
        <button
          type="button"
          onClick={handleBuildTimeline}
          className="min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center gap-2 transition-colors"
        >
          <Film className="w-4 h-4" />
          Build Editable Documentary Timeline
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Template Picker */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {DOC_TEMPLATES.map((tpl) => {
          const active = tpl.id === templateId;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => setTemplateId(tpl.id)}
              className={`text-left p-4 rounded-xl border transition-colors ${
                active ? 'bg-blue-600/15 border-blue-500' : 'rc-surface hover:border-blue-500/40'
              }`}
            >
              <p className="text-sm font-semibold rc-text">{tpl.name}</p>
              <p className="text-xs rc-text-muted mt-1">{tpl.desc}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Topic, Research Upload & Generator */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rc-surface rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-semibold rc-text flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-500" />
              1. Story Topic &amp; Research Materials
            </h2>

            <label className="block space-y-1.5">
              <span className="text-xs rc-text-muted">Documentary Topic / Headline</span>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl rc-input text-sm"
                placeholder="e.g. How Silk Road Connected Ancient Empires"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs rc-text-muted">Research Notes / Script Draft</span>
              <textarea
                rows={4}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Paste research articles, interview transcripts, or upload TXT/PDF notes below..."
                className="w-full p-3 rounded-xl rc-input text-xs leading-relaxed"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <label className="min-h-[40px] px-3.5 py-2 rounded-xl rc-btn-secondary text-xs font-medium cursor-pointer flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-blue-500" />
                {uploadingSource ? 'Importing...' : 'Attach TXT / PDF / Video / Audio'}
                <input
                  type="file"
                  multiple
                  accept=".txt,.pdf,.md,.srt,video/*,audio/*,image/*"
                  className="sr-only"
                  onChange={(e) => handleUploadResearch(e.target.files)}
                />
              </label>
              {attachedAssets.length > 0 && (
                <span className="text-xs rc-text-muted">
                  {attachedAssets.length} file(s) attached
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted flex items-center gap-1">
                  <Mic className="w-3 h-3" /> Narrator Voice
                </span>
                <select
                  value={narratorVoice}
                  onChange={(e) => setNarratorVoice(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl rc-input text-xs"
                >
                  <option value="Charon">Charon (Deep Documentary)</option>
                  <option value="Kore">Kore (Warm Storyteller)</option>
                  <option value="Fenrir">Fenrir (Investigative Calm)</option>
                  <option value="Aoede">Aoede (Clear Explainer)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs rc-text-muted flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Target Length
                </span>
                <select
                  value={targetMinutes}
                  onChange={(e) => setTargetMinutes(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 rounded-xl rc-input text-xs"
                >
                  <option value={1}>~1 Minute Short</option>
                  <option value={2}>~2 Minute Featurette</option>
                  <option value={5}>~5 Minute Mini-Doc</option>
                  <option value={10}>~10 Minute Deep Dive</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              disabled={loadingPlan}
              onClick={handleGeneratePlan}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-2"
            >
              {loadingPlan ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loadingPlan ? 'Drafting Documentary Blueprint...' : 'Generate AI Script & Timeline Plan'}
            </button>
          </div>
        </div>

        {/* Chapters, Historical Timeline & Interviews */}
        <div className="lg:col-span-7 space-y-4">
          {/* Historical Timeline */}
          <div className="rc-surface rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold rc-text">2. Historical Timeline Cards</h2>
              <button
                type="button"
                onClick={() =>
                  setPlan((p) => ({
                    ...p,
                    historicalTimeline: [
                      ...p.historicalTimeline,
                      { year: 'Next', headline: 'New Era Event', summary: 'Key milestone summary.', durationSec: 4 },
                    ],
                  }))
                }
                className="text-xs text-blue-500 font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Milestone
              </button>
            </div>
            <div className="space-y-2">
              {plan.historicalTimeline.map((ev, idx) => (
                <div key={`${ev.year}-${idx}`} className="rc-elevated rounded-xl p-3 flex items-start gap-3">
                  <input
                    type="text"
                    value={ev.year}
                    onChange={(e) => {
                      const next = [...plan.historicalTimeline];
                      next[idx] = { ...ev, year: e.target.value };
                      setPlan({ ...plan, historicalTimeline: next });
                    }}
                    className="w-20 min-h-[34px] px-2 rounded-lg rc-input text-xs font-mono font-semibold shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <input
                      type="text"
                      value={ev.headline}
                      onChange={(e) => {
                        const next = [...plan.historicalTimeline];
                        next[idx] = { ...ev, headline: e.target.value };
                        setPlan({ ...plan, historicalTimeline: next });
                      }}
                      className="w-full min-h-[34px] px-2.5 rounded-lg rc-input text-xs font-semibold"
                    />
                    <input
                      type="text"
                      value={ev.summary}
                      onChange={(e) => {
                        const next = [...plan.historicalTimeline];
                        next[idx] = { ...ev, summary: e.target.value };
                        setPlan({ ...plan, historicalTimeline: next });
                      }}
                      className="w-full min-h-[32px] px-2.5 rounded-lg rc-input text-xs rc-text-secondary"
                    />
                  </div>
                  <button
                    type="button"
                    aria-label="Remove milestone"
                    onClick={() =>
                      setPlan({
                        ...plan,
                        historicalTimeline: plan.historicalTimeline.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 rc-text-muted hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Narration Chapters */}
          <div className="rc-surface rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold rc-text">3. Script Chapters &amp; B-Roll Cues</h2>
              <span className="text-xs rc-text-muted flex items-center gap-1">
                <Music className="w-3.5 h-3.5" /> {plan.musicMood}
              </span>
            </div>
            <div className="space-y-3">
              {plan.chapters.map((ch, idx) => (
                <div key={ch.id} className="rc-elevated rounded-xl p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={ch.title}
                      onChange={(e) => {
                        const next = [...plan.chapters];
                        next[idx] = { ...ch, title: e.target.value };
                        setPlan({ ...plan, chapters: next });
                      }}
                      className="flex-1 min-w-[180px] min-h-[34px] px-2.5 rounded-lg rc-input text-xs font-semibold"
                    />
                    <span className="text-[11px] font-mono rc-text-muted">{ch.durationSec}s</span>
                  </div>
                  <textarea
                    rows={2}
                    value={ch.narration}
                    onChange={(e) => {
                      const next = [...plan.chapters];
                      next[idx] = { ...ch, narration: e.target.value };
                      setPlan({ ...plan, chapters: next });
                    }}
                    className="w-full p-2.5 rounded-lg rc-input text-xs leading-relaxed"
                  />
                  <div className="flex items-center justify-between text-[11px] rc-text-muted">
                    <span>B-Roll Cue: {ch.brollKeyword}</span>
                    {ch.includeInterview && <span className="text-blue-400 font-medium">Interview Cutaway</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
