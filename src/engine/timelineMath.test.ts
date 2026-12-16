import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTimelineFromBlueprint,
  estimateExportFileSizeBytes,
  exportToSrt,
  formatTimecode,
  getProjectDuration,
  getResolutionDimensions,
  interpolateKeyframes,
  mapTimelineToSourceTime,
  parseSrt,
  snapTimeToBeats,
  splitClipAtTime,
} from './timelineMath.ts';
import { DEFAULT_COLOR_GRADE, DEFAULT_MASK, SAVED_STYLE_TEMPLATES } from './presets.ts';
import type { Keyframe, MediaAsset, TimelineClip } from './types.ts';

test('formatTimecode formats seconds cleanly with hundredths', () => {
  assert.equal(formatTimecode(0), '00:00.00');
  assert.equal(formatTimecode(65.5), '01:05.50');
  assert.equal(formatTimecode(-4), '00:00.00');
});

test('exportToSrt and parseSrt round-trip captions accurately', () => {
  const captions = [
    { id: 'c1', startTime: 0.5, endTime: 2.25, text: 'Technology shapes our world.', position: 'bottom' as const },
    { id: 'c2', startTime: 2.5, endTime: 5.0, text: 'Edit with precision.', position: 'bottom' as const },
  ];
  const srt = exportToSrt(captions);
  assert.match(srt, /00:00:00,500 --> 00:00:02,250/);
  const parsed = parseSrt(srt);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].text, 'Technology shapes our world.');
  assert.equal(parsed[1].startTime, 2.5);
});

test('interpolateKeyframes interpolates linear and eased keyframes accurately', () => {
  const keyframes: Keyframe[] = [
    { id: 'k1', time: 0, property: 'scale', value: 1.0, easing: 'linear' },
    { id: 'k2', time: 2, property: 'scale', value: 1.5, easing: 'linear' },
  ];
  assert.equal(interpolateKeyframes(keyframes, 'scale', -1, 1), 1.0);
  assert.equal(interpolateKeyframes(keyframes, 'scale', 1, 1), 1.25);
  assert.equal(interpolateKeyframes(keyframes, 'scale', 3, 1), 1.5);
  assert.equal(interpolateKeyframes(keyframes, 'opacity', 1, 0.8), 0.8);
});

test('splitClipAtTime splits clip and partitions keyframes accurately', () => {
  const clip: TimelineClip = {
    id: 'clip-1',
    assetId: 'asset-1',
    trackId: 'track-main',
    name: 'Main Shot',
    startTime: 2,
    duration: 6,
    sourceStart: 1,
    speed: 1,
    speedRamp: 'uniform',
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    opacity: 1,
    keyframes: [
      { id: 'kf1', time: 1, property: 'scale', value: 1.1, easing: 'linear' },
      { id: 'kf2', time: 4, property: 'scale', value: 1.4, easing: 'ease-out' },
    ],
    transitionIn: 'fade',
    transitionInDuration: 0.3,
    transitionOut: 'fade',
    transitionOutDuration: 0.3,
    colorGrade: DEFAULT_COLOR_GRADE,
    mask: DEFAULT_MASK,
  };

  const result = splitClipAtTime(clip, 5, 'clip-2');
  assert.ok(result);
  const [left, right] = result;
  assert.equal(left.duration, 3);
  assert.equal(left.keyframes.length, 1);
  assert.equal(right.startTime, 5);
  assert.equal(right.duration, 3);
  assert.equal(right.sourceStart, 4);
  assert.equal(right.keyframes.length, 1);
  assert.equal(right.keyframes[0].time, 1);

  assert.equal(splitClipAtTime(clip, 2.05, 'clip-x'), null);
});

test('mapTimelineToSourceTime maps speed-ramped playback monotonically', () => {
  const t1 = mapTimelineToSourceTime(1, 4, 0, 1, 'hero-slowmo');
  const t2 = mapTimelineToSourceTime(3, 4, 0, 1, 'hero-slowmo');
  assert.ok(t2 > t1);
});

test('snapTimeToBeats snaps within threshold and leaves distant times unchanged', () => {
  const beats = [0, 0.5, 1.0, 1.5, 2.0];
  assert.equal(snapTimeToBeats(1.09, beats, 0.15), 1.0);
  assert.equal(snapTimeToBeats(1.25, beats, 0.15), 1.25);
});

test('getResolutionDimensions and file size estimation handle 9:16, 16:9, and 1:1', () => {
  assert.deepEqual(getResolutionDimensions('1080p', '16:9'), { width: 1920, height: 1080 });
  assert.deepEqual(getResolutionDimensions('1080p', '9:16'), { width: 1080, height: 1920 });
  assert.deepEqual(getResolutionDimensions('720p', '1:1'), { width: 720, height: 720 });
  assert.ok(estimateExportFileSizeBytes(10, '1080p', 30) > estimateExportFileSizeBytes(10, '480p', 30));
});

test('buildTimelineFromBlueprint creates multi-track clips and timed captions', () => {
  const mainAssets: MediaAsset[] = [
    { id: 'a1', name: 'Clip 1', kind: 'video', url: '/s1.mp4', duration: 6, source: 'sample' },
  ];
  const brollAssets: MediaAsset[] = [
    { id: 'b1', name: 'B-Roll 1', kind: 'video', url: '/s2.mp4', duration: 4, source: 'sample' },
  ];
  const { clips, captions } = buildTimelineFromBlueprint({
    blueprint: SAVED_STYLE_TEMPLATES[0],
    mainAssets,
    brollAssets,
    scriptText: 'Technology moves fast. Create videos with rhythm.',
    intensity: 'balanced',
    targetDuration: 10,
  });

  assert.ok(clips.some((c) => c.trackId === 'track-main'));
  assert.ok(clips.some((c) => c.trackId === 'track-broll'));
  assert.equal(captions.length, 2);
  assert.ok(getProjectDuration(clips, captions) >= 9.5);
});
