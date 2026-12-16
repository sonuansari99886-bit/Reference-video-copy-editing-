import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyProjectPatch,
  assembleDocumentaryProject,
  buildLocalChatEditPatch,
  createMotionGraphicClip,
  createTypographyClip,
  reorderClipTrack,
  trimSilencesFromProject,
} from './projectOps.ts';
import { createBlankProject, getResolutionDimensions } from './timelineMath.ts';
import type { DocumentaryPlan, MediaAsset } from './types.ts';

test('getResolutionDimensions supports 2K, 4K, and custom dimensions', () => {
  assert.deepEqual(getResolutionDimensions('2k', '16:9'), { width: 2560, height: 1440 });
  assert.deepEqual(getResolutionDimensions('4k', '16:9'), { width: 3840, height: 2160 });
  assert.deepEqual(getResolutionDimensions('4k', '9:16'), { width: 2160, height: 3840 });
  assert.deepEqual(getResolutionDimensions('custom', 'custom', 1365, 769), { width: 1364, height: 768 });
});

test('trimSilencesFromProject closes dead air gaps cleanly', () => {
  const proj = createBlankProject('Silence Test');
  proj.clips = [
    {
      ...createTypographyClip({ text: 'A', startTime: 0, duration: 2 }),
      id: 'm1',
      trackId: 'track-main',
    },
    {
      ...createTypographyClip({ text: 'B', startTime: 4.5, duration: 2 }),
      id: 'm2',
      trackId: 'track-main',
    },
  ];
  const { project: trimmed, removedSec, trimmedClips } = trimSilencesFromProject(proj, 0.25);
  assert.equal(trimmedClips, 1);
  assert.equal(removedSec, 2.5);
  assert.equal(trimmed.clips[1].startTime, 2);
});

test('buildLocalChatEditPatch and applyProjectPatch execute multi-op edits', () => {
  const proj = createBlankProject('Chat Edit Test');
  proj.clips.push({
    ...createTypographyClip({ text: 'Clip 1', startTime: 0, duration: 3 }),
    id: 'main-1',
    trackId: 'track-main',
  });

  const result = buildLocalChatEditPatch(
    'Switch to 9:16 vertical, apply Tokyo Night color grade, add title "Future Cut", and slow motion',
    proj,
  );
  assert.ok(result.patch, 'Expected a structured ProjectEditPatch');
  const updated = applyProjectPatch(proj, result.patch!);
  assert.equal(updated.aspectRatio, '9:16');
  assert.equal(updated.clips[0].colorGrade.lutName, 'Tokyo Night');
  assert.equal(updated.clips[0].speed, 0.65);
  assert.ok(updated.clips.some((c) => c.textConfig?.text === 'Future Cut'));
});

test('createMotionGraphicClip and reorderClipTrack work deterministically', () => {
  const proj = createBlankProject('Reorder Test');
  const mg = createMotionGraphicClip({
    templateId: 'lower-third',
    title: 'Dr. Vikram Sarabhai',
    subtitle: 'ISRO Pioneer',
  });
  proj.clips.push(mg);
  assert.equal(mg.trackId, 'track-text');
  const moved = reorderClipTrack(proj, mg.id, 'track-broll');
  assert.equal(moved.clips[0].trackId, 'track-broll');
});

test('assembleDocumentaryProject builds chapters, lower thirds, and captions', () => {
  const proj = createBlankProject('Doc Project');
  const assets: MediaAsset[] = [
    {
      id: 'vid-1',
      name: 'Archive Reel.mp4',
      kind: 'video',
      url: '/samples/a.mp4',
      duration: 6,
      source: 'sample',
    },
  ];
  const plan: DocumentaryPlan = {
    id: 'doc-1',
    templateId: 'history',
    title: 'Dawn of Spaceflight',
    topic: 'History of Orbital Rockets',
    historicalTimeline: [
      { year: '1957', headline: 'Sputnik 1', summary: 'First artificial satellite orbits Earth.', durationSec: 5 },
    ],
    chapters: [
      {
        id: 'c1',
        title: 'Early Pioneers',
        narration: 'In 1957 the space age began.',
        brollKeyword: 'rocket launch',
        durationSec: 5,
      },
    ],
    interviewPrompts: ['What inspired the first rocket engineers?'],
    musicMood: 'Ambient orchestral',
    narratorVoice: 'Charon',
  };

  const docProj = assembleDocumentaryProject(proj, plan, assets);
  assert.equal(docProj.name, 'Dawn of Spaceflight');
  assert.ok(docProj.clips.some((c) => c.motionGraphic?.templateId === 'cinematic-intro'));
  assert.ok(docProj.clips.some((c) => c.motionGraphic?.templateId === 'lower-third'));
  assert.equal(docProj.captions.length, 1);
});
