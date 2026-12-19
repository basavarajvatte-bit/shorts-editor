// player.js - owns the <video> element and draws frames to the preview canvas.
// One file URL at a time: the old one is revoked before a new video loads.

const FIT = 'fit';
const FILL = 'fill';

export function createPlayer(video, canvas, handlers = {}) {
  const ctx = canvas.getContext('2d');
  let mode = FIT;
  let objectUrl = null;
  let looping = false;
  let frameHandle = null;
  let rafHandle = null;

  function paintBlack() {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Draw the current frame. Fit = whole video with black bars.
  // Fill = video covers the canvas, cropped in the centre.
  function draw() {
    paintBlack();
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;

    const scale = mode === FIT
      ? Math.min(canvas.width / vw, canvas.height / vh)
      : Math.max(canvas.width / vw, canvas.height / vh);

    const dw = vw * scale;
    const dh = vh * scale;
    ctx.drawImage(video, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
  }

  // Keep drawing while the video plays. requestVideoFrameCallback is
  // cheaper and in sync with the video; requestAnimationFrame is the fallback.
  function startLoop() {
    if (looping) return;
    looping = true;

    const step = () => {
      if (!looping) return;
      draw();
      if (typeof video.requestVideoFrameCallback === 'function') {
        frameHandle = video.requestVideoFrameCallback(step);
      } else {
        rafHandle = requestAnimationFrame(step);
      }
    };

    step();
  }

  function stopLoop() {
    looping = false;
    if (frameHandle !== null && typeof video.cancelVideoFrameCallback === 'function') {
      video.cancelVideoFrameCallback(frameHandle);
    }
    frameHandle = null;
    if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    rafHandle = null;
    draw();
  }

  function load(file) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(file);
    video.src = objectUrl;
    video.load();
    paintBlack();
  }

  function togglePlay() {
    if (!video.src) return;
    if (video.paused) {
      const playing = video.play();
      if (playing && typeof playing.catch === 'function') {
        playing.catch((err) => {
          // Playback can be blocked by the browser; tell the caller.
          if (handlers.onError) handlers.onError(err);
        });
      }
    } else {
      video.pause();
    }
  }

  function seekToRatio(ratio) {
    const d = video.duration;
    if (!Number.isFinite(d) || d <= 0) return;
    const t = Math.min(Math.max(ratio, 0), 1) * d;
    video.currentTime = t;
  }

  function setMode(next) {
    mode = next === FILL ? FILL : FIT;
    draw();
  }

  function getMode() {
    return mode;
  }

  // Draw the frame once the browser actually presents it. On load and on
  // seek the first draw can land before the frame is decoded (black), so we
  // also ask for the next presented frame.
  function drawSoon() {
    requestAnimationFrame(draw);
    if (typeof video.requestVideoFrameCallback === 'function') {
      video.requestVideoFrameCallback(() => {
        if (!looping) draw();
      });
    }
  }

  video.addEventListener('loadeddata', drawSoon);
  video.addEventListener('canplay', drawSoon);
  video.addEventListener('seeked', drawSoon);
  video.addEventListener('play', startLoop);
  video.addEventListener('pause', stopLoop);

  // The browser could not open the file: wrong format, or a codec it cannot read.
  video.addEventListener('error', () => {
    stopLoop();
    paintBlack();
    if (handlers.onLoadError) handlers.onLoadError(video.error);
  });

  video.addEventListener('ended', () => {
    stopLoop();
    if (handlers.onState) handlers.onState();
  });

  paintBlack();

  return { load, draw, togglePlay, seekToRatio, setMode, getMode, stopLoop };
}
