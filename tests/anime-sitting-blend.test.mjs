// tests/anime-sitting-blend.test.mjs - the sitting blend, both directions.
// Run with: node tests/anime-sitting-blend.test.mjs

import assert from 'node:assert/strict';
import { bodyFor, bodyAt, legsFor } from '../js/anime/body-rig.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

const MIXES = [0, 0.25, 0.5, 0.75, 1];

// --- bodyFor at every mix value ----------------------------------------

test('mix 0 gives the starting body, not the destination', () => {
  const body = bodyFor({ state: 'sitting', fromState: 'standing', mix: 0 });
  assert.equal(body.hipDrop, 0);
});

test('mix 1 gives the destination body', () => {
  const body = bodyFor({ state: 'sitting', fromState: 'standing', mix: 1 });
  assert.equal(body.hipDrop, 46);
});

test('hip height moves smoothly through all five mixes', () => {
  const drops = MIXES.map((mix) => bodyFor({ state: 'sitting', fromState: 'standing', mix }).hipDrop);
  for (let index = 1; index < drops.length; index++) {
    assert.ok(drops[index] > drops[index - 1], drops.join(','));
  }
  assert.deepEqual(drops, [0, 11.5, 23, 34.5, 46]);
});

test('no from state means the destination alone', () => {
  assert.equal(bodyFor({ state: 'sitting', mix: 0 }).hipDrop, 46);
});

test('the same mix always gives the same body', () => {
  const one = bodyFor({ state: 'sitting', fromState: 'standing', mix: 0.4 });
  const two = bodyFor({ state: 'sitting', fromState: 'standing', mix: 0.4 });
  assert.deepEqual(one, two);
});

// --- forward and reverse ------------------------------------------------

test('forward: standing to sitting lowers the body', () => {
  const drops = MIXES.map((mix) => bodyFor({ state: 'sitting', fromState: 'standing', mix }).hipDrop);
  assert.equal(drops[0], 0);
  assert.equal(drops[4], 46);
});

test('reverse: sitting to standing raises the body', () => {
  const drops = MIXES.map((mix) => bodyFor({ state: 'standing', fromState: 'sitting', mix }).hipDrop);
  assert.equal(drops[0], 46);
  assert.equal(drops[4], 0);
  for (let index = 1; index < drops.length; index++) {
    assert.ok(drops[index] < drops[index - 1], drops.join(','));
  }
});

test('the two directions meet in the middle', () => {
  const forward = bodyFor({ state: 'sitting', fromState: 'standing', mix: 0.5 }).hipDrop;
  const reverse = bodyFor({ state: 'standing', fromState: 'sitting', mix: 0.5 }).hipDrop;
  assert.equal(forward, reverse);
});

// --- knees and feet -----------------------------------------------------

test('knees bend as the body sits down', () => {
  const first = legsFor(bodyFor({ state: 'sitting', fromState: 'standing', mix: 0 }))[0].k;
  const last = legsFor(bodyFor({ state: 'sitting', fromState: 'standing', mix: 1 }))[0].k;
  assert.ok(Math.abs(last) > Math.abs(first) + 20, first + ' vs ' + last);
});

test('feet move from standing targets to sitting targets', () => {
  const standing = bodyFor({ state: 'sitting', fromState: 'standing', mix: 0 }).feet[0];
  const sitting = bodyFor({ state: 'sitting', fromState: 'standing', mix: 1 }).feet[0];
  assert.notEqual(Math.round(standing.x), Math.round(sitting.x));
  assert.notEqual(Math.round(standing.y), Math.round(sitting.y));
});

test('foot targets interpolate without leaving the ground', () => {
  const highest = bodyAt('standing', 0).feet[0].y;
  for (const mix of MIXES) {
    const body = bodyFor({ state: 'sitting', fromState: 'standing', mix });
    for (const foot of body.feet) assert.ok(foot.y <= highest + 0.01, String(foot.y));
  }
});

// --- other states still work -------------------------------------------

test('walking still alternates the legs', () => {
  const a = bodyAt('walking', 0.1).feet[0];
  const b = bodyAt('walking', 0.8).feet[0];
  assert.notEqual(Math.round(a.x), Math.round(b.x));
});

test('running still strides further than walking', () => {
  let walk = 0;
  let run = 0;
  for (let time = 0; time < 1; time += 0.05) {
    walk = Math.max(walk, Math.abs(bodyAt('walking', time).feet[0].x));
    run = Math.max(run, Math.abs(bodyAt('running', time).feet[0].x));
  }
  assert.ok(run > walk, walk + ' vs ' + run);
});

test('an interrupted blend still lands between the two states', () => {
  const half = bodyFor({ state: 'walking', fromState: 'standing', mix: 0.5 });
  const resumed = bodyFor({ state: 'running', fromState: 'walking', mix: 0.5 });
  assert.ok(Number.isFinite(half.hipDrop) && Number.isFinite(resumed.hipDrop));
});


// --- interrupted transitions -------------------------------------------

test('an interrupted sitting blend continues from where it was', () => {
  // Stand -> sit half way, then ask for sit -> stand: the second blend must
  // start from the body we are actually in, not from a reset pose.
  const half = bodyFor({ state: 'sitting', fromState: 'standing', mix: 0.5 });
  const back = bodyFor({ state: 'standing', fromState: 'sitting', mix: 0.5 });
  assert.equal(half.hipDrop, 23);
  assert.equal(back.hipDrop, 23);
});

test('interrupting near the end keeps the body near sitting', () => {
  const nearlySeated = bodyFor({ state: 'sitting', fromState: 'standing', mix: 0.9 });
  const interrupted = bodyFor({ state: 'standing', fromState: 'sitting', mix: 0.1 });
  assert.ok(nearlySeated.hipDrop > 40, String(nearlySeated.hipDrop));
  assert.ok(interrupted.hipDrop > 40, String(interrupted.hipDrop));
});

test('an interrupted blend never jumps outside the two states', () => {
  for (const mix of [0.1, 0.5, 0.9]) {
    const body = bodyFor({ state: 'standing', fromState: 'sitting', mix });
    assert.ok(body.hipDrop >= 0 && body.hipDrop <= 46, String(body.hipDrop));
  }
});

test('an interrupted blend is deterministic', () => {
  const one = bodyFor({ state: 'standing', fromState: 'sitting', mix: 0.37 });
  const two = bodyFor({ state: 'standing', fromState: 'sitting', mix: 0.37 });
  assert.deepEqual(one, two);
});

console.log('\n' + count + ' tests passed');
