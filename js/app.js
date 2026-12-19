// app.js - startup: wires the buttons to the player, runs the device check,
// and registers the service worker.

import { createPlayer } from './player.js';
import { runDeviceCheck } from './deviceCheck.js';

const $ = (id) => document.getElementById(id);

const video = $('video');
const canvas = $('preview');
const importBtn = $('importBtn');
const fileInput = $('fileInput');
const fitBtn = $('fitBtn');
const playBtn = $('playBtn');
const seek = $('seek');
const timeLabel = $('timeLabel');
const emptyHint = $('emptyHint');
const deviceList = $('deviceList');

const player = createPlayer(video, canvas, {
  onError: (err) => {
    // Playback was blocked (not a broken file). Show the reason.
    emptyHint.hidden = false;
    emptyHint.textContent = 'Could not play this video: ' + (err && err.message ? err.message : 'unknown reason');
  },
  onLoadError: () => showLoadError(),
});

let hasVideo = false;
let lastSeekAt = 0;

// Remember the first-run hint so it can be put back later.
const defaultHintHTML = emptyHint.innerHTML;

// The file could not be opened (unsupported format or codec).
function showLoadError() {
  hasVideo = false;
  emptyHint.hidden = false;
  emptyHint.textContent = 'This video could not be opened. Try an MP4 (H.264) video.';
  playBtn.disabled = true;
  playBtn.textContent = 'Play';
  seek.disabled = true;
  seek.value = '0';
  timeLabel.textContent = '0:00 / 0:00';
}

// A new video opened fine, so clear any old error message.
function clearLoadError() {
  emptyHint.innerHTML = defaultHintHTML;
  emptyHint.hidden = true;
}

// 7 -> "0:07", 72 -> "1:12"
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ':' + String(s).padStart(2, '0');
}

function updateTimeLabel() {
  const now = Number.isFinite(video.currentTime) ? video.currentTime : 0;
  const total = Number.isFinite(video.duration) ? video.duration : 0;
  timeLabel.textContent = formatTime(now) + ' / ' + formatTime(total);
}

function updatePlayButton() {
  playBtn.textContent = video.paused ? 'Play' : 'Pause';
}

// --- import ---
importBtn.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', () => {
  const file = fileInput.files && fileInput.files[0];
  if (!file) return;

  hasVideo = true;
  emptyHint.hidden = true;
  player.load(file);

  playBtn.disabled = false;
  seek.disabled = false;
  seek.value = '0';
  updateTimeLabel();
  updatePlayButton();

  // Let the next file with the same name be picked again.
  fileInput.value = '';
});

// --- fit / fill ---
fitBtn.addEventListener('click', () => {
  const next = player.getMode() === 'fit' ? 'fill' : 'fit';
  player.setMode(next);
  fitBtn.textContent = next === 'fit' ? 'Fit' : 'Fill';
  fitBtn.setAttribute('aria-pressed', next === 'fill' ? 'true' : 'false');
});

// --- play / pause ---
playBtn.addEventListener('click', () => player.togglePlay());

// --- seek ---
seek.addEventListener('input', () => {
  if (!hasVideo) return;
  lastSeekAt = performance.now();
  player.seekToRatio(Number(seek.value) / 1000);
  updateTimeLabel();
});

// --- video events ---
video.addEventListener('loadeddata', clearLoadError);

video.addEventListener('loadedmetadata', () => {
  seek.value = '0';
  updateTimeLabel();
});

video.addEventListener('timeupdate', () => {
  updateTimeLabel();
  // Do not fight the user's finger while they drag the slider.
  if (performance.now() - lastSeekAt < 300) return;
  if (Number.isFinite(video.duration) && video.duration > 0) {
    seek.value = String(Math.round((video.currentTime / video.duration) * 1000));
  }
});

video.addEventListener('play', updatePlayButton);
video.addEventListener('pause', updatePlayButton);

// --- startup ---
updateTimeLabel();
updatePlayButton();
runDeviceCheck(deviceList);

// Service worker makes the app installable and works offline.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service worker did not register:', err);
    });
  });
}
