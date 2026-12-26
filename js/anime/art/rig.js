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
  'reach', 'pickUp', 'push', 'pull', 'defend', 'standUp', 'think', 'surprised', 'fear', 'angry', 'sad', 'laugh',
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

// Front-view gait: legs lift and land one after the other instead of swinging
// sideways, so the legs never cross. Used for front and three-quarter views.
function frontGait(kind, p) {
  const strong = kind === 'run';
  const s = sin(TAU * p);
  const liftL = Math.max(0, s);
  const liftR = Math.max(0, -s);
  const kneeAmt = strong ? 1.25 : 0.72;
  const armAmt = strong ? 0.75 : 0.34;
  const bob = Math.abs(sin(TAU * p * 2)) * (strong ? 0.05 : 0.012);
  return {
    ...REST,
    hipL: 0.06 + liftL * (strong ? 0.30 : 0.16),
    hipR: -0.06 - liftR * (strong ? 0.30 : 0.16),
    kneeL: liftL * kneeAmt + 0.06,
    kneeR: liftR * kneeAmt + 0.06,
    shoulderL: -armAmt * s,
    shoulderR: -armAmt * s,
    elbowL: strong ? 1.1 : 0.3,
    elbowR: strong ? -1.1 : -0.3,
    spine: strong ? 0.12 : 0.02,
    lift: bob + (strong ? 0.02 : 0),
  };
}

export function poseAngles(name, t = 0, speed = 1, view = 'side') {
  const time = Number(t) || 0;
  const p = (time * speed) % 1;
  if (name === 'walk' || name === 'run') {
    if (view === 'front' || view === 'three-quarter' || view === 'back') return frontGait(name, p);
  }
  switch (name) {
    case 'idle':
      return { ...REST, ...idleBreath(time) };
    case 'relaxed':
      return { ...REST, shoulderL: 0.16, shoulderR: -0.16, hipL: 0.08, hipR: -0.08 };
    case 'attention':
      return { ...REST, spine: -0.03, shoulderL: 0.05, shoulderR: -0.05, elbowL: 0.05, elbowR: -0.05, hipL: 0.02, hipR: -0.02 };
    case 'handsOnHips':
      return { ...REST, shoulderL: -0.5, elbowL: 1.25, shoulderR: 0.5, elbowR: -1.25, hipL: 0.12, hipR: -0.12 };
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
      // full sequence over one cycle: crouch -> push -> airborne -> descend -> land -> recover
      const crouch = p < 0.2 ? p / 0.2 : p < 0.35 ? 1 - (p - 0.2) / 0.15 : 0;
      const air = p >= 0.35 && p < 0.7 ? Math.sin(Math.PI * (p - 0.35) / 0.35) : 0;
      const fall = p >= 0.7 && p < 0.88 ? (p - 0.7) / 0.18 : 0;
      const land = p >= 0.88 ? Math.max(0, 1 - (p - 0.88) / 0.12) : 0;
      const bend = crouch * 1.0 + land * 1.0;
      return {
        ...REST,
        hipL: 0.1 + bend * 0.5, hipR: 0.1 + bend * 0.5,
        kneeL: 0.1 + bend * 0.95 + air * 0.5, kneeR: 0.1 + bend * 0.95 + air * 0.5,
        spine: 0.05 + crouch * 0.16 + air * 0.05,
        shoulderL: -0.2 - crouch * 0.9 - air * 1.6 - fall * 1.2,
        shoulderR: 0.2 + crouch * 0.9 + air * 1.6 + fall * 1.2,
        elbowL: -0.2 - air * 0.3, elbowR: 0.2 + air * 0.3,
        lift: air * 0.22 + (p >= 0.35 && p < 0.88 ? 0.01 : 0),
      };
    }
    case 'land': {
      const crouch = Math.max(0, 1 - p * 2.2);
      return { ...REST, hipL: 0.55 * crouch, hipR: 0.55 * crouch, kneeL: 1.0 * crouch + 0.08, kneeR: 1.0 * crouch + 0.08, spine: 0.18 * crouch, shoulderL: -0.5 * crouch, shoulderR: 0.5 * crouch };
    }
    case 'standUp': {
      // rising from a chair: crouch in the middle, straight at the end
      const rise = Math.sin(Math.PI * Math.min(1, p));
      return { ...REST, rootY: 0.20 * (1 - p) + rise * 0.05, hipL: 1.45 * (1 - p) + rise * 0.4, hipR: 1.45 * (1 - p) + rise * 0.4, kneeL: 1.45 * (1 - p) + rise * 0.6, kneeR: 1.45 * (1 - p) + rise * 0.6, spine: 0.18 * rise };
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
      return { ...REST, rootY: 0.19, hipL: 0.35, hipR: 0.35, kneeL: 1.55, kneeR: 1.55, spine: 0.12, shoulderL: 0.3, elbowL: 0.4, shoulderR: -0.3, elbowR: -0.4 };
    case 'bow':
      return { ...REST, spine: 0.55, chest: 0.2, neck: 0.15, head: 0.1, shoulderL: 0.25, shoulderR: -0.25 };
    case 'wave': {
      const w = sin(TAU * p * 2) * 0.35;
      return { ...REST, shoulderL: -2.3, elbowL: -0.5 + w, shoulderR: 0.15, head: -0.06 };
    }
    case 'point':
      return { ...REST, shoulderL: -1.45, elbowL: -0.05, shoulderR: 0.15 };
    case 'talk': {
      const g = sin(TAU * p * 2) * 0.25;
      return { ...REST, shoulderL: -0.5 - g, elbowL: 0.85 + g, shoulderR: 0.25, head: sin(TAU * p) * 0.05 };
    }
    case 'listen':
      return { ...REST, head: 0.08, neck: 0.05, spine: 0.04, shoulderL: 0.2, shoulderR: -0.2 };
    case 'reach':
      return { ...REST, shoulderL: -1.75, elbowL: -0.1, spine: 0.12, shoulderR: 0.3 };
    case 'pickUp':
      return { ...REST, spine: 0.55, hipL: 0.5, hipR: 0.5, kneeL: 0.8, kneeR: 0.8, shoulderL: -1.2, elbowL: -0.2, shoulderR: 0.4 };
    case 'push':
      return { ...REST, spine: 0.2, shoulderL: -1.35, elbowL: -0.25, shoulderR: 1.35, elbowR: 0.25, hipL: 0.35, hipR: -0.25, kneeL: 0.4, kneeR: 0.2 };
    case 'pull':
      return { ...REST, spine: -0.15, shoulderL: -1.1, elbowL: -1.2, shoulderR: 1.1, elbowR: 1.2, hipL: -0.2, hipR: 0.3 };
    case 'defend':
      return { ...REST, spine: 0.1, shoulderL: -1.4, elbowL: -1.4, shoulderR: 1.4, elbowR: 1.4, hipL: 0.25, hipR: -0.25, kneeL: 0.5, kneeR: 0.3 };
    case 'think':
      return { ...REST, shoulderL: 0.55, elbowL: 1.9, shoulderR: 0.15, head: 0.1, spine: 0.03 };
    case 'surprised':
      return { ...REST, shoulderL: -0.7, elbowL: -1.4, shoulderR: 0.7, elbowR: 1.4, spine: -0.08, head: -0.12, lift: 0.02 };
    case 'fear':
      return { ...REST, shoulderL: 0.45, elbowL: 1.7, shoulderR: -0.45, elbowR: -1.7, spine: -0.06, head: 0.12, hipL: 0.12, hipR: -0.12, kneeL: 0.25, kneeR: 0.25 };
    case 'angry':
      return { ...REST, shoulderL: -0.4, elbowL: 1.4, shoulderR: 0.4, elbowR: -1.4, spine: 0.1, head: 0.05, hipL: 0.15, hipR: -0.15, kneeL: 0.2, kneeR: 0.2 };
    case 'sad':
      return { ...REST, spine: 0.12, head: 0.2, shoulderL: 0.25, elbowL: 0.5, shoulderR: -0.25, elbowR: -0.5 };
    case 'laugh':
      return { ...REST, spine: -0.06 + sin(TAU * p * 3) * 0.04, head: -0.08, shoulderL: -0.35, elbowL: 1.1, shoulderR: 0.35, elbowR: -1.1, lift: Math.abs(sin(TAU * p * 3)) * 0.01 };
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


// Reusable action sequences (Phase 5). Each step: { at, pose, blend }.
export const SEQUENCES = {
  walkWave: [
    { at: 0, pose: 'idle', blend: 0.3 },
    { at: 0.6, pose: 'walk', blend: 0.3 },
    { at: 2.6, pose: 'idle', blend: 0.3 },
    { at: 3.0, pose: 'wave', blend: 0.3 },
    { at: 4.4, pose: 'idle', blend: 0.3 },
  ],
  runJump: [
    { at: 0, pose: 'idle', blend: 0.3 },
    { at: 0.4, pose: 'run', blend: 0.3 },
    { at: 1.6, pose: 'jump', blend: 0.25 },
    { at: 2.6, pose: 'land', blend: 0.2 },
    { at: 3.0, pose: 'idle', blend: 0.3 },
  ],
  sitStandWalk: [
    { at: 0, pose: 'sitChair', blend: 0.3 },
    { at: 1.2, pose: 'standUp', blend: 0.4 },
    { at: 2.2, pose: 'walk', blend: 0.3 },
    { at: 3.6, pose: 'turnRight', blend: 0.3 },
    { at: 4.2, pose: 'idle', blend: 0.3 },
  ],
  greet: [
    { at: 0, pose: 'idle', blend: 0.3 },
    { at: 0.4, pose: 'wave', blend: 0.3 },
    { at: 1.8, pose: 'talk', blend: 0.3 },
    { at: 3.2, pose: 'listen', blend: 0.3 },
  ],
};

export function createSequence(name) {
  const steps = SEQUENCES[name];
  if (!steps) return null;
  return createTimeline(steps);
}

export function sequenceNames() {
  return Object.keys(SEQUENCES);
}
