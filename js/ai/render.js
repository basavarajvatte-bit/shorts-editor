// render.js - the ONE place a frame is drawn.
// The preview and the export both call renderFrame(), so what is seen is what
// is exported. WebGL2 does the per-pixel work when it is available; the 2D
// path is the fallback and does the same maths with the same lookup tables.

import { applyEffects } from './effects.js';
import { applyGrade, finishFrame, maskPath } from './grade2d.js';
import { createGlRenderer } from './glRender.js';

let glRenderer = null;

// The WebGL2 renderer, made once and reused.
export function getGlRenderer() {
  if (!glRenderer) glRenderer = createGlRenderer();
  return glRenderer;
}

export function rendererPath() {
  const gl = getGlRenderer();
  return gl.available ? 'webgl2' : 'basic';
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

// Draws a video frame with a fit mode, crop, transform and fades.
export function drawPicture(ctx, frame, width, height, video) {
  const item = frame.item;
  if (!item) return;

  const t = item.transform;
  const crop = t.crop;
  const vw = video && video.videoWidth ? video.videoWidth : 0;
  const vh = video && video.videoHeight ? video.videoHeight : 0;

  const sx = vw * crop.l;
  const sy = vh * crop.t;
  const sw = Math.max(1, vw * (1 - crop.l - crop.r));
  const sh = Math.max(1, vh * (1 - crop.t - crop.b));

  const fit = item.fit || 'fill';
  const containScale = vw ? Math.min(width / sw, height / sh) : 1;
  const coverScale = vw ? Math.max(width / sw, height / sh) : 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, t.opacity));
  ctx.translate(t.x * width, t.y * height);
  ctx.rotate((t.rotation * Math.PI) / 180);
  ctx.scale((t.flipX ? -1 : 1) * t.scale, (t.flipY ? -1 : 1) * t.scale);

  const drawWith = (scale, useFilter) => {
    const dw = sw * scale;
    const dh = sh * scale;
    if (useFilter) ctx.filter = useFilter;
    ctx.drawImage(video, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
    ctx.filter = 'none';
  };

  if (!vw || !vh) {
    // No picture yet: leave the background showing.
  } else if (fit === 'blurfill') {
    drawWith(coverScale * 1.15, 'blur(18px) brightness(0.8)');
    drawWith(containScale, 'none');
  } else if (fit === 'fit') {
    drawWith(containScale, 'none');
  } else {
    drawWith(coverScale, 'none');
  }

  ctx.restore();
}

// Soft or inverted mask, as an alpha layer.
function maskAlpha(mask, width, height) {
  const layer = makeCanvas(width, height);
  const lctx = layer.getContext('2d');
  const feather = Math.min(0.5, Math.max(0, Number(mask.feather) || 0));

  if (mask.invert) {
    // Everything outside the shape: fill all, then cut the shape out.
    lctx.fillStyle = '#ffffff';
    lctx.fillRect(0, 0, width, height);
    lctx.globalCompositeOperation = 'destination-out';
  }

  if (feather > 0) lctx.filter = 'blur(' + Math.round(feather * Math.min(width, height) * 0.5) + 'px)';
  lctx.fillStyle = '#ffffff';
  maskPath(lctx, mask, width, height);
  lctx.fill();
  lctx.filter = 'none';
  return layer;
}

// The picture, graded and with its effects.
// Returns { canvas, glDone } or null when nothing needs doing.
function workedPicture(frame, width, height, video) {
  const item = frame.item;
  const hasGrade = item.grade && Object.keys(item.grade).length > 0;
  const hasEffects = Array.isArray(item.effects) && item.effects.length > 0;
  const hasMask = !!item.mask;
  if (!hasGrade && !hasEffects && !hasMask) return null;

  const scratch = makeCanvas(width, height);
  const sctx = scratch.getContext('2d');
  drawPicture(sctx, frame, width, height, video);

  const gl = getGlRenderer();
  let result = scratch;
  let glDone = false;

  if (gl.available) {
    const out = gl.render(scratch, {
      grade: item.grade || {},
      effects: item.effects || [],
      time: frame.time,
      width,
      height,
    });
    if (out) {
      // The result is copied into a 2D canvas so the moving effects and the
      // mask can be applied on top.
      result = makeCanvas(width, height);
      result.getContext('2d').drawImage(out, 0, 0);
      glDone = true;

      const moving = (item.effects || []).filter((effect) => effect && effect.type && !gl.takesEffect(effect.type));
      if (moving.length) applyEffects(result.getContext('2d'), result, moving, frame.time);
    }
  }

  if (!glDone) {
    // The basic path: the same maths, done in JavaScript.
    if (hasGrade) applyGrade(sctx, scratch, item.grade);
    if (hasEffects) applyEffects(sctx, scratch, item.effects, frame.time);
  }

  if (hasMask) {
    const masked = makeCanvas(width, height);
    const mctx = masked.getContext('2d');
    mctx.drawImage(result, 0, 0);
    mctx.globalCompositeOperation = 'destination-in';
    mctx.drawImage(maskAlpha(item.mask, width, height), 0, 0);
    result = masked;
  }

  return { canvas: result, glDone };
}

// The whole frame: background, picture, grade, effects, masks, adjustments.
export function renderFrame(ctx, frame, width, height, video) {
  if (!ctx || !frame) return;

  const background = frame.canvas.background || '#000000';
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const item = frame.item;
  if (!item) return;

  if (item.type === 'color') {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, item.fade * item.transform.opacity));
    ctx.fillStyle = item.color || '#000000';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  const worked = workedPicture(frame, width, height, video);

  if (worked) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, item.transform.opacity));
    ctx.drawImage(worked.canvas, 0, 0, width, height);
    ctx.restore();
  } else {
    drawPicture(ctx, frame, width, height, video);
  }

  // Adjustments: colour ranges over the whole picture, on top of the clip.
  for (const adjustment of frame.adjustments || []) {
    if (!adjustment || !adjustment.grade) continue;
    ctx.save();
    ctx.globalAlpha = adjustment.fade === undefined ? 1 : Math.max(0, Math.min(1, adjustment.fade));
    const graded = makeCanvas(width, height);
    const gctx = graded.getContext('2d');
    gctx.drawImage(ctx.canvas, 0, 0, graded.width, graded.height);
    applyGrade(gctx, graded, adjustment.grade);
    ctx.drawImage(graded, 0, 0, width, height);
    ctx.restore();
  }

  // Vignette, grain and letterbox sit on top of everything except text.
  // When WebGL2 drew them already, they are not drawn twice.
  if (!worked || !worked.glDone) {
    finishFrame(ctx, ctx.canvas, item.grade || {}, item.effects, frame.time);
  }
}
