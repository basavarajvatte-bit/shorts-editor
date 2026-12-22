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

// --- the drawing part ---------------------------------------------------
// Gradients are cached per size, so the frame loop allocates nothing.

const gradientCache = new Map();

function cachedGradient(ctx, key, width, height, build) {
  const id = key + ':' + Math.round(width) + 'x' + Math.round(height);
  let gradient = gradientCache.get(id);
  if (!gradient) {
    gradient = build(ctx, width, height);
    gradientCache.set(id, gradient);
    if (gradientCache.size > 24) {
      // Keep the cache small on a phone.
      const first = gradientCache.keys().next().value;
      gradientCache.delete(first);
    }
  }
  return gradient;
}

function drawSunsetHills(ctx, t, W, H, seed) {
  const sky = cachedGradient(ctx, 'sunset-sky', W, H, (target, width, height) => {
    const gradient = target.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#2b1b4a');
    gradient.addColorStop(0.42, '#8c4a7a');
    gradient.addColorStop(0.68, '#e58b6a');
    gradient.addColorStop(1, '#f7c98b');
    return gradient;
  });
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // The sun, low and warm.
  const sunX = W * 0.72;
  const sunY = H * 0.62;
  const glow = cachedGradient(ctx, 'sunset-glow', W, H, (target, width, height) => {
    const gradient = target.createRadialGradient(width * 0.72, height * 0.62, 4, width * 0.72, height * 0.62, height * 0.42);
    gradient.addColorStop(0, 'rgba(255,236,190,0.95)');
    gradient.addColorStop(0.25, 'rgba(255,190,140,0.5)');
    gradient.addColorStop(1, 'rgba(255,150,120,0)');
    return gradient;
  });
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.beginPath();
  ctx.arc(sunX, sunY, H * 0.055, 0, Math.PI * 2);
  ctx.fillStyle = '#fff2cf';
  ctx.fill();

  // Clouds drifting, slowest at the back.
  for (let layer = 0; layer < 2; layer++) {
    for (let index = 0; index < 3; index++) {
      const x = cloudX(seed + layer * 13, index + layer * 5, t * (1 - layer * 0.4), W);
      const y = H * (0.16 + layer * 0.1) + Math.sin(index) * 12;
      const scale = 0.7 + layer * 0.5;
      ctx.beginPath();
      ctx.ellipse(x, y, 46 * scale, 16 * scale, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 34 * scale, y + 4 * scale, 30 * scale, 12 * scale, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 32 * scale, y + 5 * scale, 26 * scale, 10 * scale, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,225,235,' + (0.32 - layer * 0.1) + ')';
      ctx.fill();
    }
  }

  // Three hill layers, each moving a little more than the one behind it.
  const colours = ['#5b3a63', '#402a52', '#251a38'];
  for (let layer = 0; layer < 3; layer++) {
    const speed = 6 + layer * 10;
    const offset = (t * speed) % (W * 2);
    const baseY = H * (0.72 + layer * 0.07);
    ctx.beginPath();
    ctx.moveTo(-W, H);
    for (let x = -W; x <= W * 2; x += 24) {
      const wave = Math.sin((x + offset) / (90 + layer * 30)) * (16 + layer * 8);
      ctx.lineTo(x, baseY + wave);
    }
    ctx.lineTo(W * 2, H);
    ctx.closePath();
    ctx.fillStyle = colours[layer];
    ctx.fill();
  }
}

function drawNightSky(ctx, t, W, H, seed) {
  const sky = cachedGradient(ctx, 'night-sky', W, H, (target, width, height) => {
    const gradient = target.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#080a1f');
    gradient.addColorStop(0.6, '#151a3d');
    gradient.addColorStop(1, '#2b2050');
    return gradient;
  });
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Stars, twinkling closed-form.
  for (let index = 0; index < 40; index++) {
    const x = hash01(seed, index + 1000) * W;
    const y = hash01(seed, index + 1100) * H * 0.7;
    const radius = 0.7 + hash01(seed, index + 1200) * 1.5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,' + starAlpha(seed, index, t).toFixed(3) + ')';
    ctx.fill();
  }

  // The moon, with a soft halo.
  const moonX = W * 0.74;
  const moonY = H * 0.2;
  const halo = cachedGradient(ctx, 'moon-halo', W, H, (target, width, height) => {
    const gradient = target.createRadialGradient(width * 0.74, height * 0.2, 6, width * 0.74, height * 0.2, height * 0.3);
    gradient.addColorStop(0, 'rgba(240,244,255,0.5)');
    gradient.addColorStop(1, 'rgba(200,220,255,0)');
    return gradient;
  });
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);
  ctx.beginPath();
  ctx.arc(moonX, moonY, H * 0.06, 0, Math.PI * 2);
  ctx.fillStyle = '#f4f7ff';
  ctx.fill();

  // Dark hills at the bottom.
  for (let layer = 0; layer < 2; layer++) {
    const baseY = H * (0.8 + layer * 0.06);
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) {
      ctx.lineTo(x, baseY + Math.sin((x + layer * 40) / 70) * 14);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = layer === 0 ? '#141230' : '#0a0820';
    ctx.fill();
  }
}

// The background and the particles for one moment.
export function drawScene(ctx, options) {
  const {
    background = 'sunset_hills', particles = 'petals', seed = 1,
    t = 0, width = 360, height = 640, camera = null,
  } = options || {};

  ctx.save();
  if (camera) {
    ctx.translate(width / 2, height / 2);
    ctx.scale(camera.zoom || 1, camera.zoom || 1);
    ctx.translate(-width * (camera.x || 0.5), -height * (camera.y || 0.5));
  }

  if (background === 'night_sky') drawNightSky(ctx, t, width, height, seed);
  else if (background === 'plain') {
    ctx.fillStyle = '#dfe7f2';
    ctx.fillRect(-width, -height, width * 3, height * 3);
  } else drawSunsetHills(ctx, t, width, height, seed);

  if (particles === 'petals') {
    for (const petal of petals(seed, t, width, height)) {
      ctx.save();
      ctx.translate(petal.x, petal.y);
      ctx.rotate(petal.rotation);
      ctx.globalAlpha = petal.alpha;
      ctx.beginPath();
      ctx.ellipse(0, 0, petal.size, petal.size * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffc7d8';
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

// For the tests and the page: forget the cached gradients.
export function clearSceneCache() {
  gradientCache.clear();
}
