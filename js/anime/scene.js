// scene.js - the background and the falling petals. The maths here is pure and
// closed-form, so a petal at time t is the same whether you got there by
// playing, scrubbing forward or scrubbing backwards.

import { ease } from '../ai/easing.js';
import { hash01 } from './rig.js';

// One petal, from its index, the seed and the time.
export function petalAt(seed, index, t, W, H, count = 18) {
  const time = Number(t) || 0;
  const width = Number(W) || 360;
  const height = Number(H) || 640;

  const startX = hash01(seed, index * 4 + 1);
  const startY = hash01(seed, index * 4 + 2);
  const speedX = 0.01 + 0.03 * hash01(seed, index * 4 + 3);
  const fall = 0.04 + 0.09 * hash01(seed, index * 4 + 4);
  const size = 3 + 4 * hash01(seed, index + 100);
  const spin = 0.4 + 1.6 * hash01(seed, index + 200);
  const wobble = 6 + 14 * hash01(seed, index + 300);

  // Wrapped into 0..1, so it is periodic and always in bounds.
  const wrappedX = ((startX + speedX * time) % 1 + 1) % 1;
  const wrappedY = ((startY + fall * time) % 1.2 + 1.2) % 1.2;

  const x = wrappedX * width + Math.sin((time * 0.7) + index) * wobble;
  const y = wrappedY * height - 0.1 * height;

  return {
    x: Math.max(-20, Math.min(width + 20, x)),
    y: Math.max(-20, Math.min(height + 20, y)),
    size,
    rotation: (spin * time + index) % (Math.PI * 2),
    alpha: 0.35 + 0.5 * hash01(seed, index + 400),
    index,
  };
}

// All the petals at one moment.
export function petals(seed, t, W, H, count = 18) {
  const list = [];
  for (let index = 0; index < count; index++) list.push(petalAt(seed, index, t, W, H, count));
  return list;
}

// A cloud's x position, wrapping across the sky.
export function cloudX(seed, index, t, W) {
  const width = Number(W) || 360;
  const speed = 0.004 + 0.008 * hash01(seed, index + 500);
  const start = hash01(seed, index + 600);
  const wrapped = ((start + speed * (Number(t) || 0)) % 1 + 1) % 1;
  return wrapped * (width + 160) - 80;
}

// The camera, moved between keyframes with the editor's own easing.
// keys: [{ t, x, y, zoom, ease }]
export function cameraAt(keys, t) {
  const list = (Array.isArray(keys) ? keys : []).filter((key) => key && Number.isFinite(Number(key.t)));
  if (!list.length) return { x: 0, y: 0, zoom: 1 };
  const sorted = list.slice().sort((a, b) => a.t - b.t);
  const time = Number(t) || 0;
  if (time <= sorted[0].t) return pick(sorted[0]);
  const last = sorted[sorted.length - 1];
  if (time >= last.t) return pick(last);

  for (let index = 1; index < sorted.length; index++) {
    const right = sorted[index];
    if (time <= right.t) {
      const left = sorted[index - 1];
      const span = right.t - left.t;
      const progress = span <= 0 ? 1 : (time - left.t) / span;
      const shaped = ease(left.ease || 'easeInOut', progress);
      return {
        x: mix(left.x, right.x, shaped),
        y: mix(left.y, right.y, shaped),
        zoom: mix(left.zoom === undefined ? 1 : left.zoom, right.zoom === undefined ? 1 : right.zoom, shaped),
      };
    }
  }
  return pick(last);
}

function pick(key) {
  return {
    x: Number(key.x) || 0,
    y: Number(key.y) || 0,
    zoom: key.zoom === undefined ? 1 : Number(key.zoom),
  };
}

function mix(a, b, amount) {
  const from = Number(a) || 0;
  const to = Number(b) || 0;
  return from + (to - from) * amount;
}

// A gentle default camera drift, for the "camera pan" switch.
export function driftKeys(seed, duration = 12) {
  const start = 0.5 + (hash01(seed, 700) - 0.5) * 0.06;
  return [
    { t: 0, x: start, y: 0.5, zoom: 1, ease: 'easeInOut' },
    { t: duration / 2, x: start + 0.05, y: 0.48, zoom: 1.04, ease: 'easeInOut' },
    { t: duration, x: start - 0.02, y: 0.5, zoom: 1, ease: 'easeInOut' },
  ];
}

// Star twinkle, closed-form, for the night sky.
export function starAlpha(seed, index, t) {
  const base = 0.3 + 0.6 * hash01(seed, index + 800);
  const speed = 0.6 + 2.4 * hash01(seed, index + 900);
  return base * (0.65 + 0.35 * Math.sin((Number(t) || 0) * speed + index));
}
