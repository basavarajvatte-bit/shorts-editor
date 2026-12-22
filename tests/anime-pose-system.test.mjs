// tests/anime-pose-system.test.mjs - the named poses.
// Run with: node tests/anime-pose-system.test.mjs

import assert from 'node:assert/strict';
import { POSES, poseIds, isPose, getPose, blendPoses, poseLimitations, RENDERED_PARTS } from '../js/anime/pose-system.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

const REQUIRED = ['standing_neutral', 'standing_relaxed', 'standing_confident', 'sitting',
  'sitting_floor', 'walking', 'running', 'looking_left', 'looking_right', 'looking_down',
  'looking_up', 'leaning_forward', 'leaning_backward', 'hands_on_hips', 'arms_crossed',
  'waving', 'pointing', 'surprised_reaction', 'crying_posture', 'laughing_posture'];

test('all twenty poses exist', () => {
  for (const id of REQUIRED) assert.ok(isPose(id), id);
  assert.ok(POSES.length >= 20, String(POSES.length));
});

test('every pose has the fields the brief asks for', () => {
  for (const entry of POSES) {
    assert.ok(entry.id && entry.name, entry.id);
    assert.ok(entry.head && typeof entry.head.tilt === 'number', entry.id + ' head');
    assert.ok(entry.body && typeof entry.body.lean === 'number', entry.id + ' body');
    assert.ok(typeof entry.arms === 'string', entry.id + ' arms');
    assert.ok(typeof entry.legs === 'string', entry.id + ' legs');
    assert.ok(entry.stage && typeof entry.stage.dx === 'number', entry.id + ' stage');
  }
});

test('ids are unique', () => {
  assert.equal(new Set(poseIds()).size, poseIds().length);
});

test('an unknown pose falls back to standing neutral', () => {
  assert.equal(getPose('nonsense').id, 'standing_neutral');
  assert.equal(getPose(null).id, 'standing_neutral');
});

test('poses that cannot be drawn say so', () => {
  assert.ok(poseLimitations('sitting').length >= 1);
  assert.ok(poseLimitations('waving').some((line) => /arms/.test(line)), poseLimitations('waving').join('|'));
  assert.deepEqual(poseLimitations('standing_neutral'), []);
});

test('the rendered parts are the ones the renderer really has', () => {
  assert.ok(RENDERED_PARTS.includes('head tilt'));
  assert.ok(RENDERED_PARTS.includes('body lean'));
});

test('a blend at 0 is the first pose, at 1 the second', () => {
  const start = blendPoses('standing_neutral', 'leaning_forward', 0);
  assert.equal(start.lean, getPose('standing_neutral').body.lean);
  const end = blendPoses('standing_neutral', 'leaning_forward', 1);
  assert.equal(end.lean, getPose('leaning_forward').body.lean);
});

test('a blend in the middle is in between', () => {
  const from = getPose('standing_neutral').body.lean;
  const to = getPose('leaning_forward').body.lean;
  const middle = blendPoses('standing_neutral', 'leaning_forward', 0.5);
  assert.ok(middle.lean > Math.min(from, to) && middle.lean < Math.max(from, to), String(middle.lean));
});

test('a blend is clamped outside 0 and 1', () => {
  assert.equal(blendPoses('standing_neutral', 'leaning_forward', -3).lean, getPose('standing_neutral').body.lean);
  assert.equal(blendPoses('standing_neutral', 'leaning_forward', 4).lean, getPose('leaning_forward').body.lean);
});

test('blending a pose with itself changes nothing', () => {
  const one = blendPoses('sitting', 'sitting', 0.5);
  assert.equal(one.lean, getPose('sitting').body.lean);
  assert.equal(one.tilt, getPose('sitting').head.tilt);
});

test('looking left and right lean opposite ways', () => {
  assert.ok(getPose('looking_left').head.turn < getPose('looking_right').head.turn);
});

test('running leans further than walking', () => {
  assert.ok(getPose('running').body.lean > getPose('walking').body.lean);
});

console.log('\n' + count + ' tests passed');
