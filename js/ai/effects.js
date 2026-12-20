// effects.js - the 13 effects, drawn on a 2D canvas.
// Anything random is seeded from the timeline time, so a paused frame is
// stable and the export matches the preview.

import { hexToRgb } from './grades.js';

// A small repeatable random generator.
export function seededRandom(seed) {
  let state = (Math.floor(Math.abs(seed)) % 2147483647) || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function effectSeed(time, index) {
  return Math.round((Number(time) || 0) * 1000) + index * 7919;
}

function scratch(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function copyInto(ctx, source, width, height) {
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
}

// Applies one effect to the canvas in place.
function applyOne(ctx, canvas, effect, time, index) {
  const w = canvas.width;
  const h = canvas.height;
  const type = effect.type;

  if (type === 'blur') {
    const radius = Number(effect.radius) || 0;
    if (radius <= 0) return;
    const copy = scratch(w, h);
    copy.getContext('2d').drawImage(canvas, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.filter = 'blur(' + radius + 'px)';
    ctx.drawImage(copy, 0, 0);
    ctx.filter = 'none';
    return;
  }

  if (type === 'zoomBlur') {
    const amount = Math.min(1, Math.max(0, Number(effect.amount) || 0));
    if (amount <= 0) return;
    const cx = (effect.cx === undefined ? 0.5 : Number(effect.cx)) * w;
    const cy = (effect.cy === undefined ? 0.5 : Number(effect.cy)) * h;
    const copy = scratch(w, h);
    copy.getContext('2d').drawImage(canvas, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 6; i++) {
      const scale = 1 + amount * (i / 6);
      ctx.drawImage(copy, cx - (cx * scale), cy - (cy * scale), w * scale, h * scale);
    }
    ctx.globalAlpha = 1;
    // Fill any see-through corner with the original, so the picture stays
    // fully opaque for the steps that come after.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(copy, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    return;
  }

  if (type === 'pixelate') {
    const size = Math.max(2, Number(effect.size) || 8);
    // The same block grid the shader uses: blocks = size of the picture / size,
    // and every pixel in a block takes the colour at the block's centre.
    const blocksX = Math.max(1, w / size);
    const blocksY = Math.max(1, h / size);
    const image = ctx.getImageData(0, 0, w, h);
    const data = image.data;
    const original = new Uint8ClampedArray(data);

    const sample = (px, py) => {
      const sx = Math.min(w - 1, Math.max(0, Math.floor(px)));
      const sy = Math.min(h - 1, Math.max(0, Math.floor(py)));
      const i = (sy * w + sx) * 4;
      return [original[i], original[i + 1], original[i + 2], original[i + 3]];
    };

    for (let y = 0; y < h; y++) {
      const cellY = Math.floor(((y + 0.5) / h) * blocksY);
      const centreY = ((cellY + 0.5) / blocksY) * h;
      for (let x = 0; x < w; x++) {
        const cellX = Math.floor(((x + 0.5) / w) * blocksX);
        const centreX = ((cellX + 0.5) / blocksX) * w;
        const colour = sample(centreX, centreY);
        const i = (y * w + x) * 4;
        data[i] = colour[0];
        data[i + 1] = colour[1];
        data[i + 2] = colour[2];
      }
    }
    ctx.putImageData(image, 0, 0);
    return;
  }

  if (type === 'rgbSplit') {
    const amount = Math.min(0.05, Math.max(0, Number(effect.amount) || 0));
    const angle = ((Number(effect.angle) || 0) * Math.PI) / 180;
    // Whole pixels, the same rounding the shader uses.
    const dx = Math.round(Math.cos(angle) * amount * w);
    const dy = Math.round(Math.sin(angle) * amount * h);
    const image = ctx.getImageData(0, 0, w, h);
    const data = image.data;
    const original = new Uint8ClampedArray(data);
    const shift = (x, y, channel) => {
      const sx = Math.min(w - 1, Math.max(0, x));
      const sy = Math.min(h - 1, Math.max(0, y));
      return original[(sy * w + sx) * 4 + channel];
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        data[i] = shift(Math.round(x - dx), y, 0);
        data[i + 1] = shift(x, y, 1);
        data[i + 2] = shift(Math.round(x + dx), y, 2);
      }
    }
    ctx.putImageData(image, 0, 0);
    return;
  }

  if (type === 'glitch') {
    const intensity = Math.min(1, Math.max(0, Number(effect.intensity) || 0));
    const speed = Math.max(0.1, Number(effect.speed) || 1);
    const random = seededRandom(effectSeed(time * speed, index));
    const copy = scratch(w, h);
    copy.getContext('2d').drawImage(canvas, 0, 0);
    const slices = 6 + Math.round(intensity * 10);
    for (let i = 0; i < slices; i++) {
      const sy = random() * h;
      const sh = Math.max(2, random() * (h / 12));
      const dx = (random() - 0.5) * intensity * w * 0.12;
      ctx.drawImage(copy, 0, sy, w, sh, dx, sy, w, sh);
    }
    return;
  }

  if (type === 'shake') {
    const intensity = Math.min(1, Math.max(0, Number(effect.intensity) || 0));
    const speed = Math.max(0.1, Number(effect.speed) || 1);
    const random = seededRandom(effectSeed(time * speed, index));
    const dx = (random() - 0.5) * intensity * w * 0.06;
    const dy = (random() - 0.5) * intensity * h * 0.06;
    const copy = scratch(w, h);
    copy.getContext('2d').drawImage(canvas, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(copy, dx, dy);
    return;
  }

  if (type === 'mirror') {
    const mode = effect.mode || 'left';
    const copy = scratch(w, h);
    copy.getContext('2d').drawImage(canvas, 0, 0);
    const c = copy.getContext('2d');
    if (mode === 'left' || mode === 'quad') {
      ctx.save();
      ctx.translate(w / 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(copy, 0, 0, w / 2, h, 0, 0, w / 2, h);
      ctx.restore();
    }
    if (mode === 'right' || mode === 'quad') {
      ctx.save();
      ctx.translate(w / 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(copy, w / 2, 0, w / 2, h, 0, 0, w / 2, h);
      ctx.restore();
    }
    if (mode === 'top' || mode === 'quad') {
      ctx.save();
      ctx.translate(0, h / 2);
      ctx.scale(1, -1);
      ctx.drawImage(copy, 0, 0, w, h / 2, 0, 0, w, h / 2);
      ctx.restore();
    }
    if (mode === 'bottom' || mode === 'quad') {
      ctx.save();
      ctx.translate(0, h / 2);
      ctx.scale(1, -1);
      ctx.drawImage(copy, 0, h / 2, w, h / 2, 0, 0, w, h / 2);
      ctx.restore();
    }
    return;
  }

  if (type === 'bloom') {
    const strength = Math.min(2, Math.max(0, Number(effect.strength) || 0));
    if (strength <= 0) return;
    const radius = Number(effect.radius) || 12;
    const copy = scratch(w, h);
    const cctx = copy.getContext('2d');
    cctx.drawImage(canvas, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, strength * 0.5);
    ctx.filter = 'blur(' + radius + 'px) brightness(1.4)';
    ctx.drawImage(copy, 0, 0);
    ctx.restore();
    ctx.filter = 'none';
    return;
  }

  if (type === 'vhs') {
    const intensity = Math.min(1, Math.max(0, Number(effect.intensity) || 0));
    const random = seededRandom(effectSeed(time, index));
    const copy = scratch(w, h);
    copy.getContext('2d').drawImage(canvas, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(copy, 0, 0);
    // A wobbling band and a colour fringe.
    const bandY = random() * h;
    ctx.save();
    ctx.globalAlpha = 0.25 * intensity;
    ctx.drawImage(copy, 0, bandY, w, h / 30, 4 * intensity, bandY, w, h / 30);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.12 * intensity;
    ctx.drawImage(copy, 2 * intensity, 0);
    ctx.restore();
    return;
  }

  if (type === 'scanlines') {
    const intensity = Math.min(1, Math.max(0, Number(effect.intensity) || 0));
    const count = Math.max(50, Math.min(1000, Number(effect.count) || 200));
    // Row by row, with the same formula as the shader, so the bands land on
    // exactly the same lines.
    const gap = Math.max(1, h / count);
    const image = ctx.getImageData(0, 0, w, h);
    const data = image.data;
    for (let y = 0; y < h; y++) {
      const band = ((y + 0.5) / gap) % 1;
      if (band < 0.5) continue;
      const factor = 1 - intensity * 0.5;
      const start = y * w * 4;
      for (let x = 0; x < w * 4; x += 4) {
        const i = start + x;
        data[i] = data[i] * factor;
        data[i + 1] = data[i + 1] * factor;
        data[i + 2] = data[i + 2] * factor;
      }
    }
    ctx.putImageData(image, 0, 0);
    return;
  }

  if (type === 'posterize' || type === 'invert' || type === 'duotone') {
    const image = ctx.getImageData(0, 0, w, h);
    const data = image.data;

    if (type === 'posterize') {
      const levels = Math.max(2, Math.min(16, Math.round(Number(effect.levels) || 4)));
      const step = 255 / (levels - 1);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.round(data[i] / step) * step;
        data[i + 1] = Math.round(data[i + 1] / step) * step;
        data[i + 2] = Math.round(data[i + 2] / step) * step;
      }
    } else if (type === 'invert') {
      const amount = Math.min(1, Math.max(0, Number(effect.strength) || 0));
      for (let i = 0; i < data.length; i += 4) {
        data[i] = data[i] + (255 - data[i] * 2) * amount;
        data[i + 1] = data[i + 1] + (255 - data[i + 1] * 2) * amount;
        data[i + 2] = data[i + 2] + (255 - data[i + 2] * 2) * amount;
      }
    } else {
      const amount = Math.min(1, Math.max(0, Number(effect.strength) === 0 ? 1 : (effect.strength === undefined ? 1 : Number(effect.strength))));
      const dark = hexToRgb(effect.dark || '#000000');
      const light = hexToRgb(effect.light || '#ffffff');
      for (let i = 0; i < data.length; i += 4) {
        const luma = (data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) / 255;
        const r = (dark.r + (light.r - dark.r) * luma) * 255;
        const g = (dark.g + (light.g - dark.g) * luma) * 255;
        const b = (dark.b + (light.b - dark.b) * luma) * 255;
        data[i] = data[i] + (r - data[i]) * amount;
        data[i + 1] = data[i + 1] + (g - data[i + 1]) * amount;
        data[i + 2] = data[i + 2] + (b - data[i + 2]) * amount;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
}

// Runs the effect list in order. Returns true when anything was done.
export function applyEffects(ctx, canvas, effects, time) {
  if (!Array.isArray(effects) || !effects.length) return false;
  let did = false;
  effects.forEach((effect, index) => {
    if (!effect || !effect.type) return;
    if (effect.enabled === false) return;
    applyOne(ctx, canvas, effect, time, index);
    did = true;
  });
  return did;
}
