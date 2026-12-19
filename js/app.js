// app.js - startup: wires the buttons, the timeline and the player together,
// runs the device check and registers the service worker.

import { createProject, MAX_SOURCES, MIN_SEGMENT } from './project.js';
import { createPlayer } from './player.js';
import { createTimeline } from './timeline.js';
import { runDeviceCheck } from './deviceCheck.js';

const $ = (id) => document.getElementById(id);

const canvas = $('preview');
const playBtn = $('playBtn');
const fitBtn = $('fitBtn');
const seek = $('seek');
const timeLabel = $('timeLabel');
const emptyHint = $('emptyHint');
const toastEl = $('toast');
const fileInput = $('fileInput');
const deviceList = $('deviceList');
const addClipBtn = $('addClipBtn');
const splitBtn = $('splitBtn');
const trimStartBtn = $('trimStartBtn');
const trimEndBtn = $('trimEndBtn');
const deleteBtn = $('deleteBtn');
const moveLeftBtn = $('moveLeftBtn');
const moveRightBtn = $('moveRightBtn');
const undoBtn = $('undoBtn');
const clearBtn = $('clearBtn');

const project = createProject();

let selectedId = null;   // clip selected on the timeline
let playheadT = 0;       // playhead position in timeline seconds
let lastSeekAt = 0;
let lastUiAt = 0;
let busy = false;
let toastTimer = null;

const player = createPlayer(canvas, project, {
  onFrame: (t) => showTime(t),
  onState: () => updatePlayButton(),
  onError: (err) => showToast('Could not play this video: ' + messageOf(err)),
  onSourceError: () => showToast('One clip stopped working. Add it again.'),
});

const timeline = createTimeline({
  blocks: $('tlBlocks'),
  playhead: $('tlPlayhead'),
  project,
  onSeek: (t) => seekTo(t),
  onSelect: (id) => {
    selectedId = id;
    timeline.render(selectedId);
    updateButtons();
  },
});

// --- small helpers -----------------------------------------------------

function messageOf(err) {
  return err && err.message ? err.message : 'unknown reason';
}

// 7 -> "0:07", 72 -> "1:12"
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ':' + String(s).padStart(2, '0');
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3000);
}

// --- showing the playhead ---------------------------------------------

function showTime(t, force) {
  playheadT = t;
  const total = project.totalDuration();

  timeLabel.textContent = formatTime(t) + ' / ' + formatTime(total);

  if (total > 0) {
    if (force || performance.now() - lastSeekAt > 300) {
      seek.value = String(Math.round((Math.min(Math.max(t, 0), total) / total) * 1000));
    }
  } else {
    seek.value = '0';
  }

  // The timeline redraw is throttled; the label can update every frame.
  if (force || performance.now() - lastUiAt > 80) {
    lastUiAt = performance.now();
    timeline.setPlayhead(t);
    if (player.isPlaying()) timeline.keepPlayheadVisible();
  }
}

function updatePlayButton() {
  playBtn.textContent = player.isPlaying() ? 'Pause' : 'Play';
}

// The clip the buttons act on: the selected one, else the one under the playhead.
function targetSegment() {
  const segments = project.getSegments();
  if (!segments.length) return null;
  if (selectedId) {
    const found = segments.find((s) => s.id === selectedId);
    if (found) return found;
  }
  const at = project.segmentAt(playheadT);
  return at ? at.segment : null;
}

// Which buttons make sense right now.
function updateButtons() {
  const segments = project.getSegments();
  const segment = targetSegment();
  const index = segment ? segments.findIndex((s) => s.id === segment.id) : -1;
  const empty = segments.length === 0;

  playBtn.disabled = empty;
  seek.disabled = empty;

  let canSplit = false;
  let canTrimStart = false;
  let canTrimEnd = false;

  if (segment) {
    const start = project.timelineTimeOf(segment.id, segment.inPoint);
    const cut = playheadT - start;
    const length = segment.outPoint - segment.inPoint;
    canSplit = cut >= MIN_SEGMENT && length - cut >= MIN_SEGMENT;
    canTrimStart = cut > 0.001 && length - cut >= MIN_SEGMENT;
    canTrimEnd = cut >= MIN_SEGMENT && cut < length - 0.001;
  }

  splitBtn.disabled = !canSplit;
  trimStartBtn.disabled = !canTrimStart;
  trimEndBtn.disabled = !canTrimEnd;
  deleteBtn.disabled = !segment;
  moveLeftBtn.disabled = !segment || index <= 0;
  moveRightBtn.disabled = !segment || index < 0 || index >= segments.length - 1;
  undoBtn.disabled = !project.canUndo();
  clearBtn.disabled = empty && project.getSources().length === 0;
}

// Redraw everything that depends on the segment list.
function refreshAll() {
  const segments = project.getSegments();
  if (selectedId && !segments.some((s) => s.id === selectedId)) selectedId = null;

  const total = project.totalDuration();
  if (playheadT > total) playheadT = total;

  timeline.render(selectedId);
  updateButtons();
  emptyHint.hidden = segments.length > 0;
  timeLabel.textContent = formatTime(playheadT) + ' / ' + formatTime(total);
  seek.value = total > 0 ? String(Math.round((playheadT / total) * 1000)) : '0';
}

// After any edit: keep the playhead valid and put the preview on it.
function afterEdit() {
  const total = project.totalDuration();
  if (playheadT > total) playheadT = total;
  refreshAll();
  if (project.getSegments().length) player.seek(playheadT);
  showTime(playheadT, true);
}

function seekTo(t) {
  if (!project.getSegments().length) return;
  const total = project.totalDuration();
  const clamped = Math.min(Math.max(t, 0), total);
  player.seek(clamped);
  showTime(clamped, true);
  updateButtons();
}

// --- adding clips ------------------------------------------------------

addClipBtn.addEventListener('click', () => {
  if (project.getSources().length >= MAX_SOURCES) {
    showToast('You can add up to ' + MAX_SOURCES + ' clips.');
    return;
  }
  fileInput.click();
});

fileInput.addEventListener('change', async () => {
  const file = fileInput.files && fileInput.files[0];
  fileInput.value = ''; // let the same file be picked again later
  if (!file || busy) return;

  busy = true;
  addClipBtn.disabled = true;
  try {
    const prepared = await player.prepareSource(file);

    const source = project.addSource({
      file,
      url: prepared.url,
      duration: prepared.duration,
      width: prepared.width,
      height: prepared.height,
    });

    if (!source) {
      player.discard(prepared);
      showToast('You can add up to ' + MAX_SOURCES + ' clips.');
      return;
    }

    player.register(source, prepared.video);

    // A file that will not open never reaches the timeline.
    const segment = project.addSegment(source.id);
    if (!segment) {
      showToast('That clip is too short to use.');
      refreshAll();
      return;
    }

    selectedId = segment.id;
    playheadT = project.timelineTimeOf(segment.id, segment.inPoint) || 0;
    refreshAll();
    player.seek(playheadT);
    showTime(playheadT, true);
  } catch (err) {
    showToast('This video could not be opened. Try an MP4 (H.264) video.');
  } finally {
    busy = false;
    addClipBtn.disabled = false;
  }
});

// --- editing buttons ---------------------------------------------------

splitBtn.addEventListener('click', () => {
  const segment = targetSegment();
  if (!segment) {
    showToast('Add a clip first.');
    return;
  }
  if (!project.split(segment.id, playheadT)) {
    showToast('Split needs the playhead at least 0.2 s from both ends of the clip.');
    return;
  }
  afterEdit();
});

trimStartBtn.addEventListener('click', () => {
  const segment = targetSegment();
  if (!segment) {
    showToast('Select a clip first.');
    return;
  }
  if (!project.setTrimStart(segment.id, playheadT)) {
    showToast('Move the playhead into the clip, at least 0.2 s from its end.');
    return;
  }
  afterEdit();
});

trimEndBtn.addEventListener('click', () => {
  const segment = targetSegment();
  if (!segment) {
    showToast('Select a clip first.');
    return;
  }
  if (!project.setTrimEnd(segment.id, playheadT)) {
    showToast('Move the playhead into the clip, at least 0.2 s from its start.');
    return;
  }
  afterEdit();
});

deleteBtn.addEventListener('click', () => {
  const segment = targetSegment();
  if (!segment) {
    showToast('Select a clip first.');
    return;
  }
  project.deleteSegment(segment.id);
  if (selectedId === segment.id) selectedId = null;
  afterEdit();
});

moveLeftBtn.addEventListener('click', () => {
  const segment = targetSegment();
  if (!segment) {
    showToast('Select a clip first.');
    return;
  }
  if (!project.moveSegment(segment.id, -1)) {
    showToast('This clip is already first.');
    return;
  }
  selectedId = segment.id;
  afterEdit();
});

moveRightBtn.addEventListener('click', () => {
  const segment = targetSegment();
  if (!segment) {
    showToast('Select a clip first.');
    return;
  }
  if (!project.moveSegment(segment.id, 1)) {
    showToast('This clip is already last.');
    return;
  }
  selectedId = segment.id;
  afterEdit();
});

undoBtn.addEventListener('click', () => {
  if (!project.undo()) {
    showToast('Nothing to undo.');
    return;
  }
  afterEdit();
});

clearBtn.addEventListener('click', () => {
  if (!project.getSegments().length && !project.getSources().length) return;
  if (!confirm('Remove all clips? This cannot be undone.')) return;

  player.clear();
  for (const source of project.getSources()) URL.revokeObjectURL(source.url);
  project.clearAll();

  selectedId = null;
  playheadT = 0;
  refreshAll();
  showTime(0, true);
});

// --- playback controls -------------------------------------------------

playBtn.addEventListener('click', () => {
  if (!project.getSegments().length) return;
  player.toggle();
  updatePlayButton();
});

fitBtn.addEventListener('click', () => {
  const next = player.getMode() === 'fit' ? 'fill' : 'fit';
  player.setMode(next);
  fitBtn.textContent = next === 'fit' ? 'Fit' : 'Fill';
  fitBtn.setAttribute('aria-pressed', next === 'fill' ? 'true' : 'false');
});

seek.addEventListener('input', () => {
  const total = project.totalDuration();
  if (total <= 0) return;
  lastSeekAt = performance.now();
  seekTo((Number(seek.value) / 1000) * total);
});

// --- startup -----------------------------------------------------------

refreshAll();
showTime(0, true);
updatePlayButton();
runDeviceCheck(deviceList);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service worker did not register:', err);
    });
  });
}
