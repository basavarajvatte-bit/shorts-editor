// render.js - the ONE place a frame is drawn.
// The preview and the export both call renderFrame(), so what is seen is what
// is exported. 2D canvas in this build; the WebGL2 path is not built yet.

import { applyEffects } from './effects.js';
import { applyGrade, finishFrame, maskPath } from './grade2d.js';
import { normaliseGrade } from './grades.js';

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

// The picture, graded and with its effects, as an image to place.
function workedPicture(frame, width, height, video) {
  const item = frame.item;
  const hasGrade = item.grade && Object.keys(item.grade).length > 0;
  const hasEffects = Array.isArray(item.effects) && item.effects.length > 0;
  if (!hasGrade && !hasEffects) return null;

  const scratch = document.createElement('canvas');
  scratch.width = Math.max(1, Math.round(width));
  scratch.height = Math.max(1, Math.round(height));
  const sctx = scratch.getContext('2d');

  // The picture only: the background stays out of the grade.
  sctx.save();
  sctx.translate(0, 0);
  drawPicture(sctx, frame, width, height, video);
  sctx.restore();

  if (hasGrade) applyGrade(sctx, scratch, item.grade);
  if (hasEffects) applyEffects(sctx, scratch, item.effects, frame.time);

  return scratch;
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
  const picture = worked || video;

  // A mask keeps only part of the picture on screen.
  const mask = item.mask;
  if (mask) {
    ctx.save();
    maskPath(ctx, mask, width, height);
    ctx.clip();
  }

  if (worked) {
    // Already placed by workedPicture, so no transform again.
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, item.transform.opacity));
    ctx.drawImage(worked, 0, 0);
    ctx.restore();
  } else {
    drawPicture(ctx, frame, width, height, picture);
  }

  if (mask) ctx.restore();

  // Adjustments: colour ranges over the whole picture, on top of the clip.
  for (const adjustment of frame.adjustments || []) {
    if (!adjustment || !adjustment.grade) continue;
    ctx.save();
    ctx.globalAlpha = adjustment.fade === undefined ? 1 : Math.max(0, Math.min(1, adjustment.fade));
    const graded = document.createElement('canvas');
    graded.width = Math.max(1, Math.round(width));
    graded.height = Math.max(1, Math.round(height));
    const gctx = graded.getContext('2d');
    gctx.drawImage(ctx.canvas, 0, 0, graded.width, graded.height);
    applyGrade(gctx, graded, adjustment.grade);
    ctx.drawImage(graded, 0, 0, width, height);
    ctx.restore();
  }

  // Vignette, grain and letterbox sit on top of everything except text.
  finishFrame(ctx, ctx.canvas, item.grade || {}, item.effects, frame.time);
}
