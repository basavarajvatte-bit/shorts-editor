// easing.js - the speed curves between two keyframes. Pure maths, no DOM.
// Every curve starts at 0 and ends at 1.

function clamp01(t) {
  if (!Number.isFinite(t)) return 0;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t;
}

const CURVES = {
  linear: (t) => t,

  easeIn: (t) => t * t * t,

  easeOut: (t) => 1 - Math.pow(1 - t, 3),

  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),

  // Stays at the start value, then jumps at the very end.
  hold: (t) => (t >= 1 ? 1 : 0),

  // Goes a little past the target, then settles back.
  backOut: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },

  bounceOut: (t) => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) {
      const u = t - 1.5 / d1;
      return n1 * u * u + 0.75;
    }
    if (t < 2.5 / d1) {
      const u = t - 2.25 / d1;
      return n1 * u * u + 0.9375;
    }
    const u = t - 2.625 / d1;
    return n1 * u * u + 0.984375;
  },

  elasticOut: (t) => {
    if (t === 0 || t === 1) return t;
    const c4 = (2 * Math.PI) / 3;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  },
};

export const EASING_NAMES = Object.keys(CURVES);

export function ease(name, t) {
  const curve = CURVES[name] || CURVES.linear;
  return curve(clamp01(t));
}

// Turn "t" (seconds, a percent of the owner's length, or "end") into seconds.
export function keyTime(value, ownerDuration) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value !== 'string') return 0;
  const text = value.trim().toLowerCase();
  if (text === 'end') return Number(ownerDuration) || 0;
  if (text.endsWith('%')) {
    const percent = Number(text.slice(0, -1));
    if (!Number.isFinite(percent)) return 0;
    return (Math.max(0, Math.min(100, percent)) / 100) * (Number(ownerDuration) || 0);
  }
  const seconds = Number(text);
  return Number.isFinite(seconds) ? seconds : 0;
}

// Sorted keys, so the app never depends on the script's order.
export function sortKeys(keys, ownerDuration) {
  const prepared = (Array.isArray(keys) ? keys : [])
    .filter((key) => key && typeof key === 'object' && key.v !== undefined)
    .map((key) => ({
      t: Math.max(0, keyTime(key.t, ownerDuration)),
      v: key.v,
      ease: key.ease || 'linear',
    }));
  prepared.sort((a, b) => a.t - b.t);
  return prepared;
}

// The value at "time" seconds inside the owner.
// Before the first key it holds the first value; after the last, the last value.
export function valueAt(keys, time, ownerDuration) {
  const sorted = sortKeys(keys, ownerDuration);
  if (!sorted.length) return undefined;
  if (time <= sorted[0].t) return sorted[0].v;
  const last = sorted[sorted.length - 1];
  if (time >= last.t) return last.v;

  for (let i = 1; i < sorted.length; i++) {
    const right = sorted[i];
    if (time <= right.t) {
      const left = sorted[i - 1];
      const span = right.t - left.t;
      if (span <= 0) return right.v;
      const progress = (time - left.t) / span;
      const shaped = ease(left.ease, progress);
      return left.v + (right.v - left.v) * shaped;
    }
  }
  return last.v;
}

// A number, or a keyframe object, resolved at a time.
export function resolveNumber(value, time, ownerDuration, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value.keys)) {
    const result = valueAt(value.keys, time, ownerDuration);
    return typeof result === 'number' && Number.isFinite(result) ? result : fallback;
  }
  return fallback;
}
