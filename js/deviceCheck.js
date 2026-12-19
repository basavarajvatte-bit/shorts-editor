// deviceCheck.js - runs a capability check and writes plain-language rows.
// Every row is: green tick = works here, red cross = does not work here.

// The codec string the brief asks for: H.264 baseline, level 3.1.
const H264_CONFIG = {
  codec: 'avc1.42001f',
  width: 1080,
  height: 1920,
  bitrate: 5000000,
  framerate: 30,
};

// Level 3.1 tops out at 1280x720, so 1080x1920 can never pass the check above
// on any device. This second check uses the same size at level 4.0, which is
// what a phone actually needs, so a red cross is not read as "no H.264 here".
const H264_CONFIG_LEVEL4 = {
  codec: 'avc1.42002a', // H.264 baseline, level 4.0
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

  // H.264 at the exact size we will export. This call is async.
  if (!hasEncoder) {
    addRow(listEl, 'H.264 at 1080x1920, 30 fps', 'bad', 'Skipped: this browser has no video encoder.');
    return;
  }

  const row = addRow(listEl, 'H.264 at 1080x1920, 30 fps', 'wait', 'Checking...');
  try {
    const result = await VideoEncoder.isConfigSupported(H264_CONFIG);
    if (result && result.supported) {
      setRow(row, 'ok', 'This phone can make H.264 videos at 1080x1920, 30 fps.');
    } else {
      setRow(row, 'bad', 'This exact setting is not supported. That is expected on most phones, because level 3.1 is too small for 1080x1920. See the line below.');
    }
  } catch (err) {
    setRow(row, 'bad', 'The check failed: ' + (err && err.message ? err.message : String(err)));
  }

  const row4 = addRow(listEl, 'H.264 at 1080x1920, 30 fps (level 4.0)', 'wait', 'Checking...');
  try {
    const result = await VideoEncoder.isConfigSupported(H264_CONFIG_LEVEL4);
    if (result && result.supported) {
      setRow(row4, 'ok', 'This phone can make H.264 videos at 1080x1920, 30 fps. Export can work here.');
    } else {
      setRow(row4, 'bad', 'This phone cannot make H.264 at 1080x1920, 30 fps. Export will not work on this device.');
    }
  } catch (err) {
    setRow(row4, 'bad', 'The check failed: ' + (err && err.message ? err.message : String(err)));
  }
}
