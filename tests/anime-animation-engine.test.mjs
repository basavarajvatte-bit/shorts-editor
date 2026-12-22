// tests/anime-animation-engine.test.mjs - the animation engine.
// Run with: node tests/anime-animation-engine.test.mjs

import assert from 'node:assert/strict';
import {
  stateAt, drawStateAt, addKeyframe, removeKeyframe, sortKeys,
  normaliseKeyframe, sceneLimitations,
} from '../js/anime/animation-engine.js';
import { expressionNumbers } from '../js/anime/expression-system.js';
import { getPose } from '../js/anime/pose-system.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

function scene(cast, keys) {
  return { id: 's1', number: 1, characters: cast, keyframes: keys };
}

const THREE_KEYS = [
  { t: 0, characterId: 'CHAR_001', pose: 'standing_neutral', expression: 'neutral' },
  { t: 2, characterId: 'CHAR_001', pose: 'looking_right', expression: 'confused' },
  { t: 4, characterId: 'CHAR_001', pose: 'leaning_forward', expression: 'angry' },
];

// --- the basics --------------------------------------------------------

test('a scene with no characters says so', () => {
  const state = stateAt(scene([], []), 0);
  assert.equal(state.characters.length, 0);
  assert.ok(state.warnings.length >= 1);
});

test('a character with no keyframes holds a neutral pose', () => {
  const state = stateAt(scene(['CHAR_001'], []), 3);
  assert.equal(state.characters[0].expression, 'neutral');
  assert.equal(state.characters[0].pose, 'standing_neutral');
});

test('the same time gives the same answer, always', () => {
  const one = stateAt(scene(['CHAR_001'], THREE_KEYS), 1.7);
  const two = stateAt(scene(['CHAR_001'], THREE_KEYS), 1.7);
  assert.deepEqual(one, two);
});

test('seeking backwards gives the same answer as seeking forwards', () => {
  const forward = [0, 0.5, 1, 1.5, 2, 3, 4].map((t) => stateAt(scene(['CHAR_001'], THREE_KEYS), t));
  const backward = [4, 3, 2, 1.5, 1, 0.5, 0].map((t) => stateAt(scene(['CHAR_001'], THREE_KEYS), t)).reverse();
  assert.deepEqual(forward, backward);
});

test('nothing is random', () => {
  const first = stateAt(scene(['CHAR_001'], THREE_KEYS), 2.5).characters[0];
  for (let attempt = 0; attempt < 5; attempt++) {
    const again = stateAt(scene(['CHAR_001'], THREE_KEYS), 2.5).characters[0];
    assert.deepEqual(again, first);
  }
});

// --- keyframes ---------------------------------------------------------

test('before the first key the first key holds', () => {
  const state = stateAt(scene(['CHAR_001'], THREE_KEYS), -5);
  assert.equal(state.characters[0].pose, 'standing_neutral');
});

test('after the last key the last key holds', () => {
  const state = stateAt(scene(['CHAR_001'], THREE_KEYS), 99);
  assert.equal(state.characters[0].pose, 'leaning_forward');
  assert.equal(state.characters[0].expression, 'angry');
});

test('exactly on a key gives that key', () => {
  const state = stateAt(scene(['CHAR_001'], THREE_KEYS), 2);
  assert.equal(state.characters[0].expression, 'confused');
});

test('between two keys the values are in between', () => {
  const atOne = stateAt(scene(['CHAR_001'], THREE_KEYS), 1).characters[0];
  const neutral = expressionNumbers('neutral');
  const confused = expressionNumbers('confused');
  assert.ok(atOne.expressionNumbers.browLift >= Math.min(neutral.browLift, confused.browLift) - 1e-9);
  assert.ok(atOne.expressionNumbers.browLift <= Math.max(neutral.browLift, confused.browLift) + 1e-9);
});

test('the pose blends between keys', () => {
  const state = stateAt(scene(['CHAR_001'], THREE_KEYS), 3).characters[0];
  const right = getPose('looking_right').body.lean;
  const forward = getPose('leaning_forward').body.lean;
  assert.ok(state.poseNumbers.lean >= Math.min(right, forward) - 1e-9);
  assert.ok(state.poseNumbers.lean <= Math.max(right, forward) + 1e-9);
});

test('a short transition finishes early and then holds', () => {
  const keys = [
    { t: 0, characterId: 'CHAR_001', expression: 'neutral', transition: 0.2 },
    { t: 2, characterId: 'CHAR_001', expression: 'angry', transition: 0.2 },
  ];
  const early = stateAt(scene(['CHAR_001'], keys), 0.1).characters[0];
  const settled = stateAt(scene(['CHAR_001'], keys), 1).characters[0];
  const angry = expressionNumbers('angry');
  assert.ok(Math.abs(settled.expressionNumbers.browTilt - angry.browTilt) < 1e-9, String(settled.expressionNumbers.browTilt));
  assert.ok(early.expressionNumbers.browTilt > angry.browTilt, 'it moved too fast');
});

test('keys out of order are sorted', () => {
  const keys = sortKeys([
    { t: 4, characterId: 'A', expression: 'angry' },
    { t: 0, characterId: 'A', expression: 'neutral' },
    { t: 2, characterId: 'A', expression: 'happy' },
  ]);
  assert.deepEqual(keys.map((key) => key.t), [0, 2, 4]);
});

test('a key with no character is dropped', () => {
  assert.equal(sortKeys([{ t: 1, expression: 'happy' }]).length, 0);
});

test('a rubbish time becomes zero', () => {
  assert.equal(normaliseKeyframe({ t: 'later', characterId: 'A' }).t, 0);
  assert.equal(normaliseKeyframe({ t: -3, characterId: 'A' }).t, 0);
});

test('an unknown pose or expression in a key falls back safely', () => {
  const key = normaliseKeyframe({ t: 1, characterId: 'A', pose: 'moonwalk', expression: 'smug' });
  assert.equal(key.pose, null);
  assert.equal(key.expression, null);
});

// --- several characters ------------------------------------------------

test('two characters animate separately', () => {
  const keys = [
    { t: 0, characterId: 'CHAR_001', expression: 'neutral', pose: 'standing_neutral' },
    { t: 2, characterId: 'CHAR_001', expression: 'angry', pose: 'leaning_forward' },
    { t: 0, characterId: 'CHAR_002', expression: 'happy', pose: 'sitting' },
    { t: 2, characterId: 'CHAR_002', expression: 'sad', pose: 'crying_posture' },
  ];
  const state = stateAt(scene(['CHAR_001', 'CHAR_002'], keys), 2);
  assert.equal(state.characters.length, 2);
  assert.equal(state.characters[0].expression, 'angry');
  assert.equal(state.characters[1].expression, 'sad');
});

test('a character with no keys sits beside one that has them', () => {
  const keys = [{ t: 0, characterId: 'CHAR_001', expression: 'happy' }];
  const state = stateAt(scene(['CHAR_001', 'CHAR_002'], keys), 1);
  assert.equal(state.characters[1].expression, 'neutral');
});

// --- positions ---------------------------------------------------------

test('stage positions move over the transition, then hold', () => {
  const keys = [
    { t: 0, characterId: 'A', x: 100, y: 400, transition: 2 },
    { t: 2, characterId: 'A', x: 260, y: 400, transition: 2 },
  ];
  const middle = stateAt(scene(['A'], keys), 1).characters[0];
  assert.ok(middle.x > 100 && middle.x < 260, String(middle.x));

  // A short transition arrives quickly and then waits, which is the point of
  // limited animation.
  const quick = [
    { t: 0, characterId: 'A', x: 100, transition: 0.2 },
    { t: 2, characterId: 'A', x: 260, transition: 0.2 },
  ];
  const arrived = stateAt(scene(['A'], quick), 1).characters[0];
  assert.equal(Math.round(arrived.x), 260);
});

test('a pose can move the character on the stage', () => {
  const keys = [{ t: 0, characterId: 'A', pose: 'sitting' }];
  const state = stateAt(scene(['A'], keys), 0).characters[0];
  assert.equal(state.y, 400 + getPose('sitting').stage.dy);
});

// --- drawing state -----------------------------------------------------

test('the drawing state carries the face numbers', () => {
  const state = drawStateAt(scene(['CHAR_001'], THREE_KEYS), 4);
  const face = state.characters[0].draw;
  assert.ok(face.browTilt < 0, 'angry brows');
  assert.ok(typeof face.mouthCurve === 'number');
});

test('talking opens the mouth even under a neutral expression', () => {
  const state = drawStateAt(scene(['CHAR_001'], THREE_KEYS), 0, { mouth: 0.9 });
  assert.equal(state.characters[0].draw.mouth, 0.9);
});

test('lip-sync still wins when the expression would open wider', () => {
  const keys = [{ t: 0, characterId: 'A', expression: 'shocked' }];
  const quiet = drawStateAt(scene(['A'], keys), 0, { mouth: 0.1 });
  assert.equal(quiet.characters[0].draw.mouth, Math.max(0.1, expressionNumbers('shocked').mouthOpen));
});

// --- editing -----------------------------------------------------------

test('a keyframe can be added', () => {
  const before = scene(['A'], []);
  const after = addKeyframe(before, { t: 1, characterId: 'A', expression: 'happy' });
  assert.equal(after.keyframes.length, 1);
  assert.equal(before.keyframes.length, 0, 'the original scene was changed');
});

test('a keyframe at the same time replaces the old one', () => {
  const base = addKeyframe(scene(['A'], []), { t: 1, characterId: 'A', expression: 'happy' });
  const changed = addKeyframe(base, { t: 1, characterId: 'A', expression: 'sad' });
  assert.equal(changed.keyframes.length, 1);
  assert.equal(changed.keyframes[0].expression, 'sad');
});

test('a keyframe can be removed', () => {
  const base = addKeyframe(scene(['A'], []), { t: 1, characterId: 'A', expression: 'happy' });
  const after = removeKeyframe(base, 'A', 1);
  assert.equal(after.keyframes.length, 0);
});

test('what a scene cannot show is reported', () => {
  const lines = sceneLimitations(scene(['A'], [{ t: 0, characterId: 'A', pose: 'sitting' }]));
  assert.ok(lines.some((line) => /legs/.test(line)), lines.join('|'));
});

test('an empty scene reports that it has no keyframes', () => {
  assert.ok(sceneLimitations(scene(['A'], [])).some((line) => /no keyframes/.test(line)));
});

console.log('\n' + count + ' tests passed');
