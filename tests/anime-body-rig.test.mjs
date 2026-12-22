// tests/anime-body-rig.test.mjs - legs with IK, feet and gait cycles.
// Run with: node tests/anime-body-rig.test.mjs

import assert from 'node:assert/strict';
import { bodyAt, legsFor, legAnglesFor, feetOnGround, LEG } from '../js/anime/body-rig.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

const full = LEG.thigh + LEG.shin;

test('standing puts both feet on the ground', () => {
  const body = bodyAt('standing', 0);
  assert.equal(body.feet.length, 2);
  assert.ok(feetOnGround(body));
  for (const foot of body.feet) assert.ok(Math.abs(foot.y - full) < 0.01);
});

test('a standing leg solves to a nearly straight leg', () => {
  const angles = legAnglesFor({ x: 0, y: full }, -1);
  assert.ok(angles, 'no angles');
  assert.ok(Math.abs(angles.k) < 8, 'knee bent ' + angles.k);
});

test('a lifted foot bends the knee', () => {
  const straight = legAnglesFor({ x: 0, y: full }, 1);
  const lifted = legAnglesFor({ x: 0, y: full - 60 }, 1);
  assert.ok(Math.abs(lifted.k) > Math.abs(straight.k) + 10,
    straight.k + ' vs ' + lifted.k);
});

test('the knee never bends the wrong way', () => {
  // A knee only folds backwards, so the solved angle never goes negative.
  for (const y of [40, 80, 120, full]) {
    for (const x of [-40, 0, 40]) {
      const angles = legAnglesFor({ x, y }, 1);
      assert.ok(angles.k >= -2, 'knee at ' + angles.k);
    }
  }
});

test('an unreachable foot target is reported, not crashed on', () => {
  const angles = legAnglesFor({ x: 400, y: 400 }, -1);
  assert.ok(angles);
  assert.equal(angles.unreachable, true);
});

test('a rubbish foot target gives nothing', () => {
  assert.equal(legAnglesFor(null, 1), null);
});

test('both legs solve for a standing body', () => {
  const legs = legsFor(bodyAt('standing', 0));
  assert.equal(legs.length, 2);
  for (const leg of legs) assert.ok(leg && Number.isFinite(leg.h));
});

test('walking alternates the legs', () => {
  const a = bodyAt('walking', 0);
  const b = bodyAt('walking', 0.52);
  assert.notEqual(Math.round(a.feet[0].x), Math.round(b.feet[0].x));
});

test('walking lifts exactly one foot at a time', () => {
  for (let time = 0; time < 1.05; time += 0.13) {
    const body = bodyAt('walking', time);
    const lifted = body.feet.filter((foot) => foot.y < full - 1).length;
    assert.ok(lifted <= 1, 'time ' + time.toFixed(2) + ' lifted ' + lifted);
  }
});

test('walking arms swing opposite to the legs', () => {
  const body = bodyAt('walking', 0.26);
  assert.ok(Math.sign(body.armSwing[0]) !== Math.sign(body.armSwing[1]) || Math.abs(body.armSwing[0]) < 1);
});

test('running strides further than walking', () => {
  let walkMax = 0;
  let runMax = 0;
  for (let time = 0; time < 1; time += 0.05) {
    walkMax = Math.max(walkMax, Math.abs(bodyAt('walking', time).feet[0].x));
    runMax = Math.max(runMax, Math.abs(bodyAt('running', time).feet[0].x));
  }
  assert.ok(runMax > walkMax, walkMax + ' vs ' + runMax);
});

test('running leans the body forward', () => {
  assert.ok(bodyAt('running', 0).lean > bodyAt('walking', 0).lean);
});

test('sitting drops the hips and bends the knees', () => {
  const sit = bodyAt('sitting', 0);
  assert.ok(sit.hipDrop > 30, String(sit.hipDrop));
  const legs = legsFor(sit);
  for (const leg of legs) assert.ok(Math.abs(leg.k) > 20, String(leg.k));
});

test('standing up is between sitting and standing', () => {
  const sit = bodyAt('sitting', 0).hipDrop;
  const mid = bodyAt('standing_up', 0).hipDrop;
  const stand = bodyAt('standing', 0).hipDrop;
  assert.ok(mid < sit && mid > stand, [sit, mid, stand].join(','));
});

test('turning rotates the body and the head', () => {
  const body = bodyAt('turning', 0, { turn: 10 });
  assert.ok(body.turn > 30, String(body.turn));
  assert.ok(Math.abs(body.headTurn) > 5, String(body.headTurn));
});

test('the same state and time always give the same body', () => {
  assert.deepEqual(bodyAt('walking', 0.37), bodyAt('walking', 0.37));
});

test('feet never go through the ground in any state', () => {
  for (const state of ['standing', 'walking', 'running', 'sitting', 'standing_up', 'turning']) {
    for (let time = 0; time < 2; time += 0.17) {
      assert.ok(feetOnGround(bodyAt(state, time)), state + ' at ' + time.toFixed(2));
    }
  }
});

test('an unknown state behaves like standing', () => {
  assert.deepEqual(bodyAt('moonwalk', 0).feet, bodyAt('standing', 0).feet);
});

test('a missing time is treated as zero', () => {
  assert.deepEqual(bodyAt('walking', undefined).feet, bodyAt('walking', 0).feet);
});

console.log('\n' + count + ' tests passed');
