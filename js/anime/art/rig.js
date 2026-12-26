// rig.js - a connected 2D skeleton for the anime characters: joint positions
// from angles (FK), two-bone IK, a pose library, walk/run cycles, blending and
// secondary motion. Pure maths - the drawing lives in rig-draw.js.

export const JOINTS = ['pelvis', 'spine', 'chest', 'neck', 'head',
  'shoulderL', 'elbowL', 'wristL', 'handL', 'shoulderR', 'elbowR', 'wristR', 'handR',
  'hipL', 'kneeL', 'ankleL', 'footL', 'hipR', 'kneeR', 'ankleR', 'footR'];

// Angles for every joint, in radians. 0 means "straight down" for limbs.
export const REST = {
  rootX: 0, lift: 0, lean: 0, pelvis: 0, spine: 0, chest: 0, neck: 0, head: 0,
  shoulderL: 0.12, elbowL: 0.18, wristL: 0, shoulderR: -0.12, elbowR: -0.18, wristR: 0,
  hipL: 0.06, kneeL: 0.06, ankleL: 0, hipR: -0.06, kneeR: 0.06, ankleR: 0,
};

export const POSE_NAMES = [
  'idle', 'relaxed', 'attention', 'handsOnHips', 'armsCrossed',
  'walk', 'run', 'jump', 'land', 'turnLeft', 'turnRight', 'lookUp', 'lookDown', 'lookLeft', 'lookRight',
  'sitChair', 'sitFloor', 'kneel', 'bow', 'wave', 'point', 'talk', 'listen',
  'reach', 'pickUp', 'push', 'pull', 'defend',
];

// Bone lengths for a character of height h, scaled by the profile's body.
export function createSkeleton(profile, height) {
  const body = (profile && profile.body) || {};
  const h = Number(height) || 520;
  const shoulder = Number(body.shoulderWidth) || 1;
  const headRatio = Number(body.headRatio) || 1;
  return {
    height: h,
    thigh: h * 0.235,
    shin: h * 0.225,
    foot: h * 0.075,
    torso: h * 0.245,
    neck: h * 0.045,
    headR: h * 0.105 * headRatio,
    shoulderW: h * 0.155 * shoulder,
    hipW: h * 0.085,
    upperArm: h * 0.155,
    forearm: h * 0.145,
    hand: h * 0.045,
  };
}

// Forward kinematics: every joint position from the angles.
export function solveSkeleton(skel, angles) {
  const a = { ...REST, ...angles };
  const h = skel.height;
  const legLen = (skel.thigh + skel.shin) * 0.985;
  const pelvisY = -legLen + (Number(a.lift) || 0) + (Number(a.rootY) || 0) * h;
  const rootX = (Number(a.rootX) || 0) * h;
  const joints = {};
  const put = (name, x, y) => { joints[name] = { x, y }; };

  put('pelvis', rootX, pelvisY);

  // spine chain
  const spineA = a.pelvis + a.spine + (Number(a.lean) || 0);
  const chestA = spineA + a.chest;
  const neckA = chestA + a.neck;
  const headA = neckA + a.head;
  const step = (from, length, angle) => ({ x: from.x + Math.sin(angle) * length, y: from.y - Math.cos(angle) * length });
  put('spine', 0, 0);
  const spinePt = step(joints.pelvis, skel.torso * 0.5, spineA);
  const chestPt = step(spinePt, skel.torso * 0.5, chestA);
  put('spine', spinePt.x, spinePt.y);
  put('chest', chestPt.x, chestPt.y);
  const neckPt = step(chestPt, skel.neck, neckA);
  put('neck', neckPt.x, neckPt.y);
  const headPt = step(neckPt, skel.headR * 1.15, headA);
  put('head', headPt.x, headPt.y);

  // arms
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? -1 : 1;
    const sh = { x: chestPt.x + Math.cos(chestA) * sign * skel.shoulderW, y: chestPt.y + Math.sin(chestA) * sign * skel.shoulderW };
    put('shoulder' + side, sh.x, sh.y);
    const upperA = chestA + (Number(a['shoulder' + side]) || 0);
    const elbow = { x: sh.x + Math.sin(upperA) * skel.upperArm, y: sh.y + Math.cos(upperA) * skel.upperArm };
    put('elbow' + side, elbow.x, elbow.y);
    const foreA = upperA + (Number(a['elbow' + side]) || 0);
    const wrist = { x: elbow.x + Math.sin(foreA) * skel.forearm, y: elbow.y + Math.cos(foreA) * skel.forearm };
    put('wrist' + side, wrist.x, wrist.y);
    const handA = foreA + (Number(a['wrist' + side]) || 0);
    const hand = { x: wrist.x + Math.sin(handA) * skel.hand, y: wrist.y + Math.cos(handA) * skel.hand };
    put('hand' + side, hand.x, hand.y);
  }

  // legs
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? -1 : 1;
    const hip = { x: joints.pelvis.x + Math.cos(spineA) * sign * skel.hipW, y: joints.pelvis.y + Math.sin(spineA) * sign * skel.hipW };
    put('hip' + side, hip.x, hip.y);
    const thighA = spineA + (Number(a['hip' + side]) || 0);
    const knee = { x: hip.x + Math.sin(thighA) * skel.thigh, y: hip.y + Math.cos(thighA) * skel.thigh };
    put('knee' + side, knee.x, knee.y);
    // the knee bends backwards only: kneeAngle is always >= 0
    const kneeBend = Math.max(0, Number(a['knee' + side]) || 0);
    const shinA = thighA - kneeBend;
    const ankle = { x: knee.x + Math.sin(shinA) * skel.shin, y: knee.y + Math.cos(shinA) * skel.shin };
    put('ankle' + side, ankle.x, ankle.y);
    const footA = shinA + (Number(a['ankle' + side]) || 0);
    const foot = { x: ankle.x + Math.sin(footA + Math.PI / 2) * skel.foot, y: ankle.y + Math.cos(footA + Math.PI / 2) * skel.foot };
    put('foot' + side, foot.x, foot.y);
  }
  return joints;
}

// Two-bone IK: gives the hip and knee angles that put the ankle on a target.
export function solveLegIK(skel, pelvis, target, side) {
  const hip = { x: pelvis.x + (side === 'L' ? -1 : 1) * skel.hipW, y: pelvis.y };
  const dx = target.x - hip.x;
  const dy = target.y - hip.y;
  const dist = Math.min(Math.sqrt(dx * dx + dy * dy), (skel.thigh + skel.shin) * 0.999);
  const a = skel.thigh;
  const b = skel.shin;
  const cosKnee = (a * a + b * b - dist * dist) / (2 * a * b);
  const kneeBend = Math.PI - Math.acos(Math.max(-1, Math.min(1, cosKnee)));
  const baseAngle = Math.atan2(dx, dy);
  const cosHip = (a * a + dist * dist - b * b) / (2 * a * dist);
  const hipOffset = Math.acos(Math.max(-1, Math.min(1, cosHip)));
  const hipAngle = baseAngle + hipOffset;
  return { hip: hipAngle, knee: kneeBend };
}

// ---- pose library ----
const TAU = Math.PI * 2;
const sin = Math.sin;
const cos = Math.cos;

function idleBreath(t) {
  const b = sin(t * 1.6) * 0.02;
  return { spine: b, chest: b * 0.6, head: sin(t * 0.9) * 0.03, shoulderL: 0.12 + b, shoulderR: -0.12 - b, lift: sin(t * 1.6) * 0.004 };
}

export function poseAngles(name, t = 0, speed = 1) {
  const time = Number(t) || 0;
  const p = (time * speed) % 1;
  switch (name) {
    case 'idle':
      return { ...REST, ...idleBreath(time) };
    case 'relaxed':
      return { ...REST, shoulderL: 0.16, shoulderR: -0.16, hipL: 0.08, hipR: -0.08 };
    case 'attention':
      return { ...REST, spine: -0.03, shoulderL: 0.05, shoulderR: -0.05, elbowL: 0.05, elbowR: -0.05, hipL: 0.02, hipR: -0.02 };
    case 'handsOnHips':
      return { ...REST, shoulderL: 0.62, elbowL: 1.35, shoulderR: -0.62, elbowR: -1.35, hipL: 0.12, hipR: -0.12 };
    case 'armsCrossed':
      return { ...REST, shoulderL: 0.85, elbowL: 1.75, shoulderR: -0.85, elbowR: -1.75 };
    case 'walk': {
      const s = sin(TAU * p);
      const c = cos(TAU * p);
      return {
        ...REST,
        hipL: s * 0.42, hipR: -s * 0.42,
        kneeL: Math.max(0, -c) * 0.75 + 0.08, kneeR: Math.max(0, c) * 0.75 + 0.08,
        shoulderL: -s * 0.38, shoulderR: s * 0.38,
        elbowL: 0.3, elbowR: -0.3,
        spine: 0.03, lift: Math.abs(sin(TAU * p * 2)) * 0.012,
      };
    }
    case 'run': {
      const s = sin(TAU * p);
      const c = cos(TAU * p);
      return {
        ...REST,
        hipL: s * 0.85 + 0.12, hipR: -s * 0.85 + 0.12,
        kneeL: Math.max(0, -c) * 1.35 + 0.15, kneeR: Math.max(0, c) * 1.35 + 0.15,
        shoulderL: -s * 0.85, shoulderR: s * 0.85,
        elbowL: 1.15, elbowR: -1.15,
        spine: 0.16, chest: 0.05,
        lift: Math.abs(sin(TAU * p)) * 0.06 + 0.01,
      };
    }
    case 'jump': {
      const up = Math.max(0, sin(Math.PI * Math.min(1, p * 2)));
      return { ...REST, lift: up * 0.16, hipL: 0.35, hipR: 0.35, kneeL: 0.6, kneeR: 0.6, shoulderL: 0.9, shoulderR: -0.9, elbowL: 0.4, elbowR: -0.4 };
    }
    case 'land': {
      const crouch = Math.max(0, 1 - p * 2.2);
      return { ...REST, hipL: 0.55 * crouch, hipR: 0.55 * crouch, kneeL: 1.0 * crouch + 0.08, kneeR: 1.0 * crouch + 0.08, spine: 0.18 * crouch, shoulderL: 0.5, shoulderR: -0.5 };
    }
    case 'turnLeft':
      return { ...REST, spine: -0.06, head: -0.25, shoulderL: 0.3, shoulderR: -0.3 };
    case 'turnRight':
      return { ...REST, spine: 0.06, head: 0.25, shoulderL: 0.3, shoulderR: -0.3 };
    case 'lookUp':
      return { ...REST, head: -0.32, neck: -0.1 };
    case 'lookDown':
      return { ...REST, head: 0.32, neck: 0.1 };
    case 'lookLeft':
      return { ...REST, head: -0.3, neck: -0.08 };
    case 'lookRight':
      return { ...REST, head: 0.3, neck: 0.08 };
    case 'sitChair': {
      // thighs forward and level, shins straight down, feet flat on the floor
      return { ...REST, rootY: 0.20, hipL: 1.45, hipR: 1.45, kneeL: 1.45, kneeR: 1.45, ankleL: 0.15, ankleR: 0.15, spine: 0.05, shoulderL: 0.45, elbowL: 0.9, shoulderR: -0.45, elbowR: -0.9 };
    }
    case 'sitFloor':
      return { ...REST, rootY: 0.31, hipL: 1.5, hipR: 1.5, kneeL: 1.2, kneeR: 1.2, spine: 0.1, shoulderL: 0.55, elbowL: 0.6, shoulderR: -0.55, elbowR: -0.6 };
    case 'kneel':
      return { ...REST, rootY: 0.17, hipL: 0.35, hipR: 0.35, kneeL: 1.55, kneeR: 1.55, spine: 0.12, shoulderL: 0.3, elbowL: 0.4, shoulderR: -0.3, elbowR: -0.4 };
    case 'bow':
      return { ...REST, spine: 0.55, chest: 0.2, neck: 0.15, head: 0.1, shoulderL: 0.25, shoulderR: -0.25 };
    case 'wave': {
      const w = sin(TAU * p * 2) * 0.35;
      return { ...REST, shoulderL: 2.3, elbowL: 0.5 + w, shoulderR: -0.15, head: -0.06 };
    }
    case 'point':
      return { ...REST, shoulderL: 1.45, elbowL: 0.05, shoulderR: -0.15 };
    case 'talk': {
      const g = sin(TAU * p * 2) * 0.25;
      return { ...REST, shoulderL: 0.55 + g, elbowL: 0.9 + g, shoulderR: -0.25, head: sin(TAU * p) * 0.05 };
    }
    case 'listen':
      return { ...REST, head: 0.08, neck: 0.05, spine: 0.04, shoulderL: 0.2, shoulderR: -0.2 };
    case 'reach':
      return { ...REST, shoulderL: 1.9, elbowL: 0.1, spine: 0.12, shoulderR: -0.3 };
    case 'pickUp':
      return { ...REST, spine: 0.55, hipL: 0.5, hipR: 0.5, kneeL: 0.8, kneeR: 0.8, shoulderL: 1.5, elbowL: 0.2, shoulderR: -0.4 };
    case 'push':
      return { ...REST, spine: 0.2, shoulderL: 1.5, elbowL: 0.25, shoulderR: -1.5, elbowR: -0.25, hipL: 0.35, hipR: -0.25, kneeL: 0.4, kneeR: 0.2 };
    case 'pull':
      return { ...REST, spine: -0.15, shoulderL: 1.2, elbowL: 1.3, shoulderR: -1.2, elbowR: -1.3, hipL: -0.2, hipR: 0.3 };
    case 'defend':
      return { ...REST, spine: 0.1, shoulderL: 1.7, elbowL: 1.5, shoulderR: -1.7, elbowR: -1.5, hipL: 0.25, hipR: -0.25, kneeL: 0.5, kneeR: 0.3 };
    default:
      return { ...REST };
  }
}

// Blends two angle sets; missing keys keep REST.
export function blendAngles(from, to, amount) {
  const k = Math.max(0, Math.min(1, Number(amount) || 0));
  const out = { ...REST, ...from };
  const b = { ...REST, ...to };
  for (const key of Object.keys(REST)) {
    const x = Number(out[key]) || 0;
    const y = Number(b[key]) || 0;
    out[key] = x + (y - x) * k;
  }
  return out;
}

// A tiny timeline: a list of { at, pose, blend } steps. poseAt gives the angles
// at any time, blending smoothly from the previous pose.
export function createTimeline(steps) {
  const list = (Array.isArray(steps) ? steps.slice() : []).sort((a, b) => (a.at || 0) - (b.at || 0));
  return {
    steps: list,
    anglesAt(time, speed = 1) {
      const t = Number(time) || 0;
      if (!list.length) return { ...REST };
      let index = 0;
      for (let i = 0; i < list.length; i += 1) if (list[i].at <= t) index = i;
      const current = list[index];
      const next = list[index + 1];
      const currentAngles = poseAngles(current.pose, t, speed);
      if (!next) return currentAngles;
      const blend = Number(current.blend) || 0.4;
      const start = current.at + blend;
      if (t < start) {
        const prev = list[index - 1];
        if (!prev) return currentAngles;
        const prevAngles = poseAngles(prev.pose, t, speed);
        return blendAngles(prevAngles, currentAngles, (t - prev.at) / Math.max(0.0001, current.at - prev.at));
      }
      return currentAngles;
    },
  };
}

// Secondary motion: hair tips and cloth lag a little behind the body.
export function secondaryMotion(angles, time, amount = 1) {
  const sway = sin(time * 3.1) * 0.05 * amount;
  const lag = sin(time * 2.2 - 0.6) * 0.04 * amount;
  return {
    hairSway: sway + (Number(angles.head) || 0) * 0.5,
    hairLag: lag,
    clothSway: sin(time * 2.7 + 0.4) * 0.045 * amount,
    clothLift: Math.abs(Number(angles.lift) || 0) * 2.2,
  };
}

// Foot contact: the lowest point of each foot, for the ground line.
export function footContacts(joints) {
  return {
    L: Math.max(joints.footL.y, joints.ankleL.y),
    R: Math.max(joints.footR.y, joints.ankleR.y),
  };
}
