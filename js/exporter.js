// exporter.js - records the timeline to a video file in real time.
// The pure helpers at the top are exported so they can be tested in Node.

// Formats we try, best first.
const MIME_TYPES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

// Returns the first supported type, or null when the browser can record none.
export function pickMimeType(isTypeSupported) {
  for (const type of MIME_TYPES) {
    try {
      if (isTypeSupported(type)) return type;
    } catch (err) {
      // A browser that throws here simply does not support the type.
    }
  }
  return null;
}

export function extensionFor(mimeType) {
  if (mimeType && mimeType.indexOf('mp4') !== -1) return 'mp4';
  return 'webm';
}

// shorts-YYYYMMDD-HHMMSS.ext
export function makeFileName(date, ext) {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = date.getFullYear()
    + pad(date.getMonth() + 1)
    + pad(date.getDate())
    + '-'
    + pad(date.getHours())
    + pad(date.getMinutes())
    + pad(date.getSeconds());
  return 'shorts-' + stamp + '.' + ext;
}

// 0..100, and 0 when the timeline has no length.
export function progressPercent(time, total) {
  if (!(total > 0)) return 0;
  const value = (Number(time) / total) * 100;
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return value + ' B';
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
  return (value / (1024 * 1024)).toFixed(1) + ' MB';
}

// 65 -> "1:05"
export function formatDurationText(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ':' + String(s).padStart(2, '0');
}

// Roughly how big the file will be: video bitrate plus 128 kbit/s of sound.
export function estimateBytes(bitrate, seconds) {
  const rate = Math.max(0, Number(bitrate) || 0);
  const time = Math.max(0, Number(seconds) || 0);
  return Math.round(((rate + 128000) * time) / 8);
}

// Whole seconds still to go.
export function secondsLeft(time, total) {
  const left = (Number(total) || 0) - (Number(time) || 0);
  if (!(left > 0)) return 0;
  return Math.ceil(left);
}

// "Exporting 12 s of 30 s, about 18 s left"
export function exportProgressText(time, total) {
  const now = Math.max(0, Math.floor(Number(time) || 0));
  const all = Math.max(0, Math.round(Number(total) || 0));
  const left = secondsLeft(time, total);
  if (left <= 0) return 'Exporting ' + now + ' s of ' + all + ' s, finishing up';
  return 'Exporting ' + now + ' s of ' + all + ' s, about ' + left + ' s left';
}

export function formatLabel(mimeType) {
  return extensionFor(mimeType) === 'mp4' ? 'MP4' : 'WebM';
}

function messageOf(err) {
  return err && err.message ? err.message : String(err || 'unknown error');
}

// The recorder itself. One instance handles one export at a time.
export function createExporter({ player, project, getAudioStream, onProgress, onDone, onError, onCancelled }) {
  let running = false;
  let cancelled = false;
  let recorder = null;
  let chunks = [];
  let canvas = null;
  let exportStream = null;
  let wakeLock = null;
  let pollTimer = null;
  let stopTimer = null;
  let sawPlaying = false;
  let total = 0;
  let chosenType = null;
  let chosenWidth = 0;
  let chosenHeight = 0;

  function report(message) {
    if (onError) onError(message);
  }

  // --- lifecycle -------------------------------------------------------

  async function start(settings) {
    if (running) return;

    total = project.totalDuration();
    if (!(total > 0)) {
      report('Add a clip first, then export.');
      return;
    }

    const isTypeSupported = (type) => {
      try {
        return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type);
      } catch (err) {
        return false;
      }
    };

    const mimeType = pickMimeType(isTypeSupported);
    if (!mimeType) {
      report('This browser cannot record video. Try Chrome on Android.');
      return;
    }

    running = true;
    cancelled = false;
    sawPlaying = false;
    chunks = [];
    chosenType = mimeType;
    chosenWidth = settings.width;
    chosenHeight = settings.height;

    // A clean canvas: the preview (with its selection box) is never recorded.
    canvas = document.createElement('canvas');
    canvas.width = settings.width;
    canvas.height = settings.height;

    player.pause();
    player.seek(0);
    player.setExportSink(canvas);
    player.resumeAudio();
    player.setSpeakerMuted(true);

    exportStream = canvas.captureStream(30);

    // The clips' sound goes into the recording, not out of the phone speaker.
    const audioStream = getAudioStream ? getAudioStream() : null;
    if (audioStream) {
      for (const track of audioStream.getAudioTracks()) exportStream.addTrack(track);
    }

    const started = tryStartRecorder(chosenType, settings.bitrate);
    if (!started) return; // tryStartRecorder reported the error and cleaned up

    await requestWakeLock();
    document.addEventListener('visibilitychange', onVisibilityChange);

    player.seek(0);
    player.play();
    if (onProgress) onProgress(0, 0);

    pollTimer = setInterval(poll, 100);
    // Safety net: never hang forever.
    stopTimer = setTimeout(() => stopSoon(), Math.round((total + 20) * 1000));
  }

  // MediaRecorder can refuse a format at runtime even when it says it supports
  // it, so fall back to the next supported one.
  function tryStartRecorder(mimeType, bitrate) {
    const candidates = [mimeType];
    for (const type of MIME_TYPES) {
      if (type !== mimeType) candidates.push(type);
    }

    for (const type of candidates) {
      let supported = false;
      try {
        supported = typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type);
      } catch (err) {
        supported = false;
      }
      if (!supported) continue;

      try {
        recorder = new MediaRecorder(exportStream, {
          mimeType: type,
          videoBitsPerSecond: bitrate,
          audioBitsPerSecond: 128000,
        });
        chosenType = type;
        break;
      } catch (err) {
        recorder = null;
      }
    }

    if (!recorder) {
      stopEverything();
      report('This browser cannot record video. Try Chrome on Android.');
      return false;
    }

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size) chunks.push(event.data);
    };
    recorder.onerror = (event) => {
      const error = event && event.error ? event.error : event;
      fail('Recording failed: ' + messageOf(error));
    };
    recorder.onstop = () => {
      finish();
    };

    try {
      recorder.start(1000);
    } catch (err) {
      stopEverything();
      report('Could not start recording: ' + messageOf(err));
      return false;
    }
    return true;
  }

  function poll() {
    const now = player.currentTime();
    if (onProgress) onProgress(progressPercent(now, total), now);
    if (player.isPlaying()) sawPlaying = true;

    const reachedEnd = now >= total - 0.05;
    const stoppedEarly = sawPlaying && !player.isPlaying();
    if (reachedEnd || stoppedEarly) stopSoon();
  }

  // Give the last frames a moment to arrive before stopping the recorder.
  function stopSoon() {
    clearInterval(pollTimer);
    pollTimer = null;
    clearTimeout(stopTimer);
    stopTimer = null;

    stopTimer = setTimeout(() => {
      stopTimer = null;
      if (!running) return;
      if (onProgress) onProgress(100, total);
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch (err) {
          fail('Recording failed: ' + messageOf(err));
        }
      }
    }, 300);
  }

  function finish() {
    if (!running) return;
    const blob = new Blob(chunks, { type: chosenType });
    const result = {
      blob,
      mimeType: chosenType,
      width: chosenWidth,
      height: chosenHeight,
      duration: total,
      extension: extensionFor(chosenType),
    };
    stopEverything();
    if (onDone) onDone(result);
  }

  function fail(message) {
    cancelled = true;
    stopEverything();
    report(message);
  }

  // Stops recording, restores sound and the preview, releases the wake lock.
  function stopEverything() {
    const wasRunning = running;
    running = false;

    clearInterval(pollTimer);
    pollTimer = null;
    clearTimeout(stopTimer);
    stopTimer = null;

    document.removeEventListener('visibilitychange', onVisibilityChange);

    if (recorder) {
      const r = recorder;
      recorder = null;
      r.ondataavailable = null;
      r.onstop = null;
      r.onerror = null;
      if (r.state !== 'inactive') {
        try { r.stop(); } catch (err) { /* already stopped */ }
      }
    }

    if (exportStream) {
      for (const track of exportStream.getVideoTracks()) track.stop();
      exportStream = null;
    }

    canvas = null;
    player.setExportSink(null);
    if (wasRunning) player.pause();
    player.setSpeakerMuted(false);
    releaseWakeLock();
    chunks = [];
  }

  function cancel() {
    if (!running) return;
    cancelled = true;
    stopEverything();
    if (onCancelled) onCancelled();
  }

  function onVisibilityChange() {
    if (!running || !document.hidden) return;
    fail('Export stopped because the app went to the background. Keep the app open and the screen on while exporting.');
  }

  async function requestWakeLock() {
    try {
      if (navigator.wakeLock && navigator.wakeLock.request) {
        wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch (err) {
      wakeLock = null; // not allowed here, no problem
    }
  }

  function releaseWakeLock() {
    try {
      if (wakeLock && wakeLock.release) wakeLock.release();
    } catch (err) {
      // ignore
    }
    wakeLock = null;
  }

  return {
    start,
    cancel,
    isRunning: () => running,
    wasCancelled: () => cancelled,
  };
}
