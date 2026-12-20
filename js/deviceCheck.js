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
    'ok',
    gl
      ? 'Basic (2D canvas). This browser has WebGL2, but the WebGL2 effects path is not built yet.'
      : 'Basic (2D canvas). WebGL2 is not available here either, so 2D is the only path.');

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
