// contactSheet.js - a grid of frames from one video, so Claude can see it.
// Uses the hidden <video> elements the player already keeps.

const COLUMNS = 4;
const FRAME_WIDTH = 270;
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

// Draws frames from one source into a grid and returns a JPEG blob.
export async function makeContactSheet({ video, label, title, duration, count = 12, onProgress }) {
  if (!video) return null;

  const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 9 / 16;
  const frameWidth = FRAME_WIDTH;
  const frameHeight = Math.round(frameWidth / aspect);
  const rows = Math.ceil(count / COLUMNS);

  const headerHeight = 64;
  let width = COLUMNS * frameWidth;
  let height = headerHeight + rows * frameHeight;

  // Keep the JPEG under the size limit.
  const scale = Math.min(1, MAX_WIDTH / width);
  width = Math.round(width * scale);
  height = Math.round(height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0b0b0f';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.scale(scale, scale);

  ctx.fillStyle = '#f2f2f5';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label + ' · ' + title, 12, 10);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#9a9aa8';
  ctx.fillText(Math.floor(duration / 60) + ':' + String(Math.round(duration % 60)).padStart(2, '0') + ' long · ' + count + ' frames', 12, 38);
  ctx.restore();

  const step = count > 1 ? duration / (count + 1) : duration / 2;

  for (let index = 0; index < count; index++) {
    const time = Math.min(duration - 0.05, step * (index + 1));
    await waitForSeek(video, Math.max(0, time));

    const column = index % COLUMNS;
    const row = Math.floor(index / COLUMNS);
    const x = column * frameWidth;
    const y = headerHeight + row * frameHeight;

    try {
      ctx.drawImage(video, x, y, frameWidth, frameHeight);
    } catch (err) {
      ctx.fillStyle = '#16161d';
      ctx.fillRect(x, y, frameWidth, frameHeight);
    }

    ctx.save();
    ctx.translate(x, y);
    const seconds = Math.floor(time);
    stamp(ctx, Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + '.' + Math.floor((time % 1) * 10), 6, 6, 16);
    stamp(ctx, label, 6, frameHeight - 30, 14, '#ffd60a');
    ctx.restore();

    if (onProgress) onProgress((index + 1) / count);
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.82);
  });
}
