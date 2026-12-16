import { GoogleGenAI } from '@google/genai';
import type { ReferenceBlueprint, EditingIntensity } from '../src/engine/types.ts';
import { COLOR_LUTS } from '../src/engine/presets.ts';

function getApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || '';
}

let cachedKey = '';
let cachedAi: GoogleGenAI | null = null;
let cachedAudioAi: GoogleGenAI | null = null;

function getAi(): GoogleGenAI {
  const key = getApiKey();
  if (!cachedAi || cachedKey !== key) {
    cachedKey = key;
    cachedAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioAi = new GoogleGenAI({
      apiKey: key,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

function getAudioAi(): GoogleGenAI {
  getAi();
  return cachedAudioAi!;
}

export function isGeminiConfigured(): boolean {
  const key = getApiKey();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export interface ProbeSummary {
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
}

export async function analyzeReferenceWithGemini(params: {
  videoName: string;
  framesBase64: string[];
  probe: ProbeSummary;
  sceneTimes: number[];
  bpm: number;
  beatPositions: number[];
}): Promise<ReferenceBlueprint> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }

  const inputBlocks: Array<
    { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
  > = [];

  for (const b64 of params.framesBase64.slice(0, 4)) {
    inputBlocks.push({
      type: 'image',
      mime_type: 'image/jpeg',
      data: b64,
    });
  }

  inputBlocks.push({
    type: 'text',
    text: `Analyze this reference video's editing style from its representative keyframes and measured signal metrics.
Video Name: "${params.videoName}"
Duration: ${params.probe.duration.toFixed(2)}s
Resolution: ${params.probe.width}x${params.probe.height} @ ${params.probe.fps}fps
Detected Cut / Scene Change Timestamps (seconds): ${JSON.stringify(params.sceneTimes)}
Measured Audio Tempo (BPM): ${params.bpm}
Measured Beat Positions (seconds): ${JSON.stringify(params.beatPositions.slice(0, 24))}

Extract the editing style blueprint (do NOT copy creator identity, logos, or copyrighted assets—only structural pacing, transitions, camera motion, color grading characteristics, text style, and B-roll density).
Provide between 3 and 6 scenes covering 0s to ${params.probe.duration.toFixed(2)}s.`,
  });

  const interaction = await getAi().interactions.create({
    model: 'gemini-4-hydrogen',
    input: inputBlocks,
    system_instruction:
      'You are an expert film editor and colorist extracting an objective, reusable editing blueprint from a reference video.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          cutFrequency: { type: 'string', enum: ['slow', 'moderate', 'fast', 'rapid'] },
          avgShotDuration: { type: 'number' },
          brollDensity: { type: 'string', enum: ['low', 'medium', 'high'] },
          summary: { type: 'string' },
          colorMood: { type: 'string' },
          palette: { type: 'array', items: { type: 'string' } },
          grade: {
            type: 'object',
            properties: {
              exposure: { type: 'number' },
              brightness: { type: 'number' },
              contrast: { type: 'number' },
              saturation: { type: 'number' },
              temperature: { type: 'number' },
              tint: { type: 'number' },
              highlights: { type: 'number' },
              shadows: { type: 'number' },
              lutName: { type: 'string' },
            },
            required: ['exposure', 'brightness', 'contrast', 'saturation', 'temperature', 'tint', 'highlights', 'shadows', 'lutName'],
          },
          textStyle: {
            type: 'object',
            properties: {
              animation: { type: 'string', enum: ['none', 'fade', 'pop', 'slide-up', 'typewriter'] },
              placement: { type: 'string', enum: ['bottom', 'center', 'top'] },
              description: { type: 'string' },
            },
            required: ['animation', 'placement', 'description'],
          },
          scenes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                startTime: { type: 'number' },
                endTime: { type: 'number' },
                label: { type: 'string' },
                cameraMovement: {
                  type: 'string',
                  enum: ['static', 'push-in', 'pull-out', 'pan-left', 'pan-right', 'handheld'],
                },
                transition: {
                  type: 'string',
                  enum: ['none', 'fade', 'dissolve', 'slide-left', 'slide-right', 'zoom-in', 'zoom-out', 'blur', 'spin', 'wipe'],
                },
                zoomPattern: {
                  type: 'string',
                  enum: ['none', 'slow-zoom-in', 'punch-zoom', 'zoom-out'],
                },
                speedFactor: { type: 'number' },
                textOverlaySuggested: { type: 'string' },
                brollSuggested: { type: 'boolean' },
              },
              required: ['startTime', 'endTime', 'label', 'cameraMovement', 'transition', 'zoomPattern', 'speedFactor', 'brollSuggested'],
            },
          },
        },
        required: [
          'name',
          'cutFrequency',
          'avgShotDuration',
          'brollDensity',
          'summary',
          'colorMood',
          'palette',
          'grade',
          'textStyle',
          'scenes',
        ],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Empty response from Gemini reference analyzer.');
  }

  const parsed = JSON.parse(raw);
  const clampGrade = (val: unknown, min = -60, max = 60) =>
    Math.max(min, Math.min(max, Number(val) || 0));

  return {
    id: `bp-${Date.now()}`,
    name: String(parsed.name || `${params.videoName} Blueprint`),
    sourceVideoName: params.videoName,
    duration: Number(params.probe.duration.toFixed(2)),
    bpm: params.bpm,
    beatPositions: params.beatPositions,
    avgShotDuration: Math.max(0.5, Number(parsed.avgShotDuration) || 2.5),
    cutFrequency: parsed.cutFrequency || 'moderate',
    scenes: (Array.isArray(parsed.scenes) ? parsed.scenes : []).map((s: Record<string, unknown>, idx: number) => ({
      id: `sc-${idx + 1}`,
      startTime: Number(s.startTime) || 0,
      endTime: Number(s.endTime) || Math.min(params.probe.duration, (idx + 1) * 2.5),
      label: String(s.label || `Scene ${idx + 1}`),
      cameraMovement: (s.cameraMovement as ReferenceBlueprint['scenes'][0]['cameraMovement']) || 'push-in',
      transition: (s.transition as ReferenceBlueprint['scenes'][0]['transition']) || 'dissolve',
      zoomPattern: (s.zoomPattern as ReferenceBlueprint['scenes'][0]['zoomPattern']) || 'slow-zoom-in',
      speedFactor: Math.max(0.4, Math.min(2.5, Number(s.speedFactor) || 1)),
      textOverlaySuggested: s.textOverlaySuggested ? String(s.textOverlaySuggested) : undefined,
      brollSuggested: Boolean(s.brollSuggested),
    })),
    colorProfile: {
      palette: Array.isArray(parsed.palette) && parsed.palette.length > 0 ? parsed.palette.slice(0, 5) : ['#0E1424', '#2563EB', '#F59E0B', '#1E293B'],
      grade: {
        exposure: clampGrade(parsed.grade?.exposure, -45, 45),
        brightness: clampGrade(parsed.grade?.brightness, -45, 45),
        contrast: clampGrade(parsed.grade?.contrast, -45, 55),
        saturation: clampGrade(parsed.grade?.saturation, -80, 60),
        temperature: clampGrade(parsed.grade?.temperature, -50, 50),
        tint: clampGrade(parsed.grade?.tint, -40, 40),
        highlights: clampGrade(parsed.grade?.highlights, -45, 45),
        shadows: clampGrade(parsed.grade?.shadows, -45, 45),
        lutName: String(parsed.grade?.lutName || 'Reference Grade'),
      },
      mood: String(parsed.colorMood || 'Balanced cinematic contrast'),
    },
    textStyle: {
      animation: parsed.textStyle?.animation || 'slide-up',
      placement: parsed.textStyle?.placement || 'bottom',
      description: String(parsed.textStyle?.description || 'Clean geometric lower-third typography'),
    },
    brollDensity: parsed.brollDensity || 'medium',
    summary: String(parsed.summary || 'Extracted editing rhythm and color profile.'),
    analyzedAt: new Date().toISOString(),
    analysisSource: 'gemini-multimodal',
  };
}

export function buildHeuristicBlueprint(params: {
  videoName: string;
  probe: ProbeSummary;
  sceneTimes: number[];
  bpm: number;
  beatPositions: number[];
}): ReferenceBlueprint {
  const dur = Math.max(2, params.probe.duration);
  const boundaries = [0, ...params.sceneTimes.filter((t) => t > 0.6 && t < dur - 0.6), dur];
  const uniqueBoundaries = Array.from(new Set(boundaries.map((b) => Number(b.toFixed(2))))).sort((a, b) => a - b);
  if (uniqueBoundaries.length < 3) {
    const mid = Number((dur / 2).toFixed(2));
    uniqueBoundaries.splice(1, 0, mid);
  }
  const avgShot = dur / Math.max(1, uniqueBoundaries.length - 1);
  const cutFrequency = avgShot < 1.5 ? 'rapid' : avgShot < 2.6 ? 'fast' : avgShot < 4.5 ? 'moderate' : 'slow';

  const scenes = [];
  const zooms: Array<'slow-zoom-in' | 'punch-zoom' | 'zoom-out' | 'none'> = ['punch-zoom', 'slow-zoom-in', 'zoom-out', 'slow-zoom-in'];
  const transitions: Array<'zoom-in' | 'dissolve' | 'slide-left' | 'fade'> = ['zoom-in', 'dissolve', 'slide-left', 'fade'];
  for (let i = 0; i < uniqueBoundaries.length - 1; i++) {
    scenes.push({
      id: `sc-h-${i + 1}`,
      startTime: uniqueBoundaries[i],
      endTime: uniqueBoundaries[i + 1],
      label: i === 0 ? 'Opening Hook' : i === uniqueBoundaries.length - 2 ? 'Closing Shot' : `Cut Segment ${i + 1}`,
      cameraMovement: (i % 2 === 0 ? 'push-in' : 'pan-right') as 'push-in' | 'pan-right',
      transition: transitions[i % transitions.length],
      zoomPattern: zooms[i % zooms.length],
      speedFactor: i === 2 ? 0.8 : 1.0,
      textOverlaySuggested: i === 0 ? 'KEY MOMENT' : undefined,
      brollSuggested: i % 2 === 1,
    });
  }

  return {
    id: `bp-${Date.now()}`,
    name: `${params.videoName.replace(/\.[^.]+$/, '')} Style`,
    sourceVideoName: params.videoName,
    duration: Number(dur.toFixed(2)),
    bpm: params.bpm,
    beatPositions: params.beatPositions,
    avgShotDuration: Number(avgShot.toFixed(2)),
    cutFrequency,
    scenes,
    colorProfile: {
      palette: ['#0F172A', '#2563EB', '#F59E0B', '#334155'],
      grade: { ...COLOR_LUTS['Tokyo Night'] },
      mood: 'Measured signal-derived dynamic contrast',
    },
    textStyle: {
      animation: 'slide-up',
      placement: 'bottom',
      description: 'Crisp lower-third captions aligned to beat markers',
    },
    brollDensity: 'medium',
    summary: `Analyzed ${scenes.length} cut boundaries at ${params.bpm} BPM (${avgShot.toFixed(1)}s avg shot duration) using FFprobe & audio energy detection.`,
    analyzedAt: new Date().toISOString(),
    analysisSource: 'ffprobe-heuristic',
  };
}

export async function suggestBrollWithGemini(params: {
  scriptText: string;
  availableAssets: Array<{ id: string; name: string; kind: string }>;
}) {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }

  const interaction = await getAi().interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Break the following video script into 3-5 visual segments and suggest B-roll keywords and matching asset IDs if any fit.
Script:
"${params.scriptText}"

Available project media assets:
${JSON.stringify(params.availableAssets)}`,
    system_instruction:
      'You are an editorial video producer recommending relevant, copyright-safe B-roll footage concepts for a script.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            sentence: { type: 'string' },
            startTime: { type: 'number' },
            endTime: { type: 'number' },
            keywords: { type: 'array', items: { type: 'string' } },
            recommendedAssetId: { type: 'string' },
            reason: { type: 'string' },
          },
          required: ['sentence', 'startTime', 'endTime', 'keywords', 'reason'],
        },
      },
    },
  });

  const raw = interaction.output_text?.trim() || '[]';
  return JSON.parse(raw);
}

export async function planAiEditCopyWithGemini(params: {
  blueprintSummary: string;
  scriptText: string;
  intensity: EditingIntensity;
  clipNames: string[];
}) {
  if (!isGeminiConfigured()) return null;
  try {
    const interaction = await getAi().interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Given reference style: "${params.blueprintSummary}", intensity: "${params.intensity}", clips: ${JSON.stringify(params.clipNames)}, script: "${params.scriptText}". Suggest 2 concise punchy title card strings (max 4 words each) and a brief editing note.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            titles: { type: 'array', items: { type: 'string' } },
            editingNote: { type: 'string' },
          },
          required: ['titles', 'editingNote'],
        },
      },
    });
    return JSON.parse(interaction.output_text?.trim() || '{}');
  } catch {
    return null;
  }
}

export async function transcribeAudioWithGemini(base64Audio: string, mimeType: string): Promise<string> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }

  const interaction = await getAudioAi().interactions.create({
    model: 'gemini-3.5-transcribe',
    input: [
      {
        type: 'audio',
        data: base64Audio,
        mime_type: mimeType,
      },
      {
        type: 'text',
        text: 'Transcribe this audio accurately with natural sentence punctuation.',
      },
    ],
    store: false,
  });

  return interaction.output_text?.trim() || '';
}

export async function generateSpeechWithGemini(params: {
  text: string;
  voice?: string;
  style?: string;
}): Promise<{ wavBase64: string; mimeType: string }> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }

  const interaction = await getAudioAi().interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: params.text,
        annotations: [
          {
            type: 'speech_metadata',
            style: params.style || 'Clear, crisp documentary narrator',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'en-US',
          voice: params.voice || 'Kore',
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Gemini TTS did not return audio data.');
  }
  return {
    wavBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

export async function chatEditWithGemini(params: {
  prompt: string;
  projectSummary: string;
  attachmentText?: string;
  historyText?: string;
}): Promise<{
  reply: string;
  summary: string;
  diffLines: string[];
  operations: Array<Record<string, unknown>>;
} | null> {
  if (!isGeminiConfigured()) return null;
  try {
    const interaction = await getAi().interactions.create({
      model: 'gemini-4-hydrogen',
      input: `User request: "${params.prompt}"
Active project state: ${params.projectSummary}
${params.attachmentText ? `Attached document / transcript context:\n${params.attachmentText.slice(0, 4000)}` : ''}
${params.historyText ? `Recent chat context:\n${params.historyText.slice(0, 1200)}` : ''}

Return a conversational response plus structured timeline operations that the app can preview and apply safely. Allowed operation types:
- set_aspect_ratio: { type: "set_aspect_ratio", aspectRatio: "16:9"|"9:16"|"1:1" }
- set_color_grade: { type: "set_color_grade", lutName: "Tokyo Night"|"Golden Alpine"|"Matte Editorial"|"High-Contrast Mono"|"Natural", grade: { contrast, saturation, temperature, exposure } }
- trim_silences: { type: "trim_silences", minGapSec: 0.2 }
- add_text_overlay: { type: "add_text_overlay", text: string, startTime: number, duration: number, animation: "fade"|"pop"|"slide-up"|"word-by-word" }
- add_motion_graphic: { type: "add_motion_graphic", templateId: "title-reveal"|"lower-third"|"cinematic-intro"|"subscribe-outro", title: string, subtitle: string, startTime: number, duration: number }
- add_captions: { type: "add_captions", lines: string[] }
- set_clip_speed: { type: "set_clip_speed", speed: number, speedRamp: "uniform"|"hero-slowmo"|"flash-ramp"|"smooth-decel"|"ramp-up" }
- apply_effect: { type: "apply_effect", effectPreset: "none"|"blur"|"glow"|"film-grain"|"camera-shake"|"motion-blur", sharpen: number }
- set_script: { type: "set_script", scriptText: string }`,
      system_instruction: 'You are ReferenceCut AI Video Copilot. Convert user editing instructions into safe, accurate multi-track timeline patches.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string' },
            summary: { type: 'string' },
            diffLines: { type: 'array', items: { type: 'string' } },
            operations: { type: 'array', items: { type: 'object' } },
          },
          required: ['reply', 'summary', 'diffLines', 'operations'],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function planDocumentaryWithGemini(params: {
  topic: string;
  templateId: 'history' | 'science' | 'biography' | 'investigative';
  sourceText?: string;
  targetMinutes?: number;
}) {
  if (!isGeminiConfigured()) return null;
  try {
    const interaction = await getAi().interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Create a structured documentary production plan for topic: "${params.topic}" (Template: ${params.templateId}, Target length: ${params.targetMinutes || 2} minutes).
${params.sourceText ? `Research / Script Reference:\n${params.sourceText.slice(0, 5000)}` : ''}
Provide 4 chapters, 4 historical timeline milestones, 3 interview questions, musicMood, and title.`,
      system_instruction: 'You are a documentary filmmaker and script editor creating structured chaptered documentary plans.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            musicMood: { type: 'string' },
            interviewPrompts: { type: 'array', items: { type: 'string' } },
            historicalTimeline: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  year: { type: 'string' },
                  headline: { type: 'string' },
                  summary: { type: 'string' },
                  durationSec: { type: 'number' },
                },
                required: ['year', 'headline', 'summary', 'durationSec'],
              },
            },
            chapters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  narration: { type: 'string' },
                  brollKeyword: { type: 'string' },
                  durationSec: { type: 'number' },
                },
                required: ['title', 'narration', 'brollKeyword', 'durationSec'],
              },
            },
          },
          required: ['title', 'musicMood', 'interviewPrompts', 'historicalTimeline', 'chapters'],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

