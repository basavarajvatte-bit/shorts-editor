// render.js - the ONE place a frame is drawn.
// The preview and the export both call renderFrame(), so what is seen is what
// is exported. WebGL2 does the per-pixel work when it is available; the 2D
// path is the fallback and does the same maths with the same lookup tables.

import { applyEffects } from './effects.js';
import { applyGrade, finishFrame, maskPath } from './grade2d.js';
import { createGlRenderer } from './glRender.js';
import { ease } from './easing.js';
import { seededRandom, effectSeed } from './effects.js';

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

// The pipeline, in the order written down in docs/RENDER-PARITY.md:
//   1 tone and look, 2 the effects in the order the script lists them,
//   3 the finishing steps (vignette, grain, letterbox) LAST.
// "useGl: false" forces the basic path, which is how the parity tests compare.
export function runPipeline(sourceCanvas, options) {
  const { grade, effects, time, width, height } = options;
  const list = (Array.isArray(effects) ? effects : []).filter((e) => e && e.type && e.enabled !== false);
  const gl = getGlRenderer();
  // The colour bands give a slightly different result in the shader (one case
  // is 5/255 off), so a grade that uses them runs on the 2D path in both the
  // preview and the export. Same picture, just slower.
  const usesHsl = !!(grade && grade.hsl && Object.values(grade.hsl).some((band) => band
    && (band.hue || band.sat || band.lum)));
  // The shader has no colour tables yet either.
  const usesLut = !!(grade && grade.lut && grade.lutData);
  const useGl = options.useGl === false || usesHsl || usesLut ? false : gl.available;

  const hasGrade = !!grade && Object.keys(grade).length > 0;
  const finishingGrade = {
    vignette: grade && grade.vignette,
    grain: grade && grade.grain,
    letterbox: grade && grade.letterbox,
  };
  const hasFinishing = !!(finishingGrade.vignette || finishingGrade.grain || finishingGrade.letterbox);

  let current = sourceCanvas;

  const fromGl = (canvas) => {
    const copy = makeCanvas(width, height);
    copy.getContext('2d').drawImage(canvas, 0, 0);
    return copy;
  };

  // 1. tone and look
  if (hasGrade) {
    const out = useGl
      ? gl.render(current, { grade, effects: [], time, width, height, tone: true, finishing: false })
      : null;
    if (out) current = fromGl(out);
    else applyGrade(current.getContext('2d'), current, grade);
  }

  // 2. the effects, in the order the script gives them
  for (const effect of list) {
    if (useGl && gl.takesEffect(effect.type)) {
      const out = gl.render(current, { grade: {}, effects: [effect], time, width, height, tone: false, finishing: false });
      if (out) {
        current = fromGl(out);
        continue;
      }
    }
    applyEffects(current.getContext('2d'), current, [effect], time);
  }

  // 3. the finishing steps, last, so the bars stay clean and the glow does not
  //    bleed into them
  if (hasFinishing) {
    const out = useGl
      ? gl.render(current, { grade: finishingGrade, effects: [], time, width, height, tone: false, finishing: true })
      : null;
    if (out) current = fromGl(out);
    else finishFrame(current.getContext('2d'), current, finishingGrade, list, time);
  }

  return current;
}

// The picture, graded and with its effects.
function workedPicture(frame, width, height, video) {
  const item = frame.item;
  const hasGrade = item.grade && Object.keys(item.grade).length > 0;
  const effects = Array.isArray(item.effects) ? item.effects.filter((e) => e && e.type && e.enabled !== false) : [];
  const hasMask = !!item.mask;
  if (!hasGrade && !effects.length && !hasMask) return null;

  const scratch = makeCanvas(width, height);
  drawPicture(scratch.getContext('2d'), frame, width, height, video);

  let current = runPipeline(scratch, {
    grade: item.grade || {},
    effects,
    time: frame.time,
    width,
    height,
  });

  if (hasMask) {
    const masked = makeCanvas(width, height);
    const mctx = masked.getContext('2d');
    mctx.drawImage(current, 0, 0);
    mctx.globalCompositeOperation = 'destination-in';
    mctx.drawImage(maskAlpha(item.mask, width, height), 0, 0);
    current = masked;
  }

  return { canvas: current, finished: true };
}

// One clip drawn into its own canvas, graded and with its effects.
function itemCanvas(frame, item, width, height, video) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const single = { ...frame, item, transition: null, adjustments: [] };
  drawPicture(ctx, single, width, height, video);
  return runPipeline(canvas, {
    grade: item.grade || {},
    effects: item.effects || [],
    time: frame.time,
    width,
    height,
  });
}

// The 21 transitions (5.10). "p" is the eased progress, 0 at the start.
function drawTransition(ctx, frame, width, height, videoFor) {
  const { type, ease: curve, color, from, to } = frame.transition;
  const p = ease(curve || 'linear', frame.transition.progress);

  const fromVideo = videoFor ? videoFor(from.sourceId) : null;
  const toVideo = videoFor ? videoFor(to.sourceId) : null;
  const a = itemCanvas(frame, from, width, height, fromVideo);
  const b = itemCanvas(frame, to, width, height, toVideo);

  const fill = color || '#000000';

  if (type === 'dipBlack' || type === 'dipWhite' || type === 'dipColor') {
    const dip = type === 'dipBlack' ? '#000000' : type === 'dipWhite' ? '#ffffff' : fill;
    if (p < 0.5) {
      ctx.drawImage(a, 0, 0);
      ctx.save();
      ctx.globalAlpha = Math.min(1, p * 2);
      ctx.fillStyle = dip;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else {
      ctx.drawImage(b, 0, 0);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 2 - p * 2);
      ctx.fillStyle = dip;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    return;
  }

  if (type === 'slideLeft' || type === 'slideRight' || type === 'slideUp' || type === 'slideDown'
    || type === 'pushLeft' || type === 'pushRight') {
    const horizontal = /Left|Right/.test(type);
    const forward = /Left|Up/.test(type) ? 1 : -1;
    const distance = horizontal ? width : height;

    ctx.save();
    if (horizontal) {
      ctx.drawImage(a, -forward * p * distance, 0);
      ctx.drawImage(b, forward * (1 - p) * distance, 0);
    } else {
      ctx.drawImage(a, 0, -forward * p * distance);
      ctx.drawImage(b, 0, forward * (1 - p) * distance);
    }
    ctx.restore();
    return;
  }

  if (/^wipe/.test(type)) {
    ctx.drawImage(a, 0, 0);
    ctx.save();
    ctx.beginPath();
    if (type === 'wipeLeft') ctx.rect(width * (1 - p), 0, width * p, height);
    else if (type === 'wipeRight') ctx.rect(0, 0, width * p, height);
    else if (type === 'wipeUp') ctx.rect(0, height * (1 - p), width, height * p);
    else ctx.rect(0, 0, width, height * p);
    ctx.clip();
    ctx.drawImage(b, 0, 0);
    ctx.restore();
    return;
  }

  if (type === 'zoomIn' || type === 'zoomOut') {
    const grow = type === 'zoomIn' ? 1 + p * 0.5 : 1 + (1 - p) * 0.5;
    const shrink = type === 'zoomIn' ? 0.8 + p * 0.2 : 0.8 + (1 - p) * 0.2;
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.drawImage(a, (width - width * grow) / 2, (height - height * grow) / 2, width * grow, height * grow);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = p;
    ctx.drawImage(b, (width - width * shrink) / 2, (height - height * shrink) / 2, width * shrink, height * shrink);
    ctx.restore();
    return;
  }

  if (type === 'blurDissolve') {
    const blur = Math.sin(Math.PI * p) * 12;
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.filter = 'blur(' + blur + 'px)';
    ctx.drawImage(a, 0, 0);
    ctx.globalAlpha = p;
    ctx.drawImage(b, 0, 0);
    ctx.restore();
    ctx.filter = 'none';
    return;
  }

  if (type === 'circleOpen') {
    ctx.drawImage(a, 0, 0);
    ctx.save();
    ctx.beginPath();
    const radius = p * Math.hypot(width, height) * 0.6;
    ctx.arc(width / 2, height / 2, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(b, 0, 0);
    ctx.restore();
    return;
  }

  if (type === 'flash') {
    ctx.drawImage(a, 0, 0);
    ctx.save();
    ctx.globalAlpha = p;
    ctx.drawImage(b, 0, 0);
    ctx.globalAlpha = Math.sin(Math.PI * p) * 0.8;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  if (type === 'glitch') {
    ctx.drawImage(a, 0, 0);
    ctx.save();
    ctx.globalAlpha = p;
    ctx.drawImage(b, 0, 0);
    ctx.restore();

    const random = seededRandom(effectSeed(frame.time, 17));
    const slices = 8 + Math.round(Math.abs(p - 0.5) * -20 + 10);
    ctx.save();
    for (let i = 0; i < slices; i++) {
      const y = random() * height;
      const sliceHeight = Math.max(2, random() * height * 0.08);
      const dx = (random() - 0.5) * width * 0.1;
      ctx.drawImage(p < 0.5 ? a : b, 0, y, width, sliceHeight, dx, y, width, sliceHeight);
    }
    ctx.restore();
    return;
  }

  if (type === 'whipPan') {
    // A fast pan with a few motion-blurred samples.
    const distance = width * 0.6;
    ctx.save();
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 4; i++) {
      const offset = distance * (i / 4) * (1 - p);
      ctx.drawImage(a, -offset - p * distance, 0);
      ctx.drawImage(b, width - offset - p * distance, 0);
    }
    ctx.restore();
    return;
  }

  // crossfade, and anything unknown
  ctx.drawImage(a, 0, 0);
  ctx.save();
  ctx.globalAlpha = p;
  ctx.drawImage(b, 0, 0);
  ctx.restore();
}

// The whole frame: background, picture, grade, effects, masks, adjustments.
export function renderFrame(ctx, frame, width, height, video, videoFor) {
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

  // Two clips at once: draw the transition and stop here. The finishing steps
  // are inside each clip's own canvas.
  if (frame.transition) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, frame.transition.to.transform.opacity));
    drawTransition(ctx, frame, width, height, videoFor || (() => video));
    ctx.restore();
    return;
  }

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

  // The finishing steps were already done inside workedPicture, last of all.
}
