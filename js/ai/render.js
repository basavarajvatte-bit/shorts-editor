// render.js - the ONE place a frame is drawn.
// The preview and the export both call renderFrame(), so what is seen is what
// is exported. 2D canvas only in this stage.

// Draws a video frame with a fit mode, crop, transform and fades.
export function drawPicture(ctx, frame, width, height, video) {
  const item = frame.item;
  if (!item) return;

  const t = item.transform;
  const crop = t.crop;
  const vw = video && video.videoWidth ? video.videoWidth : 0;
  const vh = video && video.videoHeight ? video.videoHeight : 0;

  // The visible part of the source, after crop.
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
    // A blurred, enlarged copy behind the whole frame.
    drawWith(coverScale * 1.15, 'blur(18px) brightness(0.8)');
    drawWith(containScale, 'none');
  } else if (fit === 'fit') {
    drawWith(containScale, 'none');
  } else {
    drawWith(coverScale, 'none');
  }

  ctx.restore();
}

// The whole frame: background, picture, and (later stages) grading on top.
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

  // A still frame and a video both draw the same way; the still just uses a
  // video element that has been seeked to one time.
  drawPicture(ctx, frame, width, height, video);
}
