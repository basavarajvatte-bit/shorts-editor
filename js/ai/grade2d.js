// grade2d.js - the colour grade on a 2D canvas, in the documented order.
// The per-channel tone work is done through three lookup tables, then the
// cross-channel steps (saturation, vibrance, hue, split tone, fade) run per
// pixel. Fast enough at preview size, and exact at export size.

import { normaliseGrade, gradeChannel, gradePixel, isNeutral, hexToRgb, combineGrades } from './grades.js';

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
export function needsPixelPass(grade) {
  const g = prepareGrade(grade);
  return !!(g.saturation || g.vibrance || g.hue || g.fade
    || (g.splitTone && g.splitTone.strength));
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

  const inner = size * 0.8;
  const outer = Math.max(inner + 0.05, inner + softness * 0.7);
  const gradient = ctx.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * inner * 0.5,
    width / 2, height / 2, Math.min(width, height) * outer * 0.75,
  );
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,' + amount + ')');

  ctx.save();
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

// Film grain, the same on every render of the same moment.
export function drawGrain(ctx, width, height, grain, time) {
  if (!grain || !grain.amount) return;
  const amount = Math.min(1, Math.max(0, grain.amount));
  const size = Math.max(0.5, Math.min(3, grain.size || 1));
  const step = Math.max(2, Math.round(2 * size));
  const random = seededRandom(effectSeed(time, 991));

  ctx.save();
  ctx.globalAlpha = amount * 0.35;
  ctx.fillStyle = '#ffffff';
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (random() > 0.82) ctx.fillRect(x, y, step, step);
    }
  }
  ctx.restore();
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
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  copy.getContext('2d').drawImage(canvas, 0, 0);

  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = Math.min(0.6, amount * 0.6);
  ctx.filter = 'blur(1px) contrast(1.4)';
  ctx.drawImage(copy, 0, 0);
  ctx.restore();
  ctx.filter = 'none';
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

  if (g.letterbox) drawLetterbox(ctx, canvas.width, canvas.height, g.letterbox);
  if (g.sharpen) drawSharpen(ctx, canvas, g.sharpen);
  if (g.vignette) drawVignette(ctx, canvas.width, canvas.height, g.vignette);
  if (g.grain) drawGrain(ctx, canvas.width, canvas.height, g.grain, time);
}
