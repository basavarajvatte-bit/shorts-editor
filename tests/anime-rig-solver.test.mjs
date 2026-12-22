// tests/anime-rig-solver.test.mjs - bones, forward kinematics and two-bone IK.
// Run with: node tests/anime-rig-solver.test.mjs

import assert from 'node:assert/strict';
import {
  createBone, createRig, forwardKinematics, endPoint,
  solveTwoBoneIK, blendPoses, serialiseRig, restoreRig,
} from '../js/anime/rig-solver.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// A straight arm: shoulder at the origin, 60 long, then 50 long.
function armRig() {
  return createRig([
    { id: 'shoulder', length: 0, angle: 0 },
    { id: 'upper', parent: 'shoulder', length: 60, angle: 0, min: -170, max: 170 },
    { id: 'fore', parent: 'upper', length: 50, angle: 0, min: -150, max: 150 },
  ]);
}

// --- bones -------------------------------------------------------------

test('a bone keeps its id, parent, length and limits', () => {
  const bone = createBone({ id: 'upper', parent: 'shoulder', length: 60, min: -90, max: 90 });
  assert.equal(bone.id, 'upper');
  assert.equal(bone.parent, 'shoulder');
  assert.equal(bone.length, 60);
  assert.equal(bone.min, -90);
});

test('a bone without an id is refused', () => {
  assert.throws(() => createBone({}), /needs an id/);
});

test('two bones with the same id are refused', () => {
  assert.throws(() => createRig([{ id: 'a' }, { id: 'a' }]), /share the id/);
});

test('a bone with a missing parent is refused', () => {
  assert.throws(() => createRig([{ id: 'a', parent: 'ghost' }]), /no parent/);
});

test('a loop in the bones is refused', () => {
  // Two bones that are each other's parent have no root: refused either way.
  assert.throws(() => createRig([
    { id: 'a', parent: 'b' }, { id: 'b', parent: 'a' },
  ]), /loop|not joined/);
});

test('parents are solved before their children', () => {
  const rig = armRig();
  assert.deepEqual(rig.order, ['shoulder', 'upper', 'fore']);
});

// --- forward kinematics ------------------------------------------------

test('a straight chain reaches its full length', () => {
  const rig = armRig();
  const end = endPoint(rig, { upper: 0, fore: 0 }, 'fore');
  assert.ok(Math.abs(end.x - 110) < 1e-6, String(end.x));
  assert.ok(Math.abs(end.y) < 1e-6, String(end.y));
});

test('a 90 degree shoulder points the arm down', () => {
  const rig = armRig();
  const end = endPoint(rig, { upper: 90, fore: 0 }, 'fore');
  assert.ok(Math.abs(end.x) < 1e-6, String(end.x));
  assert.ok(Math.abs(end.y - 110) < 1e-6, String(end.y));
});

test('a bent elbow folds the chain', () => {
  const rig = armRig();
  const straight = endPoint(rig, { upper: 0, fore: 0 }, 'fore');
  const bent = endPoint(rig, { upper: 0, fore: 90 }, 'fore');
  assert.ok(Math.hypot(bent.x, bent.y) < Math.hypot(straight.x, straight.y));
});

test('angles are clamped to the bone limits', () => {
  const rig = armRig();
  const world = forwardKinematics(rig, { upper: 999, fore: 0 });
  assert.equal(world.get('upper').local, 170);
});

test('the same angles always give the same skeleton', () => {
  const rig = armRig();
  const one = forwardKinematics(rig, { upper: 30, fore: 20 });
  const two = forwardKinematics(rig, { upper: 30, fore: 20 });
  assert.deepEqual([...one.entries()], [...two.entries()]);
});

// --- two-bone IK -------------------------------------------------------

test('IK reaches a target that is inside the arm', () => {
  const rig = armRig();
  const target = { x: 70, y: 30 };
  const solved = solveTwoBoneIK(rig, 'upper', 'fore', target);
  assert.equal(solved.ok, true);
  const end = endPoint(rig, solved.angles, 'fore');
  assert.ok(Math.hypot(end.x - target.x, end.y - target.y) < 1.5,
    'ended at ' + end.x.toFixed(1) + ',' + end.y.toFixed(1));
});

test('IK reaches a target straight ahead', () => {
  const rig = armRig();
  const solved = solveTwoBoneIK(rig, 'upper', 'fore', { x: 100, y: 0 });
  const end = endPoint(rig, solved.angles, 'fore');
  assert.ok(Math.hypot(end.x - 100, end.y) < 1.5, String(end.x));
});

test('an out-of-reach target is reported and pulled in', () => {
  const rig = armRig();
  const solved = solveTwoBoneIK(rig, 'upper', 'fore', { x: 500, y: 0 });
  assert.equal(solved.unreachable, true);
  const end = endPoint(rig, solved.angles, 'fore');
  assert.ok(Math.hypot(end.x, end.y) <= 110.5, String(Math.hypot(end.x, end.y)));
});

test('a target too close to the shoulder is handled', () => {
  const rig = armRig();
  const solved = solveTwoBoneIK(rig, 'upper', 'fore', { x: 0.1, y: 0 });
  assert.equal(solved.ok, true);
  assert.equal(solved.unreachable, true);
});

test('the pole flips which way the elbow bends', () => {
  const rig = armRig();
  const up = solveTwoBoneIK(rig, 'upper', 'fore', { x: 60, y: 40 }, { pole: 'up' });
  const down = solveTwoBoneIK(rig, 'upper', 'fore', { x: 60, y: 40 }, { pole: 'down' });
  assert.notEqual(Math.sign(up.angles.fore), Math.sign(down.angles.fore));
});

test('IK respects joint limits', () => {
  const rig = createRig([
    { id: 'root', length: 0 },
    { id: 'upper', parent: 'root', length: 60, min: -20, max: 20 },
    { id: 'fore', parent: 'upper', length: 50, min: -10, max: 10 },
  ]);
  const solved = solveTwoBoneIK(rig, 'upper', 'fore', { x: 0, y: 90 });
  assert.ok(solved.angles.upper <= 20 && solved.angles.upper >= -20, String(solved.angles.upper));
  assert.ok(solved.angles.fore <= 10 && solved.angles.fore >= -10, String(solved.angles.fore));
});

test('IK with an unknown bone is refused safely', () => {
  const rig = armRig();
  const solved = solveTwoBoneIK(rig, 'ghost', 'fore', { x: 10, y: 10 });
  assert.equal(solved.ok, false);
  assert.ok(solved.reason);
});

test('IK with a rubbish target is refused safely', () => {
  const rig = armRig();
  for (const target of [null, {}, { x: NaN, y: 0 }, { x: 'a', y: 'b' }]) {
    assert.equal(solveTwoBoneIK(rig, 'upper', 'fore', target).ok, false);
  }
});

test('IK is deterministic', () => {
  const rig = armRig();
  const one = solveTwoBoneIK(rig, 'upper', 'fore', { x: 40, y: 70 });
  const two = solveTwoBoneIK(rig, 'upper', 'fore', { x: 40, y: 70 });
  assert.deepEqual(one, two);
});

// --- blending and saving -----------------------------------------------

test('a blend at 0 and 1 gives the ends', () => {
  const from = { upper: 0, fore: 0 };
  const to = { upper: 90, fore: 45 };
  assert.deepEqual(blendPoses(from, to, 0), from);
  assert.deepEqual(blendPoses(from, to, 1), to);
});

test('a blend in the middle is in between', () => {
  const middle = blendPoses({ upper: 0 }, { upper: 100 }, 0.5);
  assert.equal(middle.upper, 50);
});

test('a blend clamps outside 0 and 1', () => {
  assert.equal(blendPoses({ upper: 0 }, { upper: 100 }, -4).upper, 0);
  assert.equal(blendPoses({ upper: 0 }, { upper: 100 }, 9).upper, 100);
});

test('a rig can be saved and restored', () => {
  const rig = armRig();
  const saved = JSON.parse(JSON.stringify(serialiseRig(rig)));
  const back = restoreRig(saved);
  assert.ok(back);
  assert.equal(back.order.length, rig.order.length);
  assert.equal(back.bones.get('upper').length, 60);
});

test('a broken saved rig comes back as nothing, not a crash', () => {
  assert.equal(restoreRig(null), null);
  assert.equal(restoreRig({ bones: [{ id: 'a', parent: 'ghost' }] }), null);
});

console.log('\n' + count + ' tests passed');
