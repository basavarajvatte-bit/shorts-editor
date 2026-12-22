// rig.js - the character's numbers. Pure: no DOM, no canvas.
// Everything here is a closed-form function of (seed, t), so preview, scrub
// and export always produce the same pose for the same time.

// mulberry32: a small, fast, repeatable generator.
export function mulberry32(seed) {
  let a = (Number(seed) || 0) >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A repeatable number from a seed and an index, without keeping any state.
export function hash01(seed, index) {
  return mulberry32((Number(seed) || 0) + Math.imul(Number(index) || 0, 7919) + 1)();
}

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const DEFAULT_PARAMS = {
  seed: 20260101,
  hairStyle: 'long',
  hair: '#f2a0c0',
  eye: '#3fb8c8',
  skin: '#f7d9c4',
  outfit: '#4a6fd4',
  ribbon: '#ffd24a',
};

// How far a pose may move in one frame at 60 fps, per channel.
// The blink has the steepest slope (a 0.16 s triangle), so it is the largest.
export const POSE_EPSILON = {
  tilt: 0.12,
  breathe: 0.004,
  hairSway: 0.12,
  eyeLookX: 0.03,
  eyeLookY: 0.03,
  // The blink is the steepest thing in the pose: a 0.16 s triangle goes from
  // 1 to 0 and back, so it moves 1/0.08 = 12.5 per second, which is 0.21 in
  // one 60 fps frame.
  blink: 0.21,
  mouth: 0.03,
};

// Returns { ok, errors } with plain messages.
export function validateParams(params) {
  const errors = [];
  const value = params || {};

  if (!Number.isFinite(Number(value.seed))) errors.push('The seed must be a number.');
  if (value.hairStyle !== 'long' && value.hairStyle !== 'bob') {
    errors.push('The hair style must be "long" or "bob".');
  }
  for (const key of ['hair', 'eye', 'skin', 'outfit', 'ribbon']) {
    if (typeof value[key] !== 'string' || !HEX.test(value[key])) {
      errors.push('The ' + key + ' colour must look like #ff8800.');
    }
  }

  return { ok: errors.length === 0, errors };
}

// Fills in anything missing, so the rest of the code never sees undefined.
export function normaliseParams(params) {
  const value = params || {};
  return {
    seed: Number.isFinite(Number(value.seed)) ? Math.round(Number(value.seed)) : DEFAULT_PARAMS.seed,
    hairStyle: value.hairStyle === 'bob' ? 'bob' : 'long',
    hair: HEX.test(value.hair || '') ? value.hair : DEFAULT_PARAMS.hair,
    eye: HEX.test(value.eye || '') ? value.eye : DEFAULT_PARAMS.eye,
    skin: HEX.test(value.skin || '') ? value.skin : DEFAULT_PARAMS.skin,
    outfit: HEX.test(value.outfit || '') ? value.outfit : DEFAULT_PARAMS.outfit,
    ribbon: HEX.test(value.ribbon || '') ? value.ribbon : DEFAULT_PARAMS.ribbon,
  };
}

// When the eyes close, worked out from the seed with no stored state.
// A blink lasts 0.16 s and happens every 2.5 to 5.5 s.
export function blinkTimes(seed) {
  return { minGap: 2.5, maxGap: 5.5, duration: 0.16 };
}

// 1 = wide open, 0 = fully closed. A triangle, so it is continuous.
export function blinkOpenness(t, seed) {
  const { minGap, maxGap, duration } = blinkTimes(seed);
  const time = Number(t) || 0;
  if (time <= 0) return 1;

  let start = 0;
  for (let index = 0; index < 100000; index++) {
    const gap = minGap + (maxGap - minGap) * hash01(seed, index);
    start += gap;
    if (start > time) return 1;
    if (time <= start + duration) {
      const progress = (time - start) / duration;
      // Triangle: open at the edges, closed in the middle.
      return Math.abs(2 * progress - 1);
    }
  }
  return 1;
}

// The list of blink starts in a range, for the tests.
export function blinkStarts(seed, from, to) {
  const { minGap, maxGap } = blinkTimes(seed);
  const starts = [];
  let start = 0;
  for (let index = 0; index < 100000; index++) {
    const gap = minGap + (maxGap - minGap) * hash01(seed, index);
    start += gap;
    if (start > to) break;
    if (start >= from) starts.push(start);
  }
  return starts;
}

// The whole pose at one moment. mouth is 0..1 and comes from the lip-sync.
export function evaluatePose(params, t, mouth = 0) {
  const p = normaliseParams(params);
  const time = Number(t) || 0;
  const seed = p.seed;

  // A phase per channel, so the movements are not all in step.
  const phase = (index) => hash01(seed, 100 + index) * Math.PI * 2;
  const turn = (period) => (time / period) * Math.PI * 2;

  return {
    tilt: 2.2 * Math.sin(turn(6.4) + phase(1)),
    breathe: 1 + 0.012 * Math.sin(turn(3.8) + phase(2)),
    hairSway: 3.5 * Math.sin(turn(5.2) + phase(3)),
    eyeLookX: 0.35 * Math.sin(turn(9.1) + phase(4)),
    eyeLookY: 0.2 * Math.sin(turn(11.3) + phase(5)),
    blink: blinkOpenness(time, seed),
    mouth: Math.max(0, Math.min(1, Number(mouth) || 0)),
  };
}

// How far apart two poses are, per channel. Used by the continuity test.
export function poseDistance(a, b) {
  const out = {};
  for (const key of Object.keys(POSE_EPSILON)) {
    out[key] = Math.abs((a && a[key] !== undefined ? a[key] : 0) - (b && b[key] !== undefined ? b[key] : 0));
  }
  return out;
}
