// tests/anime-body-rig.test.mjs - legs with IK, feet and gait cycles.
// Run with: node tests/anime-body-rig.test.mjs

import assert from 'node:assert/strict';
import { bodyAt, legsFor, legAnglesFor, feetOnGround, blendBodies, spineAt, lookForPose, LEG } from '../js/anime/body-rig.js';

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
  // The left foot is planted early in the cycle and swinging later on.
  const planted = bodyAt('walking', 0.1).feet[0];
  const swinging = bodyAt('walking', 0.8).feet[0];
  assert.equal(planted.planted, true);
  assert.equal(swinging.planted, false);
  assert.notEqual(Math.round(planted.x), Math.round(swinging.x));
});

test('a planted foot does not slide', () => {
  const spots = [];
  for (let time = 0.05; time < 0.5; time += 0.05) {
    const foot = bodyAt('walking', time).feet[0];
    if (foot.planted) spots.push(Math.round(foot.x * 100) / 100);
  }
  assert.ok(spots.length > 2, String(spots.length));
  assert.equal(new Set(spots).size, 1, spots.join(','));
});

test('a swinging foot leaves the ground and lands again', () => {
  const heights = [];
  for (let time = 0.55; time < 1; time += 0.05) heights.push(bodyAt('walking', time).feet[0].y);
  assert.ok(Math.min(...heights) < full - 4, 'never lifted: ' + Math.min(...heights));
  // It lands again at the start of the next stance.
  assert.equal(Math.round(bodyAt('walking', 0.05).feet[0].y), Math.round(full));
});

test('the spine spreads a lean over its joints', () => {
  const spine = spineAt({ lean: 40 });
  assert.ok(spine.lower > 0 && spine.upper > 0 && spine.chest > 0);
  assert.ok(Math.abs(spine.lower + spine.upper + spine.chest - 40) < 0.01);
});

test('the pelvis rotates less than the spine', () => {
  const spine = spineAt({ lean: 40 });
  assert.ok(spine.pelvis < spine.lower, spine.pelvis + ' vs ' + spine.lower);
});

test('a head turn reaches the neck and the head', () => {
  const spine = spineAt({ headTurn: 40 });
  assert.ok(spine.neck > 0 && spine.head > spine.neck);
});

test('the spine has a joint for every part of the torso', () => {
  const spine = spineAt({});
  for (const joint of ['pelvis', 'lower', 'upper', 'chest', 'neck', 'head']) {
    assert.ok(Number.isFinite(spine[joint]), joint);
  }
});

test('a blend between two states is in between', () => {
  const sit = bodyAt('sitting', 0);
  const stand = bodyAt('standing', 0);
  const half = blendBodies(sit, stand, 0.5);
  assert.ok(half.hipDrop < sit.hipDrop && half.hipDrop > stand.hipDrop,
    [sit.hipDrop, half.hipDrop, stand.hipDrop].join(','));
});

test('a blend at 0 and 1 gives the ends', () => {
  const sit = bodyAt('sitting', 0);
  const stand = bodyAt('standing', 0);
  assert.equal(blendBodies(sit, stand, 0).hipDrop, sit.hipDrop);
  assert.equal(blendBodies(sit, stand, 1).hipDrop, stand.hipDrop);
});

test('a blend is deterministic and clamped', () => {
  const a = bodyAt('walking', 0.3);
  const b = bodyAt('running', 0.3);
  assert.deepEqual(blendBodies(a, b, 0.4), blendBodies(a, b, 0.4));
  assert.equal(blendBodies(a, b, -5).hipDrop, a.hipDrop);
  assert.equal(blendBodies(a, b, 9).hipDrop, b.hipDrop);
});

test('an interrupted blend still lands between the two', () => {
  const a = bodyAt('standing', 0);
  const b = bodyAt('sitting', 0);
  const half = blendBodies(a, b, 0.5);
  const resumed = blendBodies(half, b, 0.5);
  assert.ok(resumed.hipDrop > half.hipDrop && resumed.hipDrop <= b.hipDrop);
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


test('a look pose turns the head both ways', () => {
  const left = lookForPose('looking_left');
  const right = lookForPose('looking_right');
  assert.ok(left.headTurn < 0 && right.headTurn > 0);
  assert.notEqual(left.headTurn, right.headTurn);
});

test('a look pose tilts the head up and down', () => {
  const up = lookForPose('looking_up');
  const down = lookForPose('looking_down');
  assert.ok(up.headTilt < 0 && down.headTilt > 0);
});

test('an unknown pose does not move the head', () => {
  assert.deepEqual(lookForPose('standing_neutral'), { headTurn: 0, headTilt: 0 });
});

test('a lean bends the spine and carries the head with it', () => {
  const straight = spineAt({ lean: 0 });
  const leaning = spineAt({ lean: 40 });
  assert.ok(leaning.chest > straight.chest);
  assert.ok(leaning.lower + leaning.upper + leaning.chest > 0);
});

test('a head turn does not move the chest', () => {
  const a = spineAt({ headTurn: 40 });
  const b = spineAt({ headTurn: 0 });
  assert.equal(a.chest, b.chest);
  assert.ok(a.head > b.head);
});


// --- walking and running must stay upright ------------------------------

test('walking keeps the body upright through the cycle', () => {
  for (let time = 0; time < 1; time += 0.05) {
    const body = bodyAt('walking', time);
    assert.ok(Math.abs(body.lean) <= 8, 'lean ' + body.lean + ' at ' + time);
  }
});

test('running leans forward but never past a controlled angle', () => {
  for (let time = 0; time < 1; time += 0.05) {
    const body = bodyAt('running', time);
    assert.ok(body.lean >= 0 && body.lean <= 16, 'lean ' + body.lean + ' at ' + time);
  }
});

test('walking feet stay on the ground while planted', () => {
  for (let time = 0; time < 1; time += 0.05) {
    const body = bodyAt('walking', time);
    for (const foot of body.feet) {
      assert.ok(foot.y <= 112.01, 'foot y ' + foot.y);
      assert.ok(Number.isFinite(foot.x), 'foot x');
    }
  }
});

test('walking is deterministic at a given time', () => {
  assert.deepEqual(bodyAt('walking', 0.37), bodyAt('walking', 0.37));
});

test('a walking cycle repeats every 1.05 s', () => {
  const a = bodyAt('walking', 0.2);
  const c = bodyAt('walking', 0.2 + 1.05);
  assert.ok(Math.abs(a.lean - c.lean) < 0.001, 'lean');
  for (let i = 0; i < 2; i++) {
    assert.ok(Math.abs(a.feet[i].x - c.feet[i].x) < 0.001, 'foot x ' + i);
    assert.ok(Math.abs(a.feet[i].y - c.feet[i].y) < 0.001, 'foot y ' + i);
  }
});

test('a running cycle repeats every 0.62 s', () => {
  const a = bodyAt('running', 0.2);
  const c = bodyAt('running', 0.2 + 0.62);
  assert.ok(Math.abs(a.lean - c.lean) < 0.001, 'lean');
  for (let i = 0; i < 2; i++) {
    assert.ok(Math.abs(a.feet[i].x - c.feet[i].x) < 0.001, 'foot x ' + i);
  }
});

console.log('\n' + count + ' tests passed');
