// recorder.js - the choices the recorder needs, as pure functions.

const MIME_PREFERENCE = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

// The first type this browser can record, in the order we prefer.
// isTypeSupported is passed in, so this can be tested without a browser.
export function pickMime(isTypeSupported) {
  if (typeof isTypeSupported !== 'function') return '';
  for (const type of MIME_PREFERENCE) {
    try {
      if (isTypeSupported(type)) return type;
    } catch (err) {
      // try the next one
    }
  }
  return '';
}

// The file extension that goes with a mime type.
export function extensionFor(mime) {
  return String(mime || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm';
}

const SIZES = {
  '9:16': { normal: { width: 720, height: 1280 }, high: { width: 1080, height: 1920 } },
  '1:1': { normal: { width: 720, height: 720 }, high: { width: 1080, height: 1080 } },
  '16:9': { normal: { width: 1280, height: 720 }, high: { width: 1920, height: 1080 } },
};

// The export size for a shape and a quality.
export function exportSize(aspect = '9:16', quality = 'normal') {
  const shape = SIZES[aspect] || SIZES['9:16'];
  const size = shape[quality === 'high' ? 'high' : 'normal'];
  return { width: size.width, height: size.height };
}

// Roughly how big the file will be, for the size line before exporting.
export function estimateBytes(bitrate, seconds) {
  return Math.round(((Number(bitrate) || 0) + 128000) * Math.max(0, Number(seconds) || 0) / 8);
}

// --- the export engine (browser only) ------------------------------------
// Fixed 30 frames a second. The canvas is captured with captureStream(0) and
// each frame is pushed by hand, so the file has exactly the frames we drew.
// The sound goes in through a MediaStreamAudioDestinationNode, so it is the
// same sound the user hears.

export const EXPORT_FPS = 30;

// How many frames a duration needs.
export function frameCount(seconds, fps = EXPORT_FPS) {
  const length = Math.max(0, Number(seconds) || 0);
  return Math.max(1, Math.round(length * (Number(fps) || EXPORT_FPS)));
}

// The frame number for a moment, and the moment for a frame.
export function frameTime(index, fps = EXPORT_FPS) {
  return Math.max(0, Number(index) || 0) / (Number(fps) || EXPORT_FPS);
}

// Rough size of the finished file.
export function estimateExportBytes(seconds, quality = 'normal') {
  const bitrate = quality === 'high' ? 8000000 : 4000000;
  return estimateBytes(bitrate, seconds);
}

// A short, honest sentence about what this browser can export.
export function describeFormats(isTypeSupported) {
  const mime = pickMime(isTypeSupported);
  if (!mime) return { mime: '', label: 'nothing', honest: 'This browser cannot record video.' };
  const extension = extensionFor(mime);
  return {
    mime,
    label: extension === 'mp4' ? 'MP4' : 'WebM',
    honest: extension === 'mp4'
      ? 'MP4 (H.264) is supported by this browser.'
      : 'WebM is supported by this browser. MP4 is not available here.',
  };
}

// One export at a time, never two.
export function createExportLock() {
  let busy = false;
  return {
    take() {
      if (busy) return false;
      busy = true;
      return true;
    },
    release() { busy = false; },
    get busy() { return busy; },
  };
}

// Runs one export. Everything it needs is passed in, so the loop can be read
// without knowing about the page.
export async function runExport(options) {
  const {
    canvas, duration, quality = 'normal', drawFrame, audioBuffer,
    onProgress, shouldStop, onLog,
  } = options;

  const size = exportSize(options.aspect || '16:9', quality);
  const frames = frameCount(duration);
  const started = performance.now();
  let stopped = false;
  let recorder = null;
  let stream = null;
  let audioContext = null;
  let audioSource = null;

  const log = (text) => { if (onLog) onLog(text); };

  const supported = (type) => {
    try {
      return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type);
    } catch (err) {
      return false;
    }
  };
  const mime = pickMime(supported);
  if (!mime) {
    throw new Error('This browser cannot record video.');
  }

  // Draw the first frame before recording starts, so the file never opens black.
  drawFrame(0, canvas);
  stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0];

  if (audioBuffer && typeof AudioContext !== 'undefined') {
    audioContext = new AudioContext();
    const destination = audioContext.createMediaStreamDestination();
    audioSource = audioContext.createBufferSource();
    audioSource.buffer = audioBuffer;
    audioSource.connect(destination);
    for (const audioTrack of destination.stream.getAudioTracks()) stream.addTrack(audioTrack);
  }

  const chunks = [];
  recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: quality === 'high' ? 8000000 : 4000000,
  });
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size) chunks.push(event.data);
  };

  const finished = new Promise((resolve) => {
    recorder.onstop = () => resolve();
  });

  recorder.start(250);
  if (audioSource && audioContext) {
    audioSource.start();
  }

  // The loop: one frame every 1/30 of a second of real time.
  for (let index = 0; index < frames; index++) {
    if (shouldStop && shouldStop()) {
      stopped = true;
      break;
    }
    drawFrame(index, canvas);
    if (track && track.requestFrame) track.requestFrame();

    const due = started + ((index + 1) / EXPORT_FPS) * 1000;
    const wait = due - performance.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));

    if (onProgress) {
      const elapsed = (performance.now() - started) / 1000;
      const done = (index + 1) / frames;
      const left = done > 0.02 ? Math.max(0, elapsed / done - elapsed) : null;
      onProgress({ percent: Math.round(done * 100), secondsLeft: left, frame: index + 1, frames });
    }
  }

  // Let the last frame and the tail of the sound get into the file.
  await new Promise((resolve) => setTimeout(resolve, 250));

  try {
    if (recorder.state !== 'inactive') recorder.stop();
  } catch (err) {
    // already stopped
  }
  await finished;

  if (audioSource) {
    try { audioSource.stop(); } catch (err) { /* it ended */ }
  }
  if (audioContext) {
    try { await audioContext.close(); } catch (err) { /* closing anyway */ }
  }
  for (const mediaTrack of stream.getTracks()) mediaTrack.stop();

  if (stopped) {
    log('Export cancelled.');
    return { cancelled: true, blob: null };
  }

  const blob = new Blob(chunks, { type: mime });
  if (!blob.size) {
    throw new Error('The recording came out empty.');
  }

  return {
    cancelled: false,
    blob,
    mime,
    extension: extensionFor(mime),
    size,
    seconds: Math.round((performance.now() - started) / 10) / 100,
    frames,
    bytes: blob.size,
  };
}
