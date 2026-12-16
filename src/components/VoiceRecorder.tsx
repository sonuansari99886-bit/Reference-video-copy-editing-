import { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, RotateCcw, Square, Trash2, Upload } from 'lucide-react';
import type { MediaAsset } from '../engine/types';
import { uploadMediaFile } from '../utils/api';
import { formatTimecode } from '../engine/timelineMath';

interface VoiceRecorderProps {
  onVoiceReady: (asset: MediaAsset) => void;
}

export function VoiceRecorder({ onVoiceReady }: VoiceRecorderProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'paused' | 'recorded'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [uploading, setUploading] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopMetersAndStream = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => undefined);
    }
    audioCtxRef.current = null;
    setLevel(0);
  };

  useEffect(() => {
    return () => {
      stopMetersAndStream();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const startLevelLoop = () => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let maxDev = 0;
      for (let i = 0; i < data.length; i++) {
        const dev = Math.abs(data[i] - 128) / 128;
        if (dev > maxDev) maxDev = dev;
      }
      setLevel(Math.min(1, maxDev * 2.2));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleStart = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('In-browser audio recording is not supported in this browser. Upload an MP3 or WAV file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      analyserRef.current = analyser;
      startLevelLoop();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        setRecordedBlob(blob);
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        setAudioUrl(URL.createObjectURL(blob));
        setStatus('recorded');
        stopMetersAndStream();
      };

      recorder.start(200);
      recorderRef.current = recorder;
      setElapsed(0);
      setStatus('recording');
      timerRef.current = window.setInterval(() => {
        setElapsed((prev) => Number((prev + 0.1).toFixed(1)));
      }, 100);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Microphone permission denied or unavailable (${err.message}).`
          : 'Microphone permission denied.',
      );
    }
  };

  const handlePause = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.pause();
      if (timerRef.current) window.clearInterval(timerRef.current);
      setStatus('paused');
    }
  };

  const handleResume = () => {
    if (recorderRef.current && recorderRef.current.state === 'paused') {
      recorderRef.current.resume();
      timerRef.current = window.setInterval(() => {
        setElapsed((prev) => Number((prev + 0.1).toFixed(1)));
      }, 100);
      setStatus('recording');
    }
  };

  const handleStop = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleDelete = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setRecordedBlob(null);
    setElapsed(0);
    setStatus('idle');
    setError(null);
  };

  const handleSaveToProject = async () => {
    if (!recordedBlob) return;
    setUploading(true);
    setError(null);
    try {
      const asset = await uploadMediaFile(
        recordedBlob,
        `Voice_Take_${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.webm`,
        'recording',
      );
      onVoiceReady(asset);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save recording.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-xl bg-[#0F1117] border border-[#262A38] p-4 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-semibold text-[#F1F3F8]">In-App Voice Recorder</h4>
          <p className="text-xs text-slate-400">Record, pause, preview, and attach narration directly to A1 Voiceover.</p>
        </div>
        <span className="text-sm font-mono text-blue-400 tabular-nums">{formatTimecode(elapsed)}</span>
      </div>

      {/* Live Input Meter */}
      <div className="h-2 w-full rounded-full bg-[#1B1F2B] overflow-hidden" aria-hidden="true">
        <div
          className="h-full bg-blue-500 transition-all duration-75"
          style={{ width: `${Math.round(level * 100)}%` }}
        />
      </div>

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-300" role="alert">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {status === 'idle' && (
          <button
            type="button"
            onClick={handleStart}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-semibold text-white flex items-center gap-2 transition-colors"
          >
            <Mic className="w-4 h-4" aria-hidden="true" />
            Record Voice
          </button>
        )}

        {status === 'recording' && (
          <>
            <button
              type="button"
              onClick={handlePause}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1C202E] hover:bg-[#262B3D] text-xs font-medium text-white flex items-center gap-2"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
              Pause
            </button>
            <button
              type="button"
              onClick={handleStop}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-2"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              Stop Recording
            </button>
          </>
        )}

        {status === 'paused' && (
          <>
            <button
              type="button"
              onClick={handleResume}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-semibold text-white flex items-center gap-2"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              Resume
            </button>
            <button
              type="button"
              onClick={handleStop}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-2"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              Stop
            </button>
          </>
        )}

        {status === 'recorded' && audioUrl && (
          <div className="w-full space-y-3">
            <audio ref={previewAudioRef} src={audioUrl} controls className="w-full h-10" />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={handleSaveToProject}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-2"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                {uploading ? 'Attaching...' : 'Attach to Project'}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDelete();
                  handleStart();
                }}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#1C202E] hover:bg-[#262B3D] text-xs font-medium text-slate-200 flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Re-record
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#1C202E] hover:text-red-400 text-xs font-medium text-slate-300 flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                Delete
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
