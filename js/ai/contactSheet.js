// contactSheet.js - a grid of frames, so Claude can see the footage.
// Works on the output timeline, so "Original", "Graded" and "Before | After"
// all mean the same thing everywhere.

const COLUMNS = 4;
const TILE_WIDTH = 270;
const MAX_WIDTH = 2400;

function waitForSeek(video, time, timeout = 3000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', finish);
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', finish);
      resolve(false);
    }, timeout);

    video.addEventListener('seeked', finish);
    try {
      video.currentTime = time;
    } catch (err) {
      finish();
    }
  });
}

function stamp(ctx, text, x, y, size, colour) {
  ctx.font = 'bold ' + size + 'px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  const width = ctx.measureText(text).width + size;
  ctx.fillRect(x, y, width, size * 1.5);
  ctx.fillStyle = colour || '#ffffff';
  ctx.fillText(text, x + size / 2, y + size * 0.25);
}

function timeText(seconds) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0')
    + '.' + Math.floor((seconds % 1) * 10);
}

// Draws the timeline frame at "time" into a canvas.
async function captureFrame(player, time, width, height, original) {
  player.pause();
  player.seek(time);
  // Let the seek settle, so the frame is the right one.
  await new Promise((resolve) => setTimeout(resolve, 60));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  player.paintPicture(canvas.getContext('2d'), width, height, time, original);
  return canvas;
}

// mode: 'original' | 'graded' | 'beforeAfter'
export async function makeContactSheet({ player, project, mode = 'graded', start = 0, end = null, count = 12, title = '', shouldStop, onProgress }) {
  const total = end === null ? project.totalDuration() : end;
  const from = Math.max(0, start);
  const to = Math.max(from + 0.1, total);
  const aspect = project.getCanvas().aspect || '9:16';
  const [aw, ah] = aspect.split(':').map(Number);
  const ratio = aw / ah;

  const tileWidth = TILE_WIDTH;
  const tileHeight = Math.round(tileWidth / ratio);
  const wide = mode === 'beforeAfter';
  const tileWidthUsed = wide ? tileWidth * 2 : tileWidth;
  const rows = Math.ceil(count / COLUMNS);

  const headerHeight = 64;
  let width = COLUMNS * tileWidthUsed;
  let height = headerHeight + rows * tileHeight;

  const scale = Math.min(1, MAX_WIDTH / width);
  width = Math.round(width * scale);
  height = Math.round(height * scale);

  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#0b0b0f';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = '#f2f2f5';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const label = mode === 'beforeAfter' ? 'BEFORE | AFTER' : mode === 'original' ? 'ORIGINAL' : 'GRADED';
  ctx.fillText(label + ' · ' + (title || 'the edit'), 12, 10);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#9a9aa8';
  ctx.fillText(count + ' frames · ' + Math.round(to - from) + ' s', 12, 38);
  ctx.restore();

  const step = count > 1 ? (to - from) / (count + 1) : (to - from) / 2;
  const frameWidth = Math.round(tileWidth * scale * 2);
  const frameHeight = Math.round(tileHeight * scale * 2);

  for (let index = 0; index < count; index++) {
    if (shouldStop && shouldStop()) break;
    const time = Math.min(to - 0.05, from + step * (index + 1));
    const column = index % COLUMNS;
    const row = Math.floor(index / COLUMNS);
    const x = column * tileWidthUsed * scale;
    const y = headerHeight * scale + row * tileHeight * scale;

    try {
      if (wide) {
        const before = await captureFrame(player, time, frameWidth, frameHeight, true);
        const after = await captureFrame(player, time, frameWidth, frameHeight, false);
        ctx.drawImage(before, x, y, (frameWidth / 2), frameHeight);
        ctx.drawImage(after, x + frameWidth / 2, y, (frameWidth / 2), frameHeight);
        ctx.save();
        ctx.translate(x, y);
        stamp(ctx, 'BEFORE', 4, 4, 14, '#ffd60a');
        ctx.restore();
        ctx.save();
        ctx.translate(x + frameWidth / 2, y);
        stamp(ctx, 'AFTER', 4, 4, 14, '#35c759');
        ctx.restore();
      } else {
        const frame = await captureFrame(player, time, frameWidth, frameHeight, mode === 'original');
        ctx.drawImage(frame, x, y, frameWidth, frameHeight);
      }
    } catch (err) {
      ctx.fillStyle = '#16161d';
      ctx.fillRect(x, y, frameWidth, frameHeight);
    }

    ctx.save();
    ctx.translate(x, y);
    stamp(ctx, timeText(time), 4, frameHeight - 26, 13);
    ctx.restore();

    if (onProgress) onProgress((index + 1) / count);
  }

  return new Promise((resolve) => {
    sheet.toBlob((blob) => resolve(blob), 'image/jpeg', 0.82);
  });
}
