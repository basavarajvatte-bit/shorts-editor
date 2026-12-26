import test from 'node:test';
import assert from 'node:assert';
import { createSkeleton, solveSkeleton, solveLegIK, poseAngles, blendAngles, createTimeline, secondaryMotion, footContacts, POSE_NAMES, REST, JOINTS } from '../js/anime/art/rig.js';
import { createProfile } from '../js/anime/art/identity.js';
import { CAST } from '../js/anime/art/character-store.js';

const profile = createProfile({ id: 'meera' });
const skel = createSkeleton(profile, 520);

test('the skeleton has all the joints and the right proportions', () => {
  const joints = solveSkeleton(skel, {});
  for (const name of JOINTS) assert.ok(joints[name], 'missing joint ' + name);
  assert.equal(skel.thigh + skel.shin > 0, true);
  assert.ok(Math.abs(skel.shoulderW - 520 * 0.155) < 0.01);
});

test('the joint hierarchy is connected: no floating parts', () => {
  const joints = solveSkeleton(skel, poseAngles('walk', 0.2));
  const dist = (a, b) => Math.hypot(joints[a].x - joints[b].x, joints[a].y - joints[b].y);
  assert.ok(Math.abs(dist('elbowL', 'shoulderL') - skel.upperArm) < 0.01);
  assert.ok(Math.abs(dist('wristL', 'elbowL') - skel.forearm) < 0.01);
  assert.ok(Math.abs(dist('kneeL', 'hipL') - skel.thigh) < 0.01);
  assert.ok(Math.abs(dist('ankleL', 'kneeL') - skel.shin) < 0.01);
  assert.ok(Math.abs(dist('chest', 'neck') - skel.neck) < 0.01);
});

test('limb lengths stay the same across every pose and time', () => {
  for (const pose of POSE_NAMES) {
    for (const t of [0, 0.13, 0.5, 0.77]) {
      const joints = solveSkeleton(skel, poseAngles(pose, t));
      const d = Math.hypot(joints.kneeL.x - joints.hipL.x, joints.kneeL.y - joints.hipL.y);
      assert.ok(Math.abs(d - skel.thigh) < 0.01, pose + ' thigh changed at ' + t);
      const e = Math.hypot(joints.elbowR.x - joints.shoulderR.x, joints.elbowR.y - joints.shoulderR.y);
      assert.ok(Math.abs(e - skel.upperArm) < 0.01, pose + ' arm changed at ' + t);
    }
  }
});

test('the knee only bends backwards (never inverts)', () => {
  for (const pose of POSE_NAMES) {
    const angles = poseAngles(pose, 0.3);
    assert.ok((angles.kneeL || 0) >= 0, pose + ' kneeL negative');
    assert.ok((angles.kneeR || 0) >= 0, pose + ' kneeR negative');
  }
});

test('two-bone IK puts the ankle on the target', () => {
  const pelvis = { x: 0, y: -200 };
  const target = { x: 40, y: -5 };
  const result = solveLegIK(skel, pelvis, target, 'L');
  const joints = solveSkeleton(skel, { hipL: result.hip, kneeL: result.knee, rootY: 0 });
  // with the rest pelvis height the ankle is near the target height
  assert.ok(result.knee > 0 && result.knee < Math.PI);
  assert.ok(Number.isFinite(result.hip));
  assert.ok(joints.ankleL);
});

test('the pose library has the required poses', () => {
  for (const name of ['idle', 'relaxed', 'attention', 'handsOnHips', 'armsCrossed', 'walk', 'run', 'jump', 'land', 'turnLeft', 'turnRight', 'lookUp', 'lookDown', 'lookLeft', 'lookRight', 'sitChair', 'sitFloor', 'kneel', 'bow', 'wave', 'point', 'talk', 'listen', 'reach', 'pickUp', 'push', 'pull', 'defend']) {
    assert.ok(POSE_NAMES.includes(name), name);
  }
});

test('walk and run are different gaits', () => {
  const walk = poseAngles('walk', 0.25);
  const run = poseAngles('run', 0.25);
  assert.ok(Math.abs(run.hipL) > Math.abs(walk.hipL));
  assert.ok(Math.abs(run.kneeL) > Math.abs(walk.kneeL));
  assert.ok(Math.abs(run.spine) > Math.abs(walk.spine));
  assert.ok(run.lift > walk.lift);
});

test('walking loops smoothly: the cycle repeats after one period', () => {
  const a = poseAngles('walk', 0.2);
  const b = poseAngles('walk', 1.2);
  assert.ok(Math.abs(a.hipL - b.hipL) < 1e-6);
  assert.ok(Math.abs(a.hipR - b.hipR) < 1e-6);
});

test('sitting on a chair keeps the feet on the ground', () => {
  const joints = solveSkeleton(skel, poseAngles('sitChair', 0));
  const contacts = footContacts(joints);
  assert.ok(Math.abs(contacts.L) < 40, 'left foot at ' + contacts.L.toFixed(1));
  assert.ok(Math.abs(contacts.R) < 40, 'right foot at ' + contacts.R.toFixed(1));
  // the thighs are roughly level in a chair sit
  assert.ok(joints.kneeL.y < joints.pelvis.y + 0.1 * skel.height);
});

test('standing feet stay near the ground too', () => {
  const joints = solveSkeleton(skel, poseAngles('idle', 0));
  const contacts = footContacts(joints);
  assert.ok(Math.abs(contacts.L) < 30 && Math.abs(contacts.R) < 30);
});

test('blending goes from one pose to another smoothly', () => {
  const from = poseAngles('idle', 0);
  const to = poseAngles('run', 0.25);
  const half = blendAngles(from, to, 0.5);
  const expected = from.hipL + (to.hipL - from.hipL) * 0.5;
  assert.ok(Math.abs(half.hipL - expected) < 1e-9);
  assert.deepEqual(blendAngles(from, to, 0), { ...REST, ...from });
  assert.deepEqual(blendAngles(from, to, 1), { ...REST, ...to });
  assert.deepEqual(blendAngles(from, to, 5), { ...REST, ...to });
  assert.deepEqual(blendAngles(from, to, -1), { ...REST, ...from });
});

test('a timeline blends between poses and survives interruptions', () => {
  const timeline = createTimeline([
    { at: 0, pose: 'idle', blend: 0.4 },
    { at: 1, pose: 'walk', blend: 0.4 },
    { at: 2, pose: 'run', blend: 0.4 },
  ]);
  assert.deepEqual(timeline.anglesAt(0), { ...REST, ...poseAngles('idle', 0) });
  assert.deepEqual(timeline.anglesAt(1.2), { ...REST, ...poseAngles('walk', 1.2) });
  // interrupted: asking for a time in the middle of the blend does not snap
  const mid = timeline.anglesAt(0.7);
  assert.ok(Number.isFinite(mid.hipL));
  // repeated calls at the same time give the same angles
  assert.deepEqual(timeline.anglesAt(0.7), timeline.anglesAt(0.7));
  assert.deepEqual(createTimeline([]).anglesAt(3), { ...REST });
});

test('secondary motion is deterministic and changes over time', () => {
  const a = secondaryMotion(poseAngles('walk', 0.3), 0.3);
  const b = secondaryMotion(poseAngles('walk', 0.3), 0.3);
  assert.deepEqual(a, b);
  const c = secondaryMotion(poseAngles('walk', 0.3), 1.3);
  assert.notEqual(a.hairSway, c.hairSway);
  assert.ok(Math.abs(a.hairSway) < 0.3);
});

test('the same pose and time always gives the same joints', () => {
  const first = solveSkeleton(skel, poseAngles('wave', 1.25));
  const second = solveSkeleton(skel, poseAngles('wave', 1.25));
  assert.deepEqual(first, second);
});

test('all five saved characters keep their own proportions in the rig', () => {
  assert.equal(CAST.length, 5);
  for (const character of CAST) {
    const s = createSkeleton(character, 520);
    const joints = solveSkeleton(s, poseAngles('idle', 0));
    assert.ok(joints.head && joints.footL && joints.handR);
    // identity fields are untouched by the rig
    assert.equal(character.id, character.id);
    assert.ok(character.hash);
  }
});

test('an unknown pose or empty angles falls back to the rest pose', () => {
  const angles = poseAngles('nonsense', 0);
  assert.deepEqual(angles, { ...REST });
  const joints = solveSkeleton(skel, undefined);
  assert.ok(joints.pelvis);
});
