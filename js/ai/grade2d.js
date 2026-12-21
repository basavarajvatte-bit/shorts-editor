// grade2d.js - the colour grade on a 2D canvas, in the documented order.
// The per-channel tone work is done through three lookup tables, then the
// cross-channel steps (saturation, vibrance, hue, split tone, fade) run per
// pixel. Fast enough at preview size, and exact at export size.

import { normaliseGrade, gradeChannel, gradePixel, isNeutral, hexToRgb, combineGrades } from './grades.js';

// The reference formulas in docs/RENDER-PARITY.md. Both paths use these.

// How much the vignette darkens a point, as a factor 0..1.
export function vignetteFactor(u, v, amount, size, softness) {
  if (!amount) return 1;
  const px = (u - 0.5) * 2;
  const py = (v - 0.5) * 2;
  const r = Math.sqrt(px * px + py * py);
  const r0 = size;
  const r1 = r0 + Math.max(0.05, softness);
  const t = Math.min(1, Math.max(0, (r - r0) / (r1 - r0)));
  return 1 - amount * t;
}

// The signed grain value at one cell, centred on zero.
export function grainValue(cellX, cellY, row) {
  const v = Math.sin(cellX * 127.1 + cellY * 311.7 + row * 0.618) * 43758.5453;
  return (v - Math.floor(v)) - 0.5;
}

// A grade with its look already mixed in.
export function prepareGrade(grade) {
  if (!grade) return normaliseGrade({});
  return normaliseGrade(combineGrades(grade, grade.look));
}
import { seededRandom, effectSeed } from './effects.js';

// Three tables of 256 values for the tone part of the grade.
export function buildLuts(grade) {
  const g = prepareGrade(grade);
  const tables = [new Uint8ClampedArray(256), new Uint8ClampedArray(256), new Uint8ClampedArray(256)];
  for (let channel = 0; channel < 3; channel++) {
    for (let i = 0; i < 256; i++) {
      tables[channel][i] = Math.round(gradeChannel(i / 255, channel, g) * 255);
    }
  }
  return tables;
}

// Does the grade need the slower per-pixel cross-channel pass?
// The fast path only runs the three tone tables, so anything that needs all
// three channels together - saturation, vibrance, hue, fade, split tone, the
// colour bands and an imported LUT - must use the full pixel pass.
export function needsPixelPass(grade) {
  const g = prepareGrade(grade);
  if (g.saturation || g.vibrance || g.hue || g.fade) return true;
  if (g.splitTone && g.splitTone.strength) return true;
  if (g.hsl && Object.values(g.hsl).some((band) => band && (band.hue || band.sat || band.lum))) return true;
  if (g.lut && g.lutData) return true;
  return false;
}

function clamp255(value) {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}

// Grades the pixels of a canvas in place.
export function applyGrade(ctx, canvas, grade) {
  const g = prepareGrade(grade);
  if (isNeutral(g)) return false;

  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h) return false;

  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  const luts = buildLuts(g);
  const [lutR, lutG, lutB] = luts;
  const pixelPass = needsPixelPass(g);

  for (let i = 0; i < data.length; i += 4) {
    if (pixelPass) {
      const [r, gg, b] = gradePixel(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, g);
      data[i] = Math.round(r * 255);
      data[i + 1] = Math.round(gg * 255);
      data[i + 2] = Math.round(b * 255);
    } else {
      data[i] = lutR[data[i]];
      data[i + 1] = lutG[data[i + 1]];
      data[i + 2] = lutB[data[i + 2]];
    }
  }

  ctx.putImageData(image, 0, 0);
  return true;
}

// Dark corners.
export function drawVignette(ctx, width, height, vignette) {
  if (!vignette || !vignette.amount) return;
  const amount = Math.min(1, Math.max(0, vignette.amount));
  const size = Math.min(1, Math.max(0, vignette.size === undefined ? 0.5 : vignette.size));
  const softness = Math.min(1, Math.max(0, vignette.softness === undefined ? 0.5 : vignette.softness));

  // The gradient is drawn in the picture's own space (1 unit = half the
  // canvas), which gives the same ellipse the shader computes.
  const r0 = size;
  const r1 = r0 + Math.max(0.05, softness);

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(width / 2, height / 2);
  const gradient = ctx.createRadialGradient(0, 0, r0, 0, 0, r1);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,' + amount + ')');
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// Film grain, the same on every render of the same moment.
export function drawGrain(ctx, canvas, grain, time) {
  if (!grain || !grain.amount) return;
  const amount = Math.min(1, Math.max(0, grain.amount));
  const size = Math.max(0.5, Math.min(3, grain.size || 1));
  const cellSize = Math.max(1, 2 * size);
  const row = Math.floor((Number(time) || 0) * 60);
  const width = canvas.width;
  const height = canvas.height;

  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;

  for (let y = 0; y < height; y++) {
    const cellY = Math.floor(y / cellSize);
    for (let x = 0; x < width; x++) {
      const cellX = Math.floor(x / cellSize);
      const offset = grainValue(cellX, cellY, row) * amount * 0.5 * 255;
      const i = (y * width + x) * 4;
      data[i] = data[i] + offset;
      data[i + 1] = data[i + 1] + offset;
      data[i + 2] = data[i + 2] + offset;
    }
  }

  ctx.putImageData(image, 0, 0);
}

// Cinema bars.
export function drawLetterbox(ctx, width, height, letterbox) {
  if (!letterbox) return;
  const ratio = Math.max(1.33, Math.min(3, letterbox.ratio || 1.78));
  const pictureHeight = width / ratio;
  if (pictureHeight >= height) return;
  const bar = (height - pictureHeight) / 2;
  ctx.save();
  ctx.fillStyle = letterbox.color || '#000000';
  ctx.fillRect(0, 0, width, bar);
  ctx.fillRect(0, height - bar, width, bar);
  ctx.restore();
}

// Sharpen by drawing a blurred copy with an "overlay" blend at low alpha.
export function drawSharpen(ctx, canvas, amount) {
  if (!amount) return;
  const width = canvas.width;
  const height = canvas.height;
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  const original = new Uint8ClampedArray(data);
  const strength = amount * 2;

  const at = (x, y, channel) => {
    const cx = Math.min(width - 1, Math.max(0, x));
    const cy = Math.min(height - 1, Math.max(0, y));
    return original[(cy * width + cx) * 4 + channel];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const centre = at(x, y, channel);
        const blur = (4 * centre + at(x - 1, y, channel) + at(x + 1, y, channel)
          + at(x, y - 1, channel) + at(x, y + 1, channel)) / 8;
        data[i + channel] = centre + (centre - blur) * strength;
      }
    }
  }

  ctx.putImageData(image, 0, 0);
}

// A mask: keep only part of the picture (or only grade part of it).
// Returns a path-drawing function the caller can use with ctx.clip().
export function maskPath(ctx, mask, width, height) {
  const shape = mask.shape || 'rect';
  const cx = (mask.x === undefined ? 0.5 : mask.x) * width;
  const cy = (mask.y === undefined ? 0.5 : mask.y) * height;
  const w = (mask.w === undefined ? 1 : mask.w) * width;
  const h = (mask.h === undefined ? 1 : mask.h) * height;

  ctx.beginPath();
  if (shape === 'ellipse') {
    ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else {
    ctx.rect(cx - w / 2, cy - h / 2, w, h);
  }
}

// Everything after the picture, in the order the brief gives.
export function finishFrame(ctx, canvas, grade, effects, time) {
  const g = prepareGrade(grade || {});

  if (g.sharpen) drawSharpen(ctx, canvas, g.sharpen);
  if (g.vignette) drawVignette(ctx, canvas.width, canvas.height, g.vignette);
  if (g.grain) drawGrain(ctx, canvas, g.grain, time);
  if (g.letterbox) drawLetterbox(ctx, canvas.width, canvas.height, g.letterbox);
}
