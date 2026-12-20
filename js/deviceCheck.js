// deviceCheck.js - runs a capability check and writes plain-language rows.
// Every row is: green tick = works here, red cross = does not work here.

// H.264 baseline, level 4.0 - the smallest level that covers 1080x1920.
const H264_CONFIG = {
  codec: 'avc1.42002a',
  width: 1080,
  height: 1920,
  bitrate: 5000000,
  framerate: 30,
};

// Renders a standard look with two effects for three seconds and reports the
// frame rate and which engine did the work.
export async function runSpeedTest(onResult) {
  const { getGlRenderer } = await import('./ai/render.js');
  const gl = getGlRenderer();

  const width = 540;
  const height = 960;
  const source = document.createElement('canvas');
  source.width = width;
  source.height = height;
  const sctx = source.getContext('2d');
  const gradient = sctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#203080');
  gradient.addColorStop(0.5, '#c08040');
  gradient.addColorStop(1, '#104020');
  sctx.fillStyle = gradient;
  sctx.fillRect(0, 0, width, height);

  const grade = { contrast: 0.2, saturation: 0.15, look: { name: 'cinematic_teal_orange', strength: 0.6 } };
  const effects = [{ type: 'pixelate', size: 6 }, { type: 'scanlines', intensity: 0.3, count: 120 }];

  let frames = 0;
  const started = performance.now();
  const target = 3000;

  if (gl.available) {
    while (performance.now() - started < target) {
      gl.render(source, { grade, effects, time: frames / 30, width, height });
      frames++;
      if (frames % 5 === 0) await new Promise((r) => setTimeout(r, 0));
    }
  } else {
    const { applyGrade } = await import('./ai/grade2d.js');
    const { applyEffects } = await import('./ai/effects.js');
    const work = document.createElement('canvas');
    work.width = width;
    work.height = height;
    const wctx = work.getContext('2d');
    while (performance.now() - started < target) {
      wctx.drawImage(source, 0, 0);
      applyGrade(wctx, work, grade);
      applyEffects(wctx, work, effects, frames / 30);
      frames++;
      if (frames % 3 === 0) await new Promise((r) => setTimeout(r, 0));
    }
  }

  const seconds = (performance.now() - started) / 1000;
  const fps = Math.round(frames / seconds);
  const result = { fps, frames, seconds: Math.round(seconds * 10) / 10, path: gl.available ? 'WebGL2' : 'basic (2D)' };
  if (onResult) onResult(result);
  return result;
}

function addRow(list, label, state, detail) {
  const li = document.createElement('li');
  li.className = 'check';
  li.dataset.state = state;

  const mark = document.createElement('span');
  mark.className = 'mark';
  mark.textContent = state === 'ok' ? '\u2713' : state === 'bad' ? '\u2717' : '\u2026';

  const text = document.createElement('span');
  const name = document.createElement('span');
  name.className = 'label';
  name.textContent = label;
  const info = document.createElement('span');
  info.className = 'detail';
  info.textContent = detail;

  text.append(name, info);
  li.append(mark, text);
  list.append(li);
  return li;
}

function setRow(li, state, detail) {
  li.dataset.state = state;
  li.querySelector('.mark').textContent = state === 'ok' ? '\u2713' : state === 'bad' ? '\u2717' : '\u2026';
  li.querySelector('.detail').textContent = detail;
}

export async function runDeviceCheck(listEl) {
  listEl.replaceChildren();

  const hasEncoder = typeof window.VideoEncoder === 'function';
  addRow(listEl, 'Video encoder',
    hasEncoder ? 'ok' : 'bad',
    hasEncoder ? 'This browser can encode video.' : 'No video encoder here, so saving videos will not work on this device.');

  const hasDecoder = typeof window.VideoDecoder === 'function';
  addRow(listEl, 'Video decoder',
    hasDecoder ? 'ok' : 'bad',
    hasDecoder ? 'This browser can decode video.' : 'No video decoder here, so decoding saved clips will not work.');

  const hasRecorder = typeof window.MediaRecorder === 'function';
  addRow(listEl, 'Media recorder',
    hasRecorder ? 'ok' : 'bad',
    hasRecorder ? 'Recording from the canvas is possible.' : 'MediaRecorder is missing, so recording a clip is not possible.');

  const canCapture = typeof HTMLCanvasElement !== 'undefined'
    && typeof HTMLCanvasElement.prototype.captureStream === 'function';
  addRow(listEl, 'Canvas capture',
    canCapture ? 'ok' : 'bad',
    canCapture ? 'The preview canvas can be recorded.' : 'canvas.captureStream is missing, so the canvas cannot be recorded.');

  // Which effects engine is doing the work.
  let gl = null;
  try {
    gl = document.createElement('canvas').getContext('webgl2');
  } catch (err) {
    gl = null;
  }
  addRow(listEl, 'Effects engine',
    gl ? 'ok' : 'warn',
    gl ? 'WebGL2 is available and is used for the grade and the effects.'
      : 'WebGL2 is missing, so the basic (2D) path is used. It is slower.');

  // The speed test button: the numbers that matter on a real phone.
  const speedRow = document.createElement('div');
  speedRow.className = 'device-row';
  const speedButton = document.createElement('button');
  speedButton.type = 'button';
  speedButton.className = 'btn small';
  speedButton.textContent = 'Speed test';
  const speedOut = document.createElement('span');
  speedOut.className = 'device-detail';
  speedOut.textContent = 'Runs 3 seconds of a look and two effects.';
  speedButton.addEventListener('click', async () => {
    speedButton.disabled = true;
    speedOut.textContent = 'Running...';
    const result = await runSpeedTest();
    speedOut.textContent = result.fps + ' fps using ' + result.path + ' (' + result.frames + ' frames in ' + result.seconds + ' s).';
    speedButton.disabled = false;
  });
  speedRow.append(speedButton, speedOut);
  listEl.append(speedRow);

  // H.264 at the exact size we will export. This call is async.
  if (!hasEncoder) {
    addRow(listEl, 'H.264 at 1080x1920, 30 fps', 'bad', 'Skipped: this browser has no video encoder.');
    return;
  }

  const row = addRow(listEl, 'H.264 at 1080x1920, 30 fps', 'wait', 'Checking...');
  try {
    const result = await VideoEncoder.isConfigSupported(H264_CONFIG);
    if (result && result.supported) {
      setRow(row, 'ok', 'This phone can make H.264 videos at 1080x1920, 30 fps. Export can work here.');
    } else {
      setRow(row, 'bad', 'This phone cannot make H.264 at 1080x1920, 30 fps. Export will not work on this device.');
    }
  } catch (err) {
    setRow(row, 'bad', 'The check failed: ' + (err && err.message ? err.message : String(err)));
  }
}
