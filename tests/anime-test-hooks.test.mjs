// tests/anime-test-hooks.test.mjs - the test-only hooks' pure behaviour.
// Run with: node tests/anime-test-hooks.test.mjs

import assert from 'node:assert/strict';
import { validateBlend, snapshotFrame, frameSummary } from '../js/anime/test-hooks.js';
import { isPose } from '../js/anime/pose-system.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

test('a good blend is accepted', () => {
  const out = validateBlend('standing_neutral', 'walking', 0.5, isPose);
  assert.equal(out.ok, true);
  assert.equal(out.blend.mix, 0.5);
});

test('the mix is clamped to 0 and 1', () => {
  assert.equal(validateBlend('standing_neutral', 'walking', -3, isPose).blend.mix, 0);
  assert.equal(validateBlend('standing_neutral', 'walking', 4, isPose).blend.mix, 1);
});

test('mix values 0, 0.5 and 1 all work', () => {
  for (const mix of [0, 0.5, 1]) {
    const out = validateBlend('standing_neutral', 'running', mix, isPose);
    assert.equal(out.ok, true);
    assert.equal(out.blend.mix, mix);
  }
});

test('an unknown pose is refused with its name', () => {
  const out = validateBlend('moonwalk', 'walking', 0.5, isPose);
  assert.equal(out.ok, false);
  assert.ok(/moonwalk/.test(out.error), out.error);
});

test('a missing pose is refused', () => {
  assert.equal(validateBlend('', 'walking', 0.5, isPose).ok, false);
  assert.equal(validateBlend('walking', null, 0.5, isPose).ok, false);
});

test('a non-numeric mix is refused', () => {
  assert.equal(validateBlend('standing_neutral', 'walking', 'half', isPose).ok, false);
  assert.equal(validateBlend('standing_neutral', 'walking', undefined, isPose).ok, false);
});

test('the same request always gives the same result', () => {
  assert.deepEqual(
    validateBlend('sitting', 'standing_neutral', 0.25, isPose),
    validateBlend('sitting', 'standing_neutral', 0.25, isPose),
  );
});

test('no frame yet is reported safely', () => {
  assert.deepEqual(snapshotFrame(null), { available: false, reason: 'No frame has been drawn yet.' });
  assert.equal(snapshotFrame({ available: false, reason: 'nothing' }).available, false);
});

test('a snapshot is a copy, not the original', () => {
  const frame = { available: true, drawn: [{ id: 'CHAR_001', drawn: true }] };
  const copy = snapshotFrame(frame);
  copy.drawn[0].id = 'CHANGED';
  assert.equal(frame.drawn[0].id, 'CHAR_001');
});

test('a frame summary names both characters', () => {
  const summary = frameSummary({
    available: true, sceneCharacters: 2, frameCharacters: 2,
    drawn: [
      { id: 'CHAR_GABBAR', drawn: true, hasLook: true },
      { id: 'CHAR_002', drawn: true, hasLook: false },
    ],
  });
  assert.deepEqual(summary.ids, ['CHAR_GABBAR', 'CHAR_002']);
  assert.equal(summary.completed, 2);
  assert.deepEqual(summary.withoutDesign, ['CHAR_002']);
});

test('a frame summary reports a character with no design', () => {
  const summary = frameSummary({
    available: true, sceneCharacters: 2, frameCharacters: 2,
    drawn: [{ id: 'CHAR_001', drawn: true, hasLook: true }, { id: 'CHAR_009', drawn: false }],
  });
  assert.deepEqual(summary.missingDesign, ['CHAR_009']);
  assert.equal(summary.completed, 1);
});

test('an empty or unavailable frame summarises safely', () => {
  assert.deepEqual(frameSummary(null), { available: false, characters: [] });
  assert.equal(frameSummary({ available: true }).drawn, 0);
});

console.log('\n' + count + ' tests passed');
