import { useState } from 'react';
import {
  Check,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  Mic,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import type { ChatMessage, MediaAsset, Project } from '../engine/types';
import { applyProjectPatch } from '../engine/projectOps';
import { sendChatEditPrompt } from '../utils/api';
import { chunkedUploadManager } from '../utils/chunkedUpload';
import { VoiceRecorder } from './VoiceRecorder';

interface AiChatStudioProps {
  project: Project;
  onUpdateProject: (updatedProject: Project) => void;
  onOpenEditor: () => void;
}

const QUICK_PROMPTS = [
  'Apply Moody Teal & Orange cinematic color grade and add opening title "THE BEGINNING"',
  'Trim dead-air silences and make the pacing faster for a 9:16 vertical Reel',
  'Add subtle film grain effect with +15 sharpening across main video clips',
  'Insert a Lower Third speaker graphic and boost slow-motion speed ramp on clip 1',
  'Generate timed captions from my script and keep 16:9 widescreen',
];

export function AiChatStudio({
  project,
  onUpdateProject,
  onOpenEditor,
}: AiChatStudioProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [showRecorder, setShowRecorder] = useState(false);
  const [attachmentNames, setAttachmentNames] = useState<string[]>([]);
  const [attachmentText, setAttachmentText] = useState('');
  const [attachedAssets, setAttachedAssets] = useState<MediaAsset[]>([]);
  const [undoSnapshot, setUndoSnapshot] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);

  const history: ChatMessage[] = project.chatHistory?.length
    ? project.chatHistory
    : [
        {
          id: 'chat-welcome',
          role: 'assistant',
          text: `Tell me what you want to create or change in "${project.name}". You can ask for color grades, silence trimming, animated titles, speed ramps, aspect ratios, or attach a script/video/voice note.`,
          createdAt: new Date().toISOString(),
        },
      ];

  const handleAttachFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    for (const file of Array.from(files)) {
      try {
        if (/\.(txt|md|srt)$/i.test(file.name)) {
          const text = await file.text();
          setAttachmentText((prev) => [prev, text.slice(0, 4000)].filter(Boolean).join('\n\n'));
        }
        const asset = await chunkedUploadManager.enqueueAndUpload(file, 'upload');
        if (asset.extractedText) {
          setAttachmentText((prev) => [prev, asset.extractedText!].filter(Boolean).join('\n\n'));
        }
        setAttachmentNames((prev) => [...prev, file.name]);
        setAttachedAssets((prev) => [...prev, asset]);
      } catch (err) {
        setError(err instanceof Error ? err.message : `Failed attaching ${file.name}`);
      }
    }
  };

  const handleVoiceAttached = (asset: MediaAsset) => {
    setAttachedAssets((prev) => [...prev, asset]);
    setAttachmentNames((prev) => [...prev, asset.name]);
    setShowRecorder(false);
  };

  const handleSend = async (promptOverride?: string) => {
    const prompt = (promptOverride ?? input).trim();
    if (!prompt) return;
    setSending(true);
    setError(null);

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: prompt,
      createdAt: new Date().toISOString(),
      attachmentNames: attachmentNames.length ? [...attachmentNames] : undefined,
    };

    const nextHistory = [...history, userMsg];
    const nextAssets = attachedAssets.length
      ? [...project.assets, ...attachedAssets.filter((a) => !project.assets.some((p) => p.id === a.id))]
      : project.assets;

    onUpdateProject({
      ...project,
      assets: nextAssets,
      chatHistory: nextHistory,
      updatedAt: new Date().toISOString(),
    });

    if (!promptOverride) setInput('');

    try {
      const historySummary = nextHistory
        .slice(-6)
        .map((m) => `${m.role.toUpperCase()}: ${m.text}`)
        .join('\n');

      const result = await sendChatEditPrompt({
        prompt,
        project: { ...project, assets: nextAssets },
        attachmentText,
        historyText: historySummary,
      });

      const assistantMsg: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: result.reply,
        createdAt: new Date().toISOString(),
        pendingPatch: result.patch,
        applied: false,
      };

      onUpdateProject({
        ...project,
        assets: nextAssets,
        chatHistory: [...nextHistory, assistantMsg],
        updatedAt: new Date().toISOString(),
      });
      setAttachmentNames([]);
      setAttachmentText('');
      setAttachedAssets([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI assistant request failed.');
    } finally {
      setSending(false);
    }
  };

  const handleApplyPatch = (msgId: string) => {
    const target = history.find((m) => m.id === msgId);
    if (!target?.pendingPatch) return;
    setUndoSnapshot(project);
    const patched = applyProjectPatch(project, target.pendingPatch);
    const updatedHistory = history.map((m) => (m.id === msgId ? { ...m, applied: true } : m));
    onUpdateProject({
      ...patched,
      chatHistory: updatedHistory,
    });
  };

  const handleUndoLastApply = () => {
    if (!undoSnapshot) return;
    onUpdateProject({
      ...undoSnapshot,
      chatHistory: history,
      updatedAt: new Date().toISOString(),
    });
    setUndoSnapshot(null);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-5 pb-24 md:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold rc-text">AI Chat Video Director</h1>
          <p className="text-sm rc-text-muted mt-1">
            Describe any edit in plain English or Hinglish. Review planned timeline changes first, then apply with 1 click.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {undoSnapshot && (
            <button
              type="button"
              onClick={handleUndoLastApply}
              className="min-h-[42px] px-3.5 rounded-xl rc-btn-secondary text-xs font-medium flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4 text-amber-400" />
              Undo Applied Edit
            </button>
          )}
          <button
            type="button"
            onClick={onOpenEditor}
            className="min-h-[42px] px-4 rounded-xl rc-btn-secondary text-xs font-medium flex items-center gap-2"
          >
            <Layers className="w-4 h-4 text-blue-500" />
            Open Timeline Editor
          </button>
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => handleSend(q)}
            className="px-3 py-1.5 rounded-lg rc-surface hover:border-blue-500/50 text-xs rc-text-secondary text-left transition-colors"
          >
            + {q}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Conversation Thread */}
      <div className="rc-surface rounded-2xl p-4 sm:p-5 space-y-4 max-h-[52vh] overflow-y-auto">
        {history.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] sm:max-w-[78%] rounded-2xl p-4 space-y-3 ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white'
                  : 'rc-elevated rc-text'
              }`}
            >
              <div className="flex items-center gap-2 text-[11px] opacity-80">
                {msg.role === 'user' ? (
                  <MessageSquare className="w-3.5 h-3.5" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                )}
                <span className="font-semibold">
                  {msg.role === 'user' ? 'You' : 'ReferenceCut AI Director'}
                </span>
              </div>

              <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>

              {msg.attachmentNames && msg.attachmentNames.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {msg.attachmentNames.map((n, i) => (
                    <span
                      key={`${n}-${i}`}
                      className="text-[11px] px-2 py-0.5 rounded bg-black/20 flex items-center gap-1"
                    >
                      <FileText className="w-3 h-3" /> {n}
                    </span>
                  ))}
                </div>
              )}

              {msg.pendingPatch && (
                <div className="rounded-xl rc-surface p-3.5 space-y-2.5 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold rc-text">
                      Preview Planned Changes ({msg.pendingPatch.operations.length})
                    </span>
                    {msg.applied && (
                      <span className="text-[11px] text-emerald-500 font-semibold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Applied
                      </span>
                    )}
                  </div>
                  <ul className="space-y-1 text-xs rc-text-secondary list-disc pl-4">
                    {msg.pendingPatch.diffLines.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                  {!msg.applied && (
                    <button
                      type="button"
                      onClick={() => handleApplyPatch(msg.id)}
                      className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Apply Changes to Project
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-xs rc-text-muted px-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
            Planning project edits from your prompt...
          </div>
        )}
      </div>

      {/* Inline Voice Recorder for voice commands / audio notes */}
      {showRecorder && <VoiceRecorder onVoiceReady={handleVoiceAttached} />}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="rc-surface rounded-2xl p-3 sm:p-4 space-y-3"
      >
        {attachmentNames.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {attachmentNames.map((n, idx) => (
              <span
                key={`${n}-${idx}`}
                className="text-xs px-2.5 py-1 rounded-lg rc-elevated flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5 text-blue-500" />
                {n}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Describe any edit: e.g. Trim silences, switch to 9:16, add opening title, warm color grade..."
            className="flex-1 min-h-[46px] px-4 rounded-xl rc-input text-sm"
          />
          <div className="flex items-center gap-2 shrink-0">
            <label
              title="Attach TXT, PDF, Video, or Audio"
              className="min-h-[46px] px-3.5 rounded-xl rc-btn-secondary flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            >
              <Paperclip className="w-4 h-4" />
              Attach
              <input
                type="file"
                multiple
                accept=".txt,.pdf,.md,.srt,video/*,audio/*,image/*"
                className="sr-only"
                onChange={(e) => handleAttachFiles(e.target.files)}
              />
            </label>
            <button
              type="button"
              onClick={() => setShowRecorder((s) => !s)}
              className={`min-h-[46px] px-3.5 rounded-xl text-xs font-medium flex items-center gap-1.5 ${
                showRecorder ? 'bg-red-600 text-white' : 'rc-btn-secondary'
              }`}
            >
              <Mic className="w-4 h-4" />
              Voice
            </button>
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="min-h-[46px] px-5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white flex items-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
