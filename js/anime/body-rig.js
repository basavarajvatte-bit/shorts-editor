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

// The body for a named state at a moment in time.
export function bodyAt(state, t, options = {}) {
  const time = Number(t) || 0;
  const leanBase = Number(options.lean) || 0;
  const turn = Number(options.turn) || 0;

  const body = {
    state,
    hipDrop: 0,
    lean: leanBase,
    turn,
    headTurn: 0,
    headTilt: 0,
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
    const left = stride(cycle, running ? 22 : 12, reach);
    const right = stride(cycle + 0.5, running ? 22 : 12, reach);
    body.feet[0] = { x: -LEG.hipX + left.forward, y: LEG.thigh + LEG.shin - left.lift, pole: 'forward', planted: left.lift < 1 };
    body.feet[1] = { x: LEG.hipX + right.forward, y: LEG.thigh + LEG.shin - right.lift, pole: 'forward', planted: right.lift < 1 };
    // Arms swing the opposite way to the legs.
    body.armSwing = [-left.forward * 0.9, -right.forward * 0.9];
    body.hipDrop = running ? 6 : 2;
    body.lean = leanBase + (running ? 14 : 4);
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

// The solved leg angles for a body.
export function legsFor(body) {
  return [legAnglesFor(body.feet[0], -1), legAnglesFor(body.feet[1], 1)];
}

// Every foot stays on or above the ground line.
export function feetOnGround(body) {
  const lowest = LEG.thigh + LEG.shin;
  return body.feet.every((foot) => foot.y <= lowest + 0.01 && foot.y > 0);
}
