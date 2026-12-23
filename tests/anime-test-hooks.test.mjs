// tests/anime-test-hooks.test.mjs - the test-only hooks' pure behaviour.
// Run with: node tests/anime-test-hooks.test.mjs

import assert from 'node:assert/strict';
import { validateBlend, snapshotFrame, frameSummary, chooseBlendPath, faceTurnFor, faceShiftFor } from '../js/anime/test-hooks.js';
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


// --- the endpoint rule --------------------------------------------------

test('mix 0 chooses the plain source pose', () => {
  const path = chooseBlendPath({ from: 'standing_neutral', to: 'sitting', mix: 0 });
  assert.equal(path.mode, 'source');
  assert.equal(path.from, 'standing_neutral');
});

test('mix 1 chooses the plain destination pose', () => {
  const path = chooseBlendPath({ from: 'standing_neutral', to: 'sitting', mix: 1 });
  assert.equal(path.mode, 'destination');
  assert.equal(path.to, 'sitting');
});

test('every interior mix chooses the blended path', () => {
  for (const mix of [0.0001, 0.25, 0.49, 0.5, 0.51, 0.75, 0.9999]) {
    const path = chooseBlendPath({ from: 'standing_neutral', to: 'sitting', mix });
    assert.equal(path.mode, 'blend', String(mix));
    assert.equal(path.mix, mix);
  }
});

test('the reverse direction behaves the same way', () => {
  assert.equal(chooseBlendPath({ from: 'sitting', to: 'standing_neutral', mix: 0 }).mode, 'source');
  assert.equal(chooseBlendPath({ from: 'sitting', to: 'standing_neutral', mix: 1 }).mode, 'destination');
  assert.equal(chooseBlendPath({ from: 'sitting', to: 'standing_neutral', mix: 0.5 }).mode, 'blend');
});

test('out-of-range mixes clamp to the ends', () => {
  assert.equal(chooseBlendPath({ from: 'a', to: 'b', mix: -3 }).mode, 'source');
  assert.equal(chooseBlendPath({ from: 'a', to: 'b', mix: 9 }).mode, 'destination');
});

test('missing or invalid blend data keeps normal rendering', () => {
  assert.equal(chooseBlendPath(null).mode, 'none');
  assert.equal(chooseBlendPath({ from: '', to: 'b', mix: 0.5 }).mode, 'none');
  assert.equal(chooseBlendPath({ from: 'a', to: null, mix: 0.5 }).mode, 'none');
  assert.equal(chooseBlendPath({ from: 'a', to: 'b', mix: 'half' }).mode, 'none');
});

test('the rule is deterministic', () => {
  assert.deepEqual(
    chooseBlendPath({ from: 'a', to: 'b', mix: 0.5 }),
    chooseBlendPath({ from: 'a', to: 'b', mix: 0.5 }),
  );
});


// --- head facing --------------------------------------------------------

test('a look direction turns the face, not just the head', () => {
  assert.ok(faceTurnFor(0, 0, -16) < -0.4, 'left');
  assert.ok(faceTurnFor(0, 0, 16) > 0.4, 'right');
});

test('neutral faces straight ahead', () => {
  assert.equal(faceTurnFor(0, 0, 0), 0);
});

test('left and right facing are mirror images', () => {
  assert.equal(faceTurnFor(0, 0, -16), -faceTurnFor(0, 0, 16));
});

test('facing is clamped to a usable range', () => {
  assert.equal(faceTurnFor(0, 0, 400), 1);
  assert.equal(faceTurnFor(0, 0, -400), -1);
});

test('invalid facing input falls back to neutral', () => {
  assert.equal(faceTurnFor(undefined, undefined, undefined), 0);
  assert.equal(faceTurnFor('x', null, NaN), 0);
});

test('body turn and head look add together', () => {
  assert.ok(faceTurnFor(0.5, 0, 15) > faceTurnFor(0.5, 0, 0));
});

test('up and down move the face vertically', () => {
  assert.ok(faceShiftFor(-10, 0).y < 0, 'up moves the face up');
  assert.ok(faceShiftFor(10, 0).y > 0, 'down moves the face down');
  assert.equal(faceShiftFor(0, 0).y, 0);
});

test('the face shift is deterministic', () => {
  assert.deepEqual(faceShiftFor(-8, 12), faceShiftFor(-8, 12));
});

console.log('\n' + count + ' tests passed');
