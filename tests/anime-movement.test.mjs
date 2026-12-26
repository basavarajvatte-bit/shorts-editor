import test from 'node:test';
import assert from 'node:assert';
import { createSkeleton, solveSkeleton, poseAngles, createSequence, sequenceNames, SEQUENCES, secondaryMotion, footContacts, POSE_NAMES, REST } from '../js/anime/art/rig.js';
import { createProfile } from '../js/anime/art/identity.js';
import { CAST } from '../js/anime/art/character-store.js';

const skel = createSkeleton(createProfile({ id: 'meera' }), 520);

test('front-view walk lifts the legs instead of swinging them sideways', () => {
  const a = poseAngles('walk', 0.25, 1, 'front');
  const b = poseAngles('walk', 0.75, 1, 'front');
  // sideways hip swing is small in front view
  assert.ok(Math.abs(a.hipL) < 0.3, 'hip too wide: ' + a.hipL);
  // one leg lifts, the other stays down
  assert.ok(a.kneeL > a.kneeR || a.kneeR > a.kneeL);
  assert.ok(b.kneeR > b.kneeL || b.kneeL > b.kneeR);
  // and the lift swaps between the two halves of the cycle
  assert.ok(a.kneeL > a.kneeR, 'left leg should lift first');
  assert.ok(b.kneeR > b.kneeL, 'right leg should lift in the second half');
});

test('the front and side gaits are different', () => {
  const front = poseAngles('walk', 0.25, 1, 'front');
  const side = poseAngles('walk', 0.25, 1, 'side');
  assert.ok(Math.abs(side.hipL) > Math.abs(front.hipL));
  assert.notEqual(front.hipL, side.hipL);
});

test('three-quarter view also uses the front gait', () => {
  const three = poseAngles('walk', 0.25, 1, 'three-quarter');
  const front = poseAngles('walk', 0.25, 1, 'front');
  assert.deepEqual(three, front);
});

test('front run is stronger than front walk in every view', () => {
  for (const view of ['front', 'side', 'three-quarter']) {
    const walk = poseAngles('walk', 0.25, 1, view);
    const run = poseAngles('run', 0.25, 1, view);
    assert.ok(Math.abs(run.kneeL) > Math.abs(walk.kneeL), view + ' knee');
    assert.ok(Math.abs(run.shoulderL) > Math.abs(walk.shoulderL), view + ' arm');
    assert.ok(run.lift > walk.lift, view + ' lift');
  }
});

test('the feet stay on the ground when standing and sitting', () => {
  for (const pose of ['idle', 'attention', 'sitChair', 'sitFloor', 'kneel']) {
    const joints = solveSkeleton(skel, poseAngles(pose, 0.2));
    const contacts = footContacts(joints);
    // the foot is a simple shape, so kneeling is allowed a little more slack
    const limit = pose === 'kneel' ? 70 : 45;
    assert.ok(Math.abs(contacts.L) < limit, pose + ' left foot at ' + contacts.L.toFixed(1));
    assert.ok(Math.abs(contacts.R) < limit, pose + ' right foot at ' + contacts.R.toFixed(1));
  }
});

test('the jump has a crouch, an airborne phase and a landing', () => {
  const crouch = poseAngles('jump', 0.1);
  const air = poseAngles('jump', 0.5);
  const land = poseAngles('jump', 0.92);
  assert.ok(crouch.kneeL > 0.5, 'no crouch');
  assert.ok(air.lift > 0.1, 'not airborne: ' + air.lift);
  assert.ok(air.kneeL > 0.3, 'legs should tuck in the air');
  assert.ok(land.kneeL > 0.2, 'no landing compression');
  assert.ok(air.shoulderL < crouch.shoulderL, 'arms should go up in the air');
});

test('standing up from a chair goes from a sit to a stand', () => {
  const start = poseAngles('standUp', 0.02);
  const end = poseAngles('standUp', 0.98);
  assert.ok(start.hipL > 1.0, 'should start sitting');
  assert.ok(end.hipL < 0.5, 'should end standing');
  assert.ok(end.kneeL < 0.5);
});

test('pointing and waving reach outward, not through the torso', () => {
  for (const pose of ['point', 'wave', 'reach']) {
    const joints = solveSkeleton(skel, poseAngles(pose, 0.3));
    // the left arm is on the left (x smaller) and must stay on that side
    assert.ok(joints.elbowL.x < joints.chest.x, pose + ' elbow went across the chest');
    assert.ok(joints.handL.x < joints.chest.x + skel.shoulderW, pose + ' hand crossed the chest');
  }
});

test('arms crossed keeps the arms in front of the chest, not far outside', () => {
  const joints = solveSkeleton(skel, poseAngles('armsCrossed', 0.3));
  assert.ok(Math.abs(joints.handL.x - joints.chest.x) < skel.shoulderW * 1.5);
});

test('hair and cloth secondary motion reacts to the body and stays small', () => {
  const a = secondaryMotion(poseAngles('run', 0.2), 0.2);
  const b = secondaryMotion(poseAngles('run', 0.2), 0.2);
  assert.deepEqual(a, b);
  assert.ok(Math.abs(a.hairSway) < 0.4 && Math.abs(a.clothSway) < 0.2);
  const still = secondaryMotion(poseAngles('idle', 0), 0);
  const moving = secondaryMotion(poseAngles('run', 0.2), 2.2);
  assert.notEqual(still.hairSway, moving.hairSway);
});

test('action sequences exist and evaluate to real angles', () => {
  for (const name of ['walkWave', 'runJump', 'sitStandWalk', 'greet']) {
    assert.ok(sequenceNames().includes(name), name);
    const sequence = createSequence(name);
    assert.ok(sequence);
    for (const t of [0, 0.5, 1.2, 2.4, 3.3, 4.2]) {
      const angles = sequence.anglesAt(t);
      for (const key of Object.keys(REST)) assert.ok(Number.isFinite(angles[key]), name + ' ' + key + ' at ' + t);
    }
  }
});

test('a sequence can be interrupted and still gives a stable pose', () => {
  const sequence = createSequence('walkWave');
  // jump around inside the blend between walk and idle
  const a = sequence.anglesAt(2.7);
  const b = sequence.anglesAt(2.75);
  const c = sequence.anglesAt(2.7);
  assert.deepEqual(a, c, 'not deterministic');
  for (const key of Object.keys(REST)) assert.ok(Number.isFinite(a[key]) && Number.isFinite(b[key]));
});

test('a sequence does not drift: the same time always gives the same angles', () => {
  const sequence = createSequence('runJump');
  for (const t of [0.1, 1.5, 2.5, 3.9]) {
    assert.deepEqual(sequence.anglesAt(t), sequence.anglesAt(t));
  }
});

test('an unknown sequence or pose is handled safely', () => {
  assert.equal(createSequence('nope'), null);
  assert.deepEqual(poseAngles('nope', 0), { ...REST });
  assert.deepEqual(poseAngles('walk', 0, 1, 'nonsense'), poseAngles('walk', 0, 1, 'side'));
});

test('two characters have independent skeletons and identities', () => {
  const a = CAST[0];
  const b = CAST[1];
  const jointsA = solveSkeleton(createSkeleton(a, 520), poseAngles('walk', 0.3, 1, 'front'));
  const jointsB = solveSkeleton(createSkeleton(b, 520), poseAngles('wave', 0.3, 1, 'front'));
  assert.notDeepEqual(jointsA, jointsB);
  assert.notEqual(a.hash, b.hash);
  assert.notEqual(a.id, b.id);
});

test('the rig never changes the identity profile', () => {
  const profile = createProfile({ id: 'meera', face: { iris: '#3b7dd8' } });
  const before = JSON.stringify(profile);
  for (const pose of ['walk', 'run', 'jump', 'sitChair', 'wave']) {
    solveSkeleton(createSkeleton(profile, 520), poseAngles(pose, 0.4, 1, 'front'));
    secondaryMotion(poseAngles(pose, 0.4), 0.4);
  }
  assert.equal(JSON.stringify(profile), before);
});

test('every pose in the library still solves without NaN', () => {
  for (const pose of POSE_NAMES) {
    const joints = solveSkeleton(skel, poseAngles(pose, 0.33, 1, 'front'));
    for (const name of Object.keys(joints)) {
      assert.ok(Number.isFinite(joints[name].x) && Number.isFinite(joints[name].y), pose + ' ' + name);
    }
  }
});

test('the new gesture poses are in the library', () => {
  for (const pose of ['standUp', 'think', 'surprised', 'fear', 'angry', 'sad', 'laugh']) {
    assert.ok(POSE_NAMES.includes(pose), pose);
  }
  assert.ok(Object.keys(SEQUENCES).length >= 4);
});
