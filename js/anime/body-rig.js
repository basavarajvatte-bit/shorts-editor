// body-rig.js - the whole body: legs with IK, hips, spine and head, plus the
// gait cycles that make walking and running read as walking and running.
// Pure maths, deterministic: the same state and time always give the same body.

import { createRig, solveTwoBoneIK } from './rig-solver.js';

// Leg lengths in the character's own units.
export const LEG = { thigh: 58, shin: 54, hipY: 150, hipX: 20, ground: 262 };

// A leg as a two-bone rig, resting straight down.
function legRig() {
  return createRig([
    { id: 'root', length: 0, angle: 0 },
    { id: 'thigh', parent: 'root', length: LEG.thigh, angle: 90, min: -120, max: 120 },
    { id: 'shin', parent: 'thigh', length: LEG.shin, angle: 0, min: -2, max: 150 },
  ]);
}
const LEG_RIG = legRig();

// Solve one leg so its ankle reaches the foot target. Targets are in body
// space: x to the right, y down, both relative to the hip.
export function legAnglesFor(foot, side) {
  if (!foot) return null;
  const solved = solveTwoBoneIK(LEG_RIG, 'thigh', 'shin',
    { x: Number(foot.x) || 0, y: Number(foot.y) || LEG.thigh + LEG.shin },
    { pole: foot.pole || 'forward' });
  if (!solved.ok) return null;
  // The rig rests at 90 degrees (straight down); the art draws 0 as down.
  return { h: solved.angles.thigh - 90, k: solved.angles.shin, ik: true, unreachable: !!solved.unreachable };
}

// A phase in 0..1 that repeats every period, from time alone.
function phase(t, period) {
  const value = ((Number(t) || 0) / period) % 1;
  return value < 0 ? value + 1 : value;
}

// One step: one foot planted while the other swings past it.
function stride(cycle, lift, reach = 26) {
  const front = Math.sin(cycle * Math.PI * 2);
  const swing = Math.max(0, Math.sin(cycle * Math.PI * 2 + Math.PI / 2));
  return { forward: front * reach, lift: swing * lift };
}

// The spine chain, from the pelvis up. Each joint carries its own bend, so a
// lean is spread over the body instead of rotating one block.
export const SPINE = { pelvis: 0, lower: 22, upper: 22, chest: 18, neck: 12, head: 40 };

export function spineAt(input = {}) {
  const lean = Number(input.lean) || 0;       // forward positive
  const side = Number(input.side) || 0;       // sideways lean
  const turn = Number(input.turn) || 0;
  const headTurn = Number(input.headTurn) || 0;
  const headTilt = Number(input.headTilt) || 0;

  // A lean is shared by the three spine joints, so the torso curves.
  const lower = lean * 0.4;
  const upper = lean * 0.35;
  const chest = lean * 0.25;
  const pelvis = lean * 0.1;

  return {
    pelvis,
    lower,
    upper,
    chest,
    neck: headTurn * 0.3 + lean * 0.1,
    head: headTurn * 0.7 + headTilt * 0.2,
    side,
    turn,
    // The heights of each joint above the pelvis, in character units.
    heights: { pelvis: 0, lower: 24, upper: 48, chest: 70, neck: 92, head: 104 },
  };
}

// A body blended between two states: used for standing up, starting to walk,
// and every other change of state.
export function blendBodies(from, to, amount) {
  const t = Math.max(0, Math.min(1, Number(amount) || 0));
  const a = from || bodyAt('standing', 0);
  const b = to || bodyAt('standing', 0);
  const mix = (x, y) => x + (y - x) * t;
  return {
    state: t < 0.5 ? a.state : b.state,
    hipDrop: mix(a.hipDrop, b.hipDrop),
    lean: mix(a.lean, b.lean),
    turn: mix(a.turn, b.turn),
    headTurn: mix(a.headTurn, b.headTurn),
    headTilt: mix(a.headTilt, b.headTilt),
    side: mix(a.side || 0, b.side || 0),
    armSwing: [mix(a.armSwing[0], b.armSwing[0]), mix(a.armSwing[1], b.armSwing[1])],
    feet: [
      { ...a.feet[0], x: mix(a.feet[0].x, b.feet[0].x), y: mix(a.feet[0].y, b.feet[0].y) },
      { ...a.feet[1], x: mix(a.feet[1].x, b.feet[1].x), y: mix(a.feet[1].y, b.feet[1].y) },
    ],
  };
}

// The body for a named state at a moment in time.
export function bodyAt(state, t, options = {}) {
  const time = Number(t) || 0;
  const leanBase = Number(options.lean) || 0;
  const turn = Number(options.turn) || 0;
  const side = Number(options.side) || 0;

  const body = {
    state,
    hipDrop: 0,
    lean: leanBase,
    turn,
    headTurn: 0,
    headTilt: 0,
    side,
    armSwing: [0, 0],
    feet: [
      { x: -LEG.hipX, y: LEG.thigh + LEG.shin, pole: 'forward', planted: true },
      { x: LEG.hipX, y: LEG.thigh + LEG.shin, pole: 'forward', planted: true },
    ],
  };

  if (state === 'walking' || state === 'running') {
    const running = state === 'running';
    const cycle = phase(time, running ? 0.62 : 1.05);
    const reach = running ? 40 : 26;
    const lift = running ? 22 : 12;
    // Each foot is planted for half the cycle and swings for the other half.
    // While planted it keeps the exact spot it landed on, so it cannot slide.
    const foot = (index, side, offset) => {
      const local = (cycle + offset) % 1;
      const swinging = local >= 0.5;
      // A planted foot sits ahead of its hip, and stays exactly there.
      const plantedX = side * (LEG.hipX + reach * 0.5);
      if (!swinging) {
        return { x: plantedX, y: LEG.thigh + LEG.shin, pole: 'forward', planted: true };
      }
      const through = (local - 0.5) * 2;           // 0 to 1 across the swing
      return {
        // The swing carries the foot from the planted spot to the next one.
        x: plantedX - side * reach * Math.sin(through * Math.PI),
        y: LEG.thigh + LEG.shin - Math.sin(through * Math.PI) * lift,
        pole: 'forward',
        planted: false,
      };
    };
    body.feet[0] = foot(0, -1, 0);
    body.feet[1] = foot(1, 1, 0.5);
    const left = stride(cycle, lift, reach);
    const right = stride(cycle + 0.5, lift, reach);
    // Arms swing the opposite way to the legs.
    body.armSwing = [-left.forward * 0.9, -right.forward * 0.9];
    body.hipDrop = running ? 6 : 2;
    // The pose already carries its own lean, so adding a large constant on top
    // double counted it and made the body look like it was falling.
    body.lean = leanBase + (running ? 6 : 1);
    body.headTurn = turn * 0.3;
  }

  if (state === 'sitting') {
    body.hipDrop = 46;
    body.lean = leanBase - 4;
    body.feet[0] = { x: -LEG.hipX - 26, y: LEG.thigh + LEG.shin - 40, pole: 'back', planted: true };
    body.feet[1] = { x: LEG.hipX + 26, y: LEG.thigh + LEG.shin - 40, pole: 'back', planted: true };
    body.armSwing = [10, 10];
  }

  if (state === 'standing_up') {
    // Half way between sitting and standing.
    body.hipDrop = 23;
    body.lean = leanBase + 6;
    body.feet[0] = { x: -LEG.hipX - 13, y: LEG.thigh + LEG.shin - 20, pole: 'back', planted: true };
    body.feet[1] = { x: LEG.hipX + 13, y: LEG.thigh + LEG.shin - 20, pole: 'back', planted: true };
  }

  if (state === 'turning') {
    body.turn = turn + 26;
    body.headTurn = body.turn * 0.6;
    body.headTilt = 4;
  }

  return body;
}

// How far a look pose turns or tilts the head. The eyes keep their own
// direction; this is the head moving on top of the neck.
export const LOOK_POSES = {
  looking_left: { headTurn: -16, headTilt: 0 },
  looking_right: { headTurn: 16, headTilt: 0 },
  looking_up: { headTurn: 0, headTilt: -16 },
  looking_down: { headTurn: 0, headTilt: 16 },
};

export function lookForPose(poseId) {
  return LOOK_POSES[poseId] || { headTurn: 0, headTilt: 0 };
}

// The body the renderer should draw: either one state, or a blend between two
// while a state change is running. Deterministic in (state, time, mix).
export function bodyFor(spec = {}) {
  const time = Number(spec.time) || 0;
  const to = bodyAt(spec.state || 'standing', time, spec.options || {});
  // Only a missing "from" means "no blend". Mix 0 is a real value: it must
  // give the starting body, not the destination.
  if (!spec.fromState) return to;
  const from = bodyAt(spec.fromState, time, spec.options || {});
  return blendBodies(from, to, spec.mix);
}

// The solved leg angles for a body.
export function legsFor(body) {
  return [legAnglesFor(body.feet[0], -1), legAnglesFor(body.feet[1], 1)];
}

// Every foot stays on or above the ground line.
export function feetOnGround(body) {
  const lowest = LEG.thigh + LEG.shin;
  return body.feet.every((foot) => foot.y <= lowest + 0.01 && foot.y > 0);
}
