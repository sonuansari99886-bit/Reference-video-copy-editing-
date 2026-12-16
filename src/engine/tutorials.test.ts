import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cuesToWebVtt,
  formatTutorialProgress,
  getActiveCueText,
  getAdjacentTutorials,
  HINDI_TUTORIALS,
  markTutorialCompleted,
  toggleTutorialCompleted,
  TUTORIAL_CATEGORIES,
} from './tutorials.ts';

test('contains all 24 unique Hindi tutorials across all 7 categories', () => {
  assert.equal(HINDI_TUTORIALS.length, 24);
  assert.equal(TUTORIAL_CATEGORIES.length, 7);

  const ids = new Set(HINDI_TUTORIALS.map((t) => t.id));
  const slugs = new Set(HINDI_TUTORIALS.map((t) => t.slug));
  const numbers = HINDI_TUTORIALS.map((t) => t.number);
  assert.equal(ids.size, 24);
  assert.equal(slugs.size, 24);
  assert.deepEqual(
    numbers,
    Array.from({ length: 24 }, (_, i) => i + 1),
  );

  for (const cat of TUTORIAL_CATEGORIES) {
    const count = HINDI_TUTORIALS.filter((t) => t.category === cat.id).length;
    assert.ok(count > 0, `Category ${cat.id} must have at least 1 lesson`);
  }

  for (const tut of HINDI_TUTORIALS) {
    assert.ok(tut.titleHi.length > 0);
    assert.ok(tut.stepsHi.length >= 3);
    assert.ok(tut.cues.length >= 2);
    assert.ok(tut.practiceTarget.labelHi.length > 0);
  }
});

test('cuesToWebVtt and getActiveCueText produce valid Hindi subtitles', () => {
  const sample = HINDI_TUTORIALS[0];
  const vtt = cuesToWebVtt(sample.cues);
  assert.ok(vtt.startsWith('WEBVTT\n'));
  assert.ok(vtt.includes('00:00:00.000 --> 00:00:04.500'));
  assert.ok(vtt.includes(sample.cues[0].text));

  assert.equal(getActiveCueText(sample.cues, 2.0), sample.cues[0].text);
  assert.equal(getActiveCueText(sample.cues, 999), '');
});

test('tutorial completion tracking and navigation helpers work accurately', () => {
  let done: string[] = [];
  done = markTutorialCompleted(done, 'tut-01');
  done = markTutorialCompleted(done, 'tut-01');
  assert.deepEqual(done, ['tut-01']);

  done = toggleTutorialCompleted(done, 'tut-02');
  assert.deepEqual(done, ['tut-01', 'tut-02']);
  done = toggleTutorialCompleted(done, 'tut-01');
  assert.deepEqual(done, ['tut-02']);

  const prog = formatTutorialProgress(['tut-01', 'tut-02', 'tut-999']);
  assert.equal(prog.completedCount, 2);
  assert.equal(prog.total, 24);
  assert.equal(prog.percent, 8);

  const firstNav = getAdjacentTutorials('tut-01');
  assert.equal(firstNav.prev, null);
  assert.equal(firstNav.next?.id, 'tut-02');

  const lastNav = getAdjacentTutorials('tut-24');
  assert.equal(lastNav.prev?.id, 'tut-23');
  assert.equal(lastNav.next, null);
});
