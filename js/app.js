// app.js - startup: wires the buttons, the timeline, the text panel and the
// player together, runs the device check and registers the service worker.

import { createProject, MAX_SOURCES, MIN_SEGMENT, MIN_OVERLAY } from './project.js';
import { createPlayer } from './player.js';
import { createTimeline } from './timeline.js';
import { overlayBox } from './overlayRenderer.js';
import {
  createExporter,
  makeFileName,
  formatBytes,
  formatDurationText,
  formatLabel,
  estimateBytes,
  exportProgressText,
} from './exporter.js';
import { buildTimelineSamples, decodeSourceToMono, SAMPLE_RATE } from './timelineAudio.js';
import { buildCues, chunksToWords } from './captionBuilder.js';
import { showDialog, closeDialog } from './dialog.js';
import { createAiPanel } from './ai/panel.js';
import { canvasSize, evaluateFrame } from './ai/evaluate.js';
import { renderFrame } from './ai/render.js';
import { analyseVideo } from './ai/analysis.js';
import { parseCube } from './ai/lut.js';
import { frameStats, diagnose } from './ai/gradeStats.js';
import { checkClipFile, checkMusicFile, openFailureMessage } from './fileCheck.js';
import {
  serialiseProject,
  deserialiseProject,
  isEmptyProject,
  saveProjectData,
  loadProjectData,
  saveFileBlob,
  loadFileBlob,
  savedFileKeys,
  deleteSavedProject,
  storageStatus,
  requestPersistentStorage,
  isQuotaError,
} from './storage.js';
import { runDeviceCheck } from './deviceCheck.js';

const $ = (id) => document.getElementById(id);

const canvas = $('preview');
const ctx = canvas.getContext('2d');
const playBtn = $('playBtn');
const fitBtn = $('fitBtn');
const seek = $('seek');
const timeLabel = $('timeLabel');
const emptyHint = $('emptyHint');
const toastEl = $('toast');
const fileInput = $('fileInput');
const deviceList = $('deviceList');
const addClipBtn = $('addClipBtn');
const addTextBtn = $('addTextBtn');
const splitBtn = $('splitBtn');
const trimStartBtn = $('trimStartBtn');
const trimEndBtn = $('trimEndBtn');
const deleteBtn = $('deleteBtn');
const moveLeftBtn = $('moveLeftBtn');
const moveRightBtn = $('moveRightBtn');
const undoBtn = $('undoBtn');
const redoBtn = $('redoBtn');
const clearBtn = $('clearBtn');

const textPanel = $('textPanel');
const textInput = $('textInput');
const fontSelect = $('fontSelect');
const colorInput = $('colorInput');
const sizeInput = $('sizeInput');
const sizeOut = $('sizeOut');
const boldBtn = $('boldBtn');
const italicBtn = $('italicBtn');
const outlineBtn = $('outlineBtn');
const boxBtn = $('boxBtn');
const setStartBtn = $('setStartBtn');
const setEndBtn = $('setEndBtn');
const rangeLabel = $('rangeLabel');
const centerBtn = $('centerBtn');
const deleteTextBtn = $('deleteTextBtn');
const swatches = $('swatches');

const captionsBtn = $('captionsBtn');
const captionsPanel = $('captionsPanel');
const captionModel = $('captionModel');
const captionLanguage = $('captionLanguage');
const translateBtn = $('translateBtn');
const generateCaptionsBtn = $('generateCaptionsBtn');
const cancelCaptionsBtn = $('cancelCaptionsBtn');
const captionProgress = $('captionProgress');
const captionProgressBar = $('captionProgressBar');
const captionProgressText = $('captionProgressText');
const captionStatus = $('captionStatus');
const captionError = $('captionError');
const captionStale = $('captionStale');
const captionListWrap = $('captionListWrap');
const cueList = $('cueList');
const captionStyleWrap = $('captionStyleWrap');
const captionFont = $('captionFont');
const captionColor = $('captionColor');
const captionSwatches = $('captionSwatches');
const captionSize = $('captionSize');
const captionSizeOut = $('captionSizeOut');
const captionY = $('captionY');
const captionYOut = $('captionYOut');
const captionBoldBtn = $('captionBoldBtn');
const captionItalicBtn = $('captionItalicBtn');
const captionOutlineBtn = $('captionOutlineBtn');
const captionBoxBtn = $('captionBoxBtn');
const presetClassic = $('presetClassic');
const presetBoxed = $('presetBoxed');
const presetHighlight = $('presetHighlight');
const removeCaptionsBtn = $('removeCaptionsBtn');
const captionTinyNote = $('captionTinyNote');

const hintAdd = $('hintAdd');
const hintProject = $('hintProject');
const hintEdit = $('hintEdit');
const hintClips = $('hintClips');
const hintHistory = $('hintHistory');
const clipStatus = $('clipStatus');
const textEmpty = $('textEmpty');
const textControls = $('textControls');
const exportEmpty = $('exportEmpty');
const captionsEmpty = $('captionsEmpty');

const zoomInput = $('zoomInput');
const previewQuality = $('previewQuality');
const addLutBtn = $('addLutBtn');
const lutFileInput = $('lutFileInput');
const lutRow = $('lutRow');
const lutStrength = $('lutStrength');
const lutStrengthOut = $('lutStrengthOut');
const lutName = $('lutName');
const compareBtn = $('compareBtn');
const compareSplitBtn = $('compareSplitBtn');
const scopesBtn = $('scopesBtn');
const scopesPanel = $('scopesPanel');
const scopeCanvas = $('scopeCanvas');
const scopeReadout = $('scopeReadout');
const scopeCopyBtn = $('scopeCopyBtn');
const scopeSaveBtn = $('scopeSaveBtn');
const zoomOut = $('zoomOut');

const storageLine = $('storageLine');
const deleteSavedBtn = $('deleteSavedBtn');

const audioBtn = $('audioBtn');
const audioPanel = $('audioPanel');
const originalVolInput = $('originalVolInput');
const originalVolOut = $('originalVolOut');
const muteBtn = $('muteBtn');
const addMusicBtn = $('addMusicBtn');
const removeMusicBtn = $('removeMusicBtn');
const musicInfo = $('musicInfo');
const musicControls = $('musicControls');
const musicVolInput = $('musicVolInput');
const musicVolOut = $('musicVolOut');
const musicFromInput = $('musicFromInput');
const musicFromOut = $('musicFromOut');
const loopBtn = $('loopBtn');
const fadeInput = $('fadeInput');
const fadeOut = $('fadeOut');
const startMusicHereBtn = $('startMusicHereBtn');
const musicStartLabel = $('musicStartLabel');
const audioError = $('audioError');
const musicFileInput = $('musicFileInput');

const exportBtn = $('exportBtn');
const exportPanel = $('exportPanel');
const exportSetup = $('exportSetup');
const exportRunning = $('exportRunning');
const exportDone = $('exportDone');
const qualityHigh = $('qualityHigh');
const qualityLight = $('qualityLight');
const startExportBtn = $('startExportBtn');
const closeExportBtn = $('closeExportBtn');
const cancelExportBtn = $('cancelExportBtn');
const progressBar = $('progressBar');
const progressText = $('progressText');
const exportInfo = $('exportInfo');
const exportWebmNote = $('exportWebmNote');
const saveLink = $('saveLink');
const shareBtn = $('shareBtn');
const exportAgainBtn = $('exportAgainBtn');
const exportError = $('exportError');
const exportEstimate = $('exportEstimate');
const exportBigWarn = $('exportBigWarn');
const exportSlowWarn = $('exportSlowWarn');
const exportTimeLine = $('exportTimeLine');
const exportRetryBtn = $('exportRetryBtn');
const exportLongWarn = $('exportLongWarn');

const project = createProject();

let selectedId = null;          // selected video segment
let selectedOverlayId = null;   // selected text overlay
let playheadT = 0;              // playhead position in timeline seconds
let lastSeekAt = 0;
let lastUiAt = 0;
let busy = false;
let toastTimer = null;
let drag = null;
let exporting = false;      // true while recording
let quality = 'high';       // 'high' 1080x1920 or 'light' 720x1280
let blobUrl = null;         // current download URL
let lastFile = null;        // last exported file, for sharing
let audioOpen = false;      // the Audio panel is collapsible
let captionsOpen = false;   // the Captions panel is collapsible
let generating = false;     // Whisper is running
let captionWorker = null;
let renderedCueIds = '';
const musicUrls = new Set(); // every music file URL this session, revoked on Clear all
const savedFileIds = new Set(); // files already in IndexedDB (never saved twice)
let musicFile = null;           // the chosen song, kept so it can be saved
let savedBytes = 0;             // bytes this project uses in IndexedDB
let saveTimer = null;
let storageReady = false;       // false until the startup restore has finished
let persistAsked = false;
let readingClip = false;   // a clip is being read right now
let lastGlobalToastAt = 0; // rate limit for the "something went wrong" toast
let lastSaveOk = false;    // did the last autosave actually write the project?
let previewScale = 1;      // 1 = full, 0.667 = 720, 0.5 = 540
let slowHintShown = false; // the "effects are heavy" hint is shown once
let scopesOpen = false;    // the scopes panel is open
let scopesTimer = null;
let lastScopeStats = null;
let perfTimer = null;
const skippedFileIds = new Set(); // files we will not try to save again this session
let saving = false;             // a save is running right now
let saveAgain = false;          // an edit came in while saving
let saveGeneration = 0;         // bumped by Clear all / Start new / Delete

const player = createPlayer(canvas, project, {
  onFrame: (t) => showTime(t),
  onState: () => updatePlayButton(),
  onError: (err) => showToast('Could not play this video: ' + messageOf(err)),
  onSourceError: () => showToast('One clip stopped working. Add it again.'),
});

const timeline = createTimeline({
  blocks: $('tlBlocks'),
  texts: $('tlTexts'),
  audio: $('tlAudio'),
  captions: $('tlCues'),
  playhead: $('tlPlayhead'),
  project,
  onSeek: (t) => seekTo(t),
  onSelect: (id) => {
    selectedId = id;
    applyCanvasShape();
  refreshLutRow();
  if (scopesOpen) updateScopes();
  timeline.render(selectedId, selectedOverlayId);
    updateButtons();
  },
  onSelectOverlay: (id) => selectOverlay(id),
  onSelectMusic: () => openAudioPanel(),
  onSelectCaptions: () => openCaptionsPanel(),
});

const exporter = createExporter({
  player,
  project,
  getAudioStream: () => player.getRecorderAudioStream(),
  onProgress: (percent, time) => updateProgress(percent, time),
  onDone: (result) => showExportResult(result),
  onError: (message) => showExportError(message),
  onCancelled: () => {
    exporting = false;
    aiPanel.setLocked(false);
    updateButtons();
    showExportSection('setup');
    showToast('Export cancelled.');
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

// 3.4 -> "0:03.4", used by the "Shows from ... to ..." line
function formatSeconds(seconds) {
  const value = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(value / 60);
  const s = value - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3000);
}

function currentOverlay() {
  if (!selectedOverlayId) return null;
  return project.getOverlays().find((o) => o.id === selectedOverlayId) || null;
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

// The video clip the buttons act on: the selected one, else the one under the
// playhead.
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
function setHint(element, text) {
  if (!element) return;
  element.textContent = text || '';
  element.hidden = !text;
}

// One short line per button row, so a greyed button always says why.
function updateHints({ empty, segment, canSplit, canTrimStart, canTrimEnd }) {
  if (!storageReady) {
    setHint(hintAdd, 'Getting your saved project…');
  } else if (readingClip) {
    setHint(hintAdd, ''); // the spinner line already says it
  } else if (empty) {
    setHint(hintAdd, 'Add a clip to start.');
  } else if (project.getSources().length >= MAX_SOURCES) {
    setHint(hintAdd, 'You can add up to ' + MAX_SOURCES + ' clips.');
  } else {
    setHint(hintAdd, '');
  }

  // With no clips, one hint is enough.
  if (empty) {
    setHint(hintProject, '');
    setHint(hintEdit, '');
    setHint(hintClips, '');
    setHint(hintHistory, '');
    return;
  }

  setHint(hintProject, '');

  if (!segment) setHint(hintEdit, 'Tap a clip in the timeline to work on it.');
  else if (!canSplit && !canTrimStart && !canTrimEnd) setHint(hintEdit, 'Move the playhead inside the clip, away from both ends.');
  else setHint(hintEdit, '');

  if (!segment) setHint(hintClips, 'Tap a clip in the timeline first.');
  else setHint(hintClips, '');

  if (!project.canUndo() && !project.canRedo()) setHint(hintHistory, 'Nothing to undo or redo.');
  else setHint(hintHistory, '');
}

function updateButtons() {
  const segments = project.getSegments();
  const segment = targetSegment();
  const index = segment ? segments.findIndex((s) => s.id === segment.id) : -1;
  const empty = segments.length === 0;

  playBtn.disabled = empty;
  seek.disabled = empty;
  addTextBtn.disabled = empty;

  // While the saved project is being restored, adding clips or music could
  // overwrite it. While a clip is being read, adding another would be a mess.
  addClipBtn.disabled = !storageReady || readingClip;
  addMusicBtn.disabled = !storageReady || readingClip;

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
  redoBtn.disabled = !project.canRedo();
  clearBtn.disabled = empty && project.getSources().length === 0 && !project.getOverlays().length;
  exportBtn.disabled = empty || generating;
  generateCaptionsBtn.disabled = empty || generating || exporting;

  // While exporting, the timeline must not change.
  if (exporting) {
    playBtn.disabled = true;
    seek.disabled = true;
    addClipBtn.disabled = true;
    addTextBtn.disabled = true;
    splitBtn.disabled = true;
    trimStartBtn.disabled = true;
    trimEndBtn.disabled = true;
    deleteBtn.disabled = true;
    moveLeftBtn.disabled = true;
    moveRightBtn.disabled = true;
    undoBtn.disabled = true;
    redoBtn.disabled = true;
    clearBtn.disabled = true;
    exportBtn.disabled = true;
    fitBtn.disabled = true;
    audioBtn.disabled = true;
    captionsBtn.disabled = true;
    setAudioControlsDisabled(true);
    setCaptionControlsDisabled(true);
  } else {
    fitBtn.disabled = false;
    addClipBtn.disabled = !storageReady || readingClip;
    audioBtn.disabled = false;
    captionsBtn.disabled = false;
    setAudioControlsDisabled(false);
    setCaptionControlsDisabled(false);
    // setAudioControlsDisabled() just re-enabled Add music, so set it last.
    addMusicBtn.disabled = !storageReady || readingClip;
    generateCaptionsBtn.disabled = empty || generating;
  }

  updateHints({ empty, segment, canSplit, canTrimStart, canTrimEnd });
}

function setCaptionControlsDisabled(disabled) {
  for (const control of [
    captionModel, captionLanguage, translateBtn, generateCaptionsBtn,
    captionFont, captionColor, captionSize, captionY,
    captionBoldBtn, captionItalicBtn, captionOutlineBtn, captionBoxBtn,
    presetClassic, presetBoxed, presetHighlight, removeCaptionsBtn,
  ]) {
    control.disabled = disabled;
  }
}

function setAudioControlsDisabled(disabled) {
  for (const control of [
    originalVolInput, muteBtn, addMusicBtn, removeMusicBtn,
    musicVolInput, musicFromInput, loopBtn, fadeInput, startMusicHereBtn,
  ]) {
    control.disabled = disabled;
  }
}

// Redraw everything that depends on the project.
// The preview must be the same shape as the export, or what the user sees is
// not what they get. The long side stays at 1920 so the phone stays fast.
// Look at the clip and remember how it looks, so "auto" can fix it.
async function analyseSource(sourceId) {
  try {
    const video = player.getVideoFor(sourceId);
    if (!video) return;
    const analysis = await analyseVideo(video, {});
    if (analysis) {
      project.setGrading(sourceId, analysis);
      scheduleSave();
    }
  } catch (err) {
    // the grading fields will say "unknown"
  }
}

// Frame rate from the video itself, and whether it carries sound.
function measureSourceFacts(sourceId, video) {
  try {
    const element = video || player.getVideoFor(sourceId);
    if (!element) return;

    let hasAudio = null;
    if (typeof element.mozHasAudio === 'boolean') hasAudio = element.mozHasAudio;
    else if (typeof element.webkitAudioDecodedByteCount === 'number') hasAudio = element.webkitAudioDecodedByteCount > 0;

    const finish = (fps) => {
      project.updateSource(sourceId, {
        fps: fps === null ? null : Math.round(fps * 100) / 100,
        hasAudio,
      });
    };

    if (typeof element.requestVideoFrameCallback !== 'function') {
      finish(null);
      return;
    }

    let first = null;
    let frames = 0;
    const step = (now) => {
      if (first === null) first = now;
      frames++;
      if (frames < 12) {
        element.requestVideoFrameCallback(step);
        return;
      }
      const seconds = (now - first) / 1000;
      finish(seconds > 0 ? (frames - 1) / seconds : null);
    };
    element.requestVideoFrameCallback(step);
  } catch (err) {
    // the project info will say "unknown"
  }
}

function applyCanvasShape() {
  const aspect = project.getCanvas().aspect;
  const base = canvasSize(aspect);
  const size = {
    width: Math.round((base.width * previewScale) / 2) * 2,
    height: Math.round((base.height * previewScale) / 2) * 2,
  };
  const [w, h] = aspect.split(':').map(Number);
  const ratio = w / h;

  const stage = canvas.parentElement;
  if (stage) {
    stage.style.setProperty('--preview-ratio', String(ratio));
  }

  if (canvas.width !== size.width || canvas.height !== size.height) {
    canvas.width = size.width;
    canvas.height = size.height;
  }

  player.resize();
}

function refreshAll() {
  const segments = project.getSegments();
  if (selectedId && !segments.some((s) => s.id === selectedId)) selectedId = null;
  if (selectedOverlayId && !project.getOverlays().some((o) => o.id === selectedOverlayId)) {
    selectedOverlayId = null;
  }

  const total = project.totalDuration();
  if (playheadT > total) playheadT = total;

  applyCanvasShape();
  refreshLutRow();
  if (scopesOpen) updateScopes();
  timeline.render(selectedId, selectedOverlayId);
  // render() rebuilds the strip, so put the playhead back where it belongs.
  timeline.setPlayhead(playheadT);
  updateButtons();
  renderPanel();
  syncAudio();
  renderCaptionsPanel();
  player.setSelectedOverlay(selectedOverlayId);
  emptyHint.hidden = segments.length > 0;
  timeLabel.textContent = formatTime(playheadT) + ' / ' + formatTime(total);
  seek.value = total > 0 ? String(Math.round((playheadT / total) * 1000)) : '0';
  scheduleSave();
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

// --- text overlays -----------------------------------------------------

function selectOverlay(overlayId) {
  selectedOverlayId = overlayId;
  canvas.classList.toggle('can-drag', !!overlayId);
  player.setSelectedOverlay(overlayId);
  applyCanvasShape();
  refreshLutRow();
  if (scopesOpen) updateScopes();
  timeline.render(selectedId, selectedOverlayId);
  renderPanel();
  updateButtons();
}

// Fill the edit panel from the selected overlay.
function renderPanel() {
  const overlay = currentOverlay();

  if (!overlay) {
    // Nothing selected: keep the panel open while the video still has text,
    // with a line that says what to do.
    const hasText = project.getOverlays().length > 0;
    textPanel.hidden = !hasText;
    if (textEmpty) textEmpty.hidden = !hasText;
    if (hasText) {
      textControls.hidden = true;
    }
    return;
  }

  textPanel.hidden = false;
  if (textEmpty) textEmpty.hidden = true;
  if (textControls) textControls.hidden = false;

  // Do not fight the keyboard while the user is typing.
  if (document.activeElement !== textInput) textInput.value = overlay.text;

  fontSelect.value = overlay.family;
  colorInput.value = overlay.color;
  sizeInput.value = String(overlay.size);
  sizeOut.textContent = String(overlay.size);
  boldBtn.setAttribute('aria-pressed', overlay.bold ? 'true' : 'false');
  italicBtn.setAttribute('aria-pressed', overlay.italic ? 'true' : 'false');
  outlineBtn.setAttribute('aria-pressed', overlay.outline ? 'true' : 'false');
  boxBtn.setAttribute('aria-pressed', overlay.box ? 'true' : 'false');
  rangeLabel.textContent = 'Shows from ' + formatSeconds(overlay.start)
    + ' to ' + formatSeconds(overlay.end);
}

// Redraw after a change to the selected overlay.
function afterOverlayChange() {
  applyCanvasShape();
  refreshLutRow();
  if (scopesOpen) updateScopes();
  timeline.render(selectedId, selectedOverlayId);
  renderPanel();
  updateButtons();
  player.refresh();
}

addTextBtn.addEventListener('click', () => {
  if (!project.getSegments().length) {
    showToast('Add a clip first.');
    return;
  }
  const overlay = project.addOverlay(playheadT);
  if (!overlay) {
    showToast('Could not add text here.');
    return;
  }
  selectedOverlayId = overlay.id;
  refreshAll();
  selectOverlay(overlay.id);
  player.refresh();
});

// Typing is one undo step per editing session.
textInput.addEventListener('focus', () => {
  project.beginUndoGroup();
  // The on-screen keyboard covers the panel: bring it back into view.
  setTimeout(() => {
    scrollToElement(textPanel, 'center');
  }, 300);
});

textInput.addEventListener('input', () => {
  if (!currentOverlay()) return;
  project.updateOverlay(selectedOverlayId, { text: textInput.value });
  afterOverlayChange();
});

textInput.addEventListener('blur', () => {
  project.endUndoGroup();
});

fontSelect.addEventListener('change', () => {
  if (!currentOverlay()) return;
  project.updateOverlay(selectedOverlayId, { family: fontSelect.value });
  afterOverlayChange();
});

// Dragging a slider or the colour picker is also one undo step.
colorInput.addEventListener('input', () => {
  if (!currentOverlay()) return;
  project.beginUndoGroup();
  project.updateOverlay(selectedOverlayId, { color: colorInput.value });
  afterOverlayChange();
});

colorInput.addEventListener('change', () => {
  project.endUndoGroup();
});

sizeInput.addEventListener('input', () => {
  if (!currentOverlay()) return;
  project.beginUndoGroup();
  project.updateOverlay(selectedOverlayId, { size: Number(sizeInput.value) });
  afterOverlayChange();
});

sizeInput.addEventListener('change', () => {
  project.endUndoGroup();
});

swatches.addEventListener('click', (event) => {
  const button = event.target.closest('.swatch');
  if (!button || !currentOverlay()) return;
  const color = button.dataset.color;
  project.updateOverlay(selectedOverlayId, { color });
  colorInput.value = color;
  afterOverlayChange();
});

boldBtn.addEventListener('click', () => {
  const overlay = currentOverlay();
  if (!overlay) return;
  project.updateOverlay(selectedOverlayId, { bold: !overlay.bold });
  afterOverlayChange();
});

italicBtn.addEventListener('click', () => {
  const overlay = currentOverlay();
  if (!overlay) return;
  project.updateOverlay(selectedOverlayId, { italic: !overlay.italic });
  afterOverlayChange();
});

outlineBtn.addEventListener('click', () => {
  const overlay = currentOverlay();
  if (!overlay) return;
  project.updateOverlay(selectedOverlayId, { outline: !overlay.outline });
  afterOverlayChange();
});

boxBtn.addEventListener('click', () => {
  const overlay = currentOverlay();
  if (!overlay) return;
  project.updateOverlay(selectedOverlayId, { box: !overlay.box });
  afterOverlayChange();
});

setStartBtn.addEventListener('click', () => {
  if (!currentOverlay()) return;
  if (!project.updateOverlay(selectedOverlayId, { start: playheadT })) {
    showToast('Text must be at least 0.5 s long.');
    return;
  }
  afterOverlayChange();
});

setEndBtn.addEventListener('click', () => {
  if (!currentOverlay()) return;
  if (!project.updateOverlay(selectedOverlayId, { end: playheadT })) {
    showToast('Text must be at least 0.5 s long.');
    return;
  }
  afterOverlayChange();
});

centerBtn.addEventListener('click', () => {
  if (!currentOverlay()) return;
  project.updateOverlay(selectedOverlayId, { x: 0.5, y: 0.5 });
  afterOverlayChange();
});

deleteTextBtn.addEventListener('click', () => {
  if (!currentOverlay()) return;
  project.deleteOverlay(selectedOverlayId);
  selectedOverlayId = null;
  canvas.classList.remove('can-drag');
  refreshAll();
  player.refresh();
});

// --- dragging the text on the preview ----------------------------------

canvas.addEventListener('pointerdown', (event) => {
  const overlay = currentOverlay();
  if (!overlay) return;
  drag = {
    id: overlay.id,
    startX: event.clientX,
    startY: event.clientY,
    x: overlay.x,
    y: overlay.y,
  };
  canvas.setPointerCapture(event.pointerId);
  project.beginUndoGroup();
  event.preventDefault();
});

canvas.addEventListener('pointermove', (event) => {
  if (!drag) return;
  const overlay = project.getOverlays().find((o) => o.id === drag.id);
  if (!overlay) return;

  const rect = canvas.getBoundingClientRect();
  const dx = (event.clientX - drag.startX) / rect.width;
  const dy = (event.clientY - drag.startY) / rect.height;

  // Keep the whole text block inside the canvas.
  const box = overlayBox(ctx, overlay, canvas.width, canvas.height);
  const halfW = Math.min(box.width / 2 / canvas.width, 0.5);
  const halfH = Math.min(box.height / 2 / canvas.height, 0.5);
  const x = Math.min(Math.max(drag.x + dx, halfW), 1 - halfW);
  const y = Math.min(Math.max(drag.y + dy, halfH), 1 - halfH);

  project.updateOverlay(drag.id, { x, y });
  player.refresh();
});

function endDrag() {
  if (!drag) return;
  drag = null;
  project.endUndoGroup();
  renderPanel();
  applyCanvasShape();
  refreshLutRow();
  if (scopesOpen) updateScopes();
  timeline.render(selectedId, selectedOverlayId);
}

canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

// --- adding clips ------------------------------------------------------

addClipBtn.addEventListener('click', () => {
  if (!storageReady) return; // still restoring the saved project
  player.resumeAudio(); // a tap is needed before any sound can be recorded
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

  // Say plainly why a file cannot be used, before trying to open it.
  const problem = checkClipFile(file);
  if (problem) {
    showToast(problem);
    return;
  }

  busy = true;
  readingClip = true;
  clipStatus.hidden = false;
  updateButtons();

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

    // Learn the frame rate and whether the clip has sound, for the project info.
    measureSourceFacts(source.id, prepared.video);
    analyseSource(source.id);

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
    console.warn('Clip import failed:', err);
    showToast(openFailureMessage('video'));
  } finally {
    busy = false;
    readingClip = false;
    clipStatus.hidden = true;
    updateButtons();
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
  haptic();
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
  haptic();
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
  haptic();
  afterEdit();
});

deleteBtn.addEventListener('click', () => {
  const segment = targetSegment();
  if (!segment) {
    showToast('Select a clip first.');
    return;
  }
  project.deleteSegment(segment.id);
  haptic();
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
  player.refresh();
});

redoBtn.addEventListener('click', () => {
  if (!project.redo()) {
    showToast('Nothing to redo.');
    return;
  }
  afterEdit();
  player.refresh();
});

clearBtn.addEventListener('click', async () => {
  if (!project.getSegments().length && !project.getSources().length && !project.getOverlays().length) return;

  const ok = await showDialog({
    title: 'Clear everything?',
    message: 'All clips, text, captions and music will be removed. This cannot be undone.',
    confirmLabel: 'Clear all',
    danger: true,
  });
  if (!ok) return;

  player.clear();
  for (const source of project.getSources()) URL.revokeObjectURL(source.url);
  player.setMusicSource(null);
  for (const url of musicUrls) URL.revokeObjectURL(url);
  musicUrls.clear();
  project.clearAll();

  // The saved copy goes too: there is nothing left to continue.
  invalidateSaves();
  musicFile = null;
  savedFileIds.clear();
  savedBytes = 0;
  clearTimeout(saveTimer);
  deleteSavedProject().then(updateStorageLine);

  selectedId = null;
  selectedOverlayId = null;
  playheadT = 0;
  canvas.classList.remove('can-drag');
  refreshAll();
  showTime(0, true);
});



// --- audio panel -------------------------------------------------------

function openAudioPanel() {
  audioOpen = true;
  audioPanel.hidden = false;
  player.resumeAudio();
  renderAudioPanel();
  scrollToElement(audioPanel, 'center');
}

function closeAudioPanel() {
  audioOpen = false;
  audioPanel.hidden = true;
  audioError.hidden = true;
}

function toggleAudioPanel() {
  if (audioOpen) closeAudioPanel();
  else openAudioPanel();
}

// Show the settings the project holds right now.
function renderAudioPanel() {
  const settings = project.getAudio();
  const music = settings.music;

  originalVolOut.textContent = Math.round(settings.originalVolume * 100) + '%';
  if (document.activeElement !== originalVolInput) {
    originalVolInput.value = String(Math.round(settings.originalVolume * 100));
  }
  muteBtn.setAttribute('aria-pressed', settings.originalMuted ? 'true' : 'false');
  muteBtn.textContent = settings.originalMuted ? 'Original muted' : 'Mute original';

  removeMusicBtn.hidden = !music;
  musicControls.hidden = !music;

  if (!music) {
    musicInfo.textContent = 'No music yet. Tap Add music to choose a song from your phone.';
    return;
  }

  musicInfo.textContent = music.name + ' \u00b7 ' + formatSeconds(music.duration);

  musicVolOut.textContent = Math.round(music.volume * 100) + '%';
  if (document.activeElement !== musicVolInput) {
    musicVolInput.value = String(Math.round(music.volume * 100));
  }

  const maxFrom = Math.max(0, music.duration - 0.5);
  if (document.activeElement !== musicFromInput) {
    musicFromInput.value = maxFrom > 0
      ? String(Math.round((music.fromSecond / maxFrom) * 1000))
      : '0';
  }
  musicFromOut.textContent = formatSeconds(music.fromSecond);

  loopBtn.setAttribute('aria-pressed', music.loop ? 'true' : 'false');
  fadeInput.value = String(music.fadeOut === undefined ? 1 : music.fadeOut);
  if (fadeOut) fadeOut.textContent = Number(fadeInput.value) + ' s';
  musicStartLabel.textContent = 'Music starts at ' + formatSeconds(music.startAt);
}

// Push the audio settings into the player (gains, music file, position).
function syncAudio() {
  const settings = project.getAudio();
  player.setOriginalAudio(settings.originalVolume, settings.originalMuted);
  player.setMusicSource(settings.music ? settings.music.url : null);
  player.applyAudioSettings();
  renderAudioPanel();
}

audioBtn.addEventListener('click', () => {
  toggleAudioPanel();
});

originalVolInput.addEventListener('input', () => {
  project.beginUndoGroup();
  project.setOriginalVolume(Number(originalVolInput.value) / 100);
  player.applyAudioSettings();
  renderAudioPanel();
});

originalVolInput.addEventListener('change', () => {
  project.endUndoGroup();
});

muteBtn.addEventListener('click', () => {
  const settings = project.getAudio();
  project.setOriginalMuted(!settings.originalMuted);
  player.applyAudioSettings();
  renderAudioPanel();
});

addMusicBtn.addEventListener('click', () => {
  if (!storageReady) return; // still restoring the saved project
  player.resumeAudio();
  musicFileInput.click();
});

// Reads the length of the chosen song before it is added.
function loadMusicFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const element = new Audio();
    element.preload = 'metadata';
    let settled = false;

    const timer = setTimeout(() => fail('timeout'), 15000);

    function cleanup() {
      settled = true;
      clearTimeout(timer);
      element.removeEventListener('loadedmetadata', done);
      element.removeEventListener('error', fail);
    }

    function done() {
      if (settled) return;
      cleanup();
      const duration = Number.isFinite(element.duration) ? element.duration : 0;
      if (!(duration > 0.5)) {
        URL.revokeObjectURL(url);
        reject(new Error('too short'));
        return;
      }
      resolve({ url, duration, name: file.name });
    }

    function fail() {
      if (settled) return;
      cleanup();
      URL.revokeObjectURL(url);
      reject(new Error('could not open'));
    }

    element.addEventListener('loadedmetadata', done);
    element.addEventListener('error', fail);
    element.src = url;
  });
}

musicFileInput.addEventListener('change', async () => {
  const file = musicFileInput.files && musicFileInput.files[0];
  musicFileInput.value = '';
  if (!file) return;

  const problem = checkMusicFile(file);
  if (problem) {
    showToast(problem);
    return;
  }

  audioError.hidden = true;
  try {
    const loaded = await loadMusicFile(file);
    musicFile = file;
    musicUrls.add(loaded.url);
    const added = project.addAudioFile({ name: loaded.name, url: loaded.url, duration: loaded.duration });
    if (!added) {
      showAudioError('You can add up to 6 songs.');
      return;
    }
    refreshAll();
    player.applyAudioSettings();
  } catch (err) {
    // The old music stays as it was.
    console.warn('Music import failed:', err);
    showAudioError(openFailureMessage('music'));
  }
});

function showAudioError(message) {
  audioError.textContent = message;
  audioError.hidden = false;
}

removeMusicBtn.addEventListener('click', () => {
  if (!project.getAudio().music) return;
  project.removeMusic();
  refreshAll();
});

musicVolInput.addEventListener('input', () => {
  project.beginUndoGroup();
  project.updateMusic({ volume: Number(musicVolInput.value) / 100 });
  player.applyAudioSettings();
  renderAudioPanel();
});

musicVolInput.addEventListener('change', () => {
  project.endUndoGroup();
});

musicFromInput.addEventListener('input', () => {
  const music = project.getAudio().music;
  if (!music) return;
  const maxFrom = Math.max(0, music.duration - 0.5);
  project.beginUndoGroup();
  project.updateMusic({ fromSecond: (Number(musicFromInput.value) / 1000) * maxFrom });
  player.applyAudioSettings();
  renderAudioPanel();
});

musicFromInput.addEventListener('change', () => {
  project.endUndoGroup();
});

loopBtn.addEventListener('click', () => {
  const music = project.getAudio().music;
  if (!music) return;
  project.updateMusic({ loop: !music.loop });
  player.applyAudioSettings();
  renderAudioPanel();
});

fadeInput.addEventListener('input', () => {
  project.beginUndoGroup();
  project.updateMusic({ fadeOut: Number(fadeInput.value) });
  fadeOut.textContent = Number(fadeInput.value) + ' s';
  player.applyAudioSettings();
});

fadeInput.addEventListener('change', () => {
  project.endUndoGroup();
  renderAudioPanel();
});

startMusicHereBtn.addEventListener('click', () => {
  if (!project.getAudio().music) return;
  project.updateMusic({ startAt: playheadT });
  refreshAll();
});


// --- captions ----------------------------------------------------------

const CAPTION_MODELS = {
  tiny: 'Xenova/whisper-tiny',   // multilingual, ~40 MB quantised
  base: 'Xenova/whisper-base',   // multilingual, ~75 MB quantised
};

function openCaptionsPanel() {
  captionsOpen = true;
  captionsPanel.hidden = false;
  renderCaptionsPanel();
  scrollToElement(captionsPanel, 'start');
}

function closeCaptionsPanel() {
  captionsOpen = false;
  captionsPanel.hidden = true;
}

function toggleCaptionsPanel() {
  if (captionsOpen) closeCaptionsPanel();
  else openCaptionsPanel();
}

function showCaptionError(message) {
  captionError.textContent = message;
  captionError.hidden = false;
}

function setCaptionProgress(percent, text) {
  const value = Math.min(100, Math.max(0, Math.round(percent)));
  captionProgressBar.style.width = value + '%';
  captionProgressText.textContent = value + '%';
  if (text !== undefined) captionStatus.textContent = text;
}

// Draw the panel from the project.
function renderCaptionsPanel() {
  const captions = project.getCaptions();
  const style = captions.style;
  const hasCues = captions.cues.length > 0;

  translateBtn.setAttribute('aria-pressed', translateToEnglish ? 'true' : 'false');
  captionTinyNote.hidden = captionModel.value !== 'tiny';

  captionListWrap.hidden = !hasCues;
  if (captionsEmpty) captionsEmpty.hidden = hasCues;
  captionStyleWrap.hidden = !hasCues;
  removeCaptionsBtn.hidden = !hasCues;

  captionStale.hidden = !(hasCues && captions.signature !== project.currentSignature());

  captionFont.value = style.family;
  captionColor.value = style.color;
  captionSize.value = String(style.size);
  captionSizeOut.textContent = String(style.size);
  captionY.value = String(Math.round(style.y * 100));
  captionYOut.textContent = style.y.toFixed(2);
  captionBoldBtn.setAttribute('aria-pressed', style.bold ? 'true' : 'false');
  captionItalicBtn.setAttribute('aria-pressed', style.italic ? 'true' : 'false');
  captionOutlineBtn.setAttribute('aria-pressed', style.outline ? 'true' : 'false');
  captionBoxBtn.setAttribute('aria-pressed', style.box ? 'true' : 'false');

  if (hasCues) renderCueList(captions.cues);
}

let translateToEnglish = false;

// The cue rows. Rebuilt only when the set of cues changes, so typing is safe.
function renderCueList(cues) {
  const ids = cues.map((cue) => cue.id).join(',');
  const sameRows = ids === renderedCueIds && cueList.children.length === cues.length;

  if (sameRows) {
    cues.forEach((cue, index) => {
      const row = cueList.children[index];
      const input = row && row.querySelector('.cue-text');
      if (input && document.activeElement !== input) input.value = cue.text;
      const time = row && row.querySelector('.cue-time');
      if (time) time.textContent = formatSeconds(cue.start);
    });
    return;
  }

  renderedCueIds = ids;
  cueList.replaceChildren();

  for (const cue of cues) {
    const row = document.createElement('li');
    row.className = 'cue-row';
    row.dataset.cueId = cue.id;

    const time = document.createElement('button');
    time.type = 'button';
    time.className = 'cue-time';
    time.textContent = formatSeconds(cue.start);
    time.addEventListener('click', () => seekTo(cue.start));

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cue-text';
    input.value = cue.text;
    input.addEventListener('focus', () => project.beginUndoGroup());
    input.addEventListener('input', () => {
      project.updateCue(cue.id, { text: input.value });
      applyCanvasShape();
  refreshLutRow();
  if (scopesOpen) updateScopes();
  timeline.render(selectedId, selectedOverlayId);
      player.refresh();
    });
    input.addEventListener('blur', () => project.endUndoGroup());

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'cue-delete';
    remove.textContent = 'Delete';
    remove.addEventListener('click', () => {
      project.deleteCue(cue.id);
      renderedCueIds = '';
      refreshAll();
      player.refresh();
    });

    row.append(time, input, remove);
    cueList.append(row);
  }
}

// Reads every clip's audio once and lays it on the timeline.
async function buildTimelineAudio() {
  const segments = project.getSegments();
  const sources = project.getSources();
  const used = new Set(segments.map((segment) => segment.sourceId));
  const byId = {};
  let silent = 0;

  let done = 0;
  for (const source of sources) {
    if (!used.has(source.id)) continue;
    done++;
    setCaptionProgress((done / Math.max(used.size + 1, 1)) * 40, 'Reading the audio of ' + (source.file ? source.file.name : 'a clip') + '...');
    try {
      const buffer = await source.file.arrayBuffer();
      const samples = await decodeSourceToMono(buffer, SAMPLE_RATE);
      if (samples) byId[source.id] = samples;
      else silent++;
    } catch (err) {
      silent++; // no audio track, or a codec the browser cannot read
    }
  }

  const samples = buildTimelineSamples(segments, byId, SAMPLE_RATE);
  return { samples, silent };
}

function stopCaptionWorker() {
  if (captionWorker) {
    captionWorker.terminate();
    captionWorker = null;
  }
  generating = false;
  aiPanel.setLocked(false);
  cancelCaptionsBtn.hidden = true;
  captionProgress.hidden = true;
  updateButtons();
}

function cancelCaptions() {
  stopCaptionWorker();
  captionStatus.textContent = 'Cancelled.';
  renderCaptionsPanel();
}

async function generateCaptions() {
  if (generating || exporting) return;

  const segments = project.getSegments();
  if (!segments.length) {
    showCaptionError('Add a clip first.');
    return;
  }

  captionError.hidden = true;
  generating = true;
  aiPanel.setLocked(true, true);
  cancelCaptionsBtn.hidden = false;
  captionProgress.hidden = false;
  setCaptionProgress(0, 'Getting ready...');
  updateButtons();

  try {
    // Memory care: say so before a long job.
    const total = project.totalDuration();
    const bigFile = project.getSources().some((source) => source.file && source.file.size > 150 * 1024 * 1024);
    if (total > 180 || bigFile) {
      const reason = total > 180 ? 'This video is longer than 3 minutes.' : 'One clip is larger than 150 MB.';
      const ok = await showDialog({
        title: 'This may be slow',
        message: reason + ' Captions can take a long time and use a lot of memory. Continue?',
        confirmLabel: 'Continue',
      });
      if (!ok) {
        stopCaptionWorker();
        return;
      }
    }

    const { samples, silent } = await buildTimelineAudio();
    if (!generating) return; // cancelled while reading

    if (silent) {
      captionStatus.textContent = silent + ' clip had no readable audio and was treated as silence.';
    }

    setCaptionProgress(45, 'Starting the speech model...');

    captionWorker = new Worker('./js/captionWorker.js', { type: 'module' });

    const worker = captionWorker;
    worker.onmessage = (event) => {
      const msg = event.data || {};
      if (worker !== captionWorker) return;

      if (msg.type === 'progress') {
        if (msg.phase === 'download') {
          const percent = 40 + (msg.progress || 0) * 0.4;
          const mb = msg.total ? Math.round(msg.loaded / 1048576) + ' of ' + Math.round(msg.total / 1048576) + ' MB' : '';
          setCaptionProgress(percent, 'Downloading the model... ' + mb);
        } else if (msg.phase === 'transcribe') {
          setCaptionProgress(80 + (msg.progress || 0) * 0.2, 'Listening... ' + formatSeconds(msg.seconds || 0));
        }
        return;
      }

      if (msg.type === 'status') {
        captionStatus.textContent = msg.text;
        return;
      }

      if (msg.type === 'ready') {
        setCaptionProgress(80, 'Listening...');
        worker.postMessage({
          type: 'run',
          audio: samples,
          sampleRate: SAMPLE_RATE,
          language: captionLanguage.value === 'auto' ? null : captionLanguage.value,
          task: translateToEnglish ? 'translate' : 'transcribe',
        }, [samples.buffer]);
        return;
      }

      if (msg.type === 'result') {
        const words = msg.wordLevel
          ? msg.words.map((word) => ({ text: word.text, start: word.start, end: word.end }))
          : chunksToWords(msg.words.map((chunk) => ({ text: chunk.text, timestamp: [chunk.start, chunk.end] })));

        const cues = buildCues(words, { timelineDuration: project.totalDuration() });
        if (!cues.length) {
          stopCaptionWorker();
          showCaptionError('No speech was found in this video.');
          return;
        }

        project.setCaptions(cues, project.currentSignature());
        renderedCueIds = '';
        scheduleSave();
        stopCaptionWorker();
        setCaptionProgress(100, 'Done.');
        captionProgress.hidden = true;
        refreshAll();
        player.refresh();
        return;
      }

      if (msg.type === 'error') {
        stopCaptionWorker();
        showCaptionError(msg.message || 'Something went wrong while making captions.');
      }
    };

    worker.onerror = () => {
      stopCaptionWorker();
      showCaptionError('The speech model could not start. Check your connection and try again.');
    };

    worker.postMessage({
      type: 'load',
      model: CAPTION_MODELS[captionModel.value] || CAPTION_MODELS.tiny,
      device: navigator.gpu ? 'webgpu' : 'wasm',
    });
  } catch (err) {
    stopCaptionWorker();
    showCaptionError('Could not read the audio from your clips.');
  }
}

previewQuality.addEventListener('change', () => {
  previewScale = Number(previewQuality.value) || 1;
  applyCanvasShape();
  player.refresh();
});

zoomInput.addEventListener('input', () => {
  const value = Number(zoomInput.value) || 1;
  timeline.setZoom(value);
  zoomOut.textContent = value + 'x';
});

captionsBtn.addEventListener('click', () => {
  toggleCaptionsPanel();
});

generateCaptionsBtn.addEventListener('click', () => {
  generateCaptions();
});

cancelCaptionsBtn.addEventListener('click', () => {
  cancelCaptions();
});

translateBtn.addEventListener('click', () => {
  translateToEnglish = !translateToEnglish;
  renderCaptionsPanel();
});

captionModel.addEventListener('change', () => renderCaptionsPanel());
captionLanguage.addEventListener('change', () => renderCaptionsPanel());

captionFont.addEventListener('change', () => {
  project.updateCaptionStyle({ family: captionFont.value });
  renderCaptionsPanel();
  player.refresh();
});

captionColor.addEventListener('input', () => {
  project.beginUndoGroup();
  project.updateCaptionStyle({ color: captionColor.value });
  renderCaptionsPanel();
  player.refresh();
});

captionColor.addEventListener('change', () => project.endUndoGroup());

captionSwatches.addEventListener('click', (event) => {
  const button = event.target.closest('.swatch');
  if (!button) return;
  project.updateCaptionStyle({ color: button.dataset.color });
  renderCaptionsPanel();
  player.refresh();
});

captionSize.addEventListener('input', () => {
  project.beginUndoGroup();
  project.updateCaptionStyle({ size: Number(captionSize.value) });
  renderCaptionsPanel();
  player.refresh();
});

captionSize.addEventListener('change', () => project.endUndoGroup());

captionY.addEventListener('input', () => {
  project.beginUndoGroup();
  project.updateCaptionStyle({ y: Number(captionY.value) / 100 });
  renderCaptionsPanel();
  player.refresh();
});

captionY.addEventListener('change', () => project.endUndoGroup());

function toggleCaptionStyle(key, button) {
  const style = project.getCaptions().style;
  project.updateCaptionStyle({ [key]: !style[key] });
  renderCaptionsPanel();
  player.refresh();
}

captionBoldBtn.addEventListener('click', () => toggleCaptionStyle('bold', captionBoldBtn));
captionItalicBtn.addEventListener('click', () => toggleCaptionStyle('italic', captionItalicBtn));
captionOutlineBtn.addEventListener('click', () => toggleCaptionStyle('outline', captionOutlineBtn));
captionBoxBtn.addEventListener('click', () => toggleCaptionStyle('box', captionBoxBtn));

presetClassic.addEventListener('click', () => {
  project.updateCaptionStyle({ color: '#ffffff', outline: true, box: false, bold: true });
  renderCaptionsPanel();
  player.refresh();
});

presetBoxed.addEventListener('click', () => {
  project.updateCaptionStyle({ color: '#ffffff', box: true, outline: false, bold: true });
  renderCaptionsPanel();
  player.refresh();
});

presetHighlight.addEventListener('click', () => {
  project.updateCaptionStyle({ color: '#ffd60a', bold: true, outline: true, box: false });
  renderCaptionsPanel();
  player.refresh();
});

removeCaptionsBtn.addEventListener('click', async () => {
  if (!project.getCaptions().cues.length) return;

  const ok = await showDialog({
    title: 'Remove all captions?',
    message: 'Every caption cue will be deleted.',
    confirmLabel: 'Remove',
    danger: true,
  });
  if (!ok) return;

  project.clearCaptions();
  renderedCueIds = '';
  refreshAll();
  player.refresh();
});

// --- AI Edit panel -----------------------------------------------------

const aiPanel = createAiPanel({
  project,
  actions: {
    toast: (text) => showToast(text),
    confirm: (options) => showDialog(options),
    afterApply: () => {
      selectedId = null;
      selectedOverlayId = null;
      playheadT = 0;
      refreshAll();
      player.seek(0);
      showTime(0, true);
      player.refresh();
      scheduleSave();
    },
    scroll: (element) => scrollToElement(element, 'start'),
    videoFor: (sourceId) => player.getVideoFor(sourceId),
    player: () => player,
    // The frame the playhead is on, for the looks strip.
    currentFrame: () => {
      const frame = evaluateFrame(project, playheadT);
      if (!frame.item) return null;
      return { time: playheadT, aspect: frame.canvas.width / frame.canvas.height };
    },
    // One look on one small canvas.
    drawLook: async (target, name, strength) => {
      const frame = evaluateFrame(project, playheadT);
      if (!frame.item) return;
      const video = player.getVideoFor(frame.item.sourceId);
      const grade = { ...(frame.item.grade || {}), look: { name, strength } };
      const ctx = target.getContext('2d');
      renderFrame(ctx, { ...frame, item: { ...frame.item, grade } }, target.width, target.height, video);
    },
  },
});

// --- export ------------------------------------------------------------

// The short side decides the size; the shape comes from the project.
const QUALITY = {
  high: { short: 1080, bitrate: 10000000 },
  light: { short: 720, bitrate: 5000000 },
};

// Export size for the chosen quality and the canvas shape.
function exportSize() {
  const chosen = quality === 'light' ? QUALITY.light : QUALITY.high;
  const aspect = project.getCanvas().aspect;
  const base = canvasSize(aspect);
  const scale = chosen.short / Math.min(base.width, base.height);
  return {
    width: Math.round(base.width * scale / 2) * 2,
    height: Math.round(base.height * scale / 2) * 2,
    bitrate: chosen.bitrate,
  };
}

// Before an export, say plainly if the phone cannot keep up, and offer Light.
function checkExportSpeed() {
  if (!exportSlowWarn) return;
  const stats = player.stats();
  const hasEffects = project.getSegments().some((segment) => {
    const grade = segment.grade && Object.keys(segment.grade).length > 0;
    return grade || (Array.isArray(segment.effects) && segment.effects.length > 0);
  });

  if (!hasEffects || stats.samples < 10 || stats.fps >= 20) {
    exportSlowWarn.hidden = true;
    return;
  }

  exportSlowWarn.hidden = false;
  exportSlowWarn.textContent = 'This edit has colour work and effects. The preview runs at about '
    + stats.fps + ' frames a second, so the saved video may look choppy. Light quality is smoother.';
  if (quality === 'high') {
    const switchButton = document.createElement('button');
    switchButton.type = 'button';
    switchButton.className = 'btn small';
    switchButton.textContent = 'Use Light quality';
    switchButton.addEventListener('click', () => {
      quality = 'light';
      if (qualityLight) qualityLight.setAttribute('aria-pressed', 'true');
      if (qualityHigh) qualityHigh.setAttribute('aria-pressed', 'false');
      updateExportEstimate();
      exportSlowWarn.hidden = true;
      showToast('Light quality chosen.');
    });
    exportSlowWarn.append(' ');
    exportSlowWarn.append(switchButton);
  }
}

function showExportSection(which) {
  exportSetup.hidden = which !== 'setup';
  exportRunning.hidden = which !== 'running';
  exportDone.hidden = which !== 'done';
}

function releaseBlobUrl() {
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = null;
  saveLink.removeAttribute('href');
}

// Rough file size for both qualities, so the choice is informed.
function updateExportEstimate() {
  const total = project.totalDuration();
  const high = estimateBytes(QUALITY.high.bitrate, total);
  const light = estimateBytes(QUALITY.light.bitrate, total);
  exportEstimate.textContent = 'About ' + formatBytes(high) + ' (High) or '
    + formatBytes(light) + ' (Light).';
  const chosen = quality === 'light' ? light : high;
  exportBigWarn.hidden = chosen <= 300 * 1024 * 1024;
  // Nothing to say about the shape unless it is unusual.
  exportEstimate.textContent += ' Shape: ' + project.getCanvas().aspect + '.';
}

function openExportPanel() {
  exportPanel.hidden = false;
  exportError.hidden = true;
  showExportSection('setup');
  checkExportSpeed();

  const total = project.totalDuration();
  exportLongWarn.hidden = !(total > 180);
  updateExportEstimate();

  const hasClips = project.getSegments().length > 0;
  exportEmpty.hidden = hasClips;
  startExportBtn.disabled = !hasClips;

  // A tap here also unlocks audio, so the recording can carry sound.
  player.resumeAudio();

  scrollToElement(exportPanel, 'center');
}

function closeExportPanel() {
  exportPanel.hidden = true;
  exportError.hidden = true;
  releaseBlobUrl();
  lastFile = null;
  showExportSection('setup');
}

function updateProgress(percent, time) {
  const value = Math.min(100, Math.max(0, Math.round(percent)));
  progressBar.style.width = value + '%';
  progressText.textContent = value + '%';
  if (typeof time === 'number') {
    exportTimeLine.textContent = exportProgressText(time, project.totalDuration());
  }
}

function showExportError(message) {
  closeDialog(); // if the Stop question is open, close it so the message is seen
  exporting = false;
  aiPanel.setLocked(false);
  updateButtons();
  exportRunning.hidden = true;
  exportSetup.hidden = true;
  exportDone.hidden = true;
  exportError.textContent = message;
  exportError.hidden = false;
  exportRetryBtn.hidden = false;
}

function showExportResult(result) {
  closeDialog(); // if the Stop question is open, close it so the result is seen
  exporting = false;
  aiPanel.setLocked(false);
  updateButtons();
  releaseBlobUrl();

  const extension = result.extension || 'webm';
  const name = makeFileName(new Date(), extension);

  blobUrl = URL.createObjectURL(result.blob);
  saveLink.href = blobUrl;
  saveLink.download = name;
  saveLink.textContent = 'Save video';

  lastFile = new File([result.blob], name, { type: result.mimeType });

  exportInfo.textContent = formatLabel(result.mimeType)
    + ' \u00b7 ' + formatBytes(result.blob.size)
    + ' \u00b7 ' + formatDurationText(result.duration)
    + ' \u00b7 ' + result.width + 'x' + result.height;

  exportWebmNote.hidden = formatLabel(result.mimeType) !== 'WebM';

  // Sharing only when the browser says it can share this file.
  let canShare = false;
  try {
    canShare = !!(navigator.canShare && navigator.canShare({ files: [lastFile] }));
  } catch (err) {
    canShare = false;
  }
  shareBtn.hidden = !canShare;

  showExportSection('done');
  scrollToElement(exportPanel, 'center');
  scheduleSave();
}

exportBtn.addEventListener('click', () => {
  if (!project.getSegments().length) {
    showToast('Add a clip first.');
    return;
  }
  openExportPanel();
});

closeExportBtn.addEventListener('click', () => {
  closeExportPanel();
});

qualityHigh.addEventListener('click', () => {
  quality = 'high';
  qualityHigh.setAttribute('aria-pressed', 'true');
  qualityLight.setAttribute('aria-pressed', 'false');
  updateExportEstimate();
});

qualityLight.addEventListener('click', () => {
  quality = 'light';
  qualityHigh.setAttribute('aria-pressed', 'false');
  qualityLight.setAttribute('aria-pressed', 'true');
  updateExportEstimate();
});

startExportBtn.addEventListener('click', () => {
  if (exporting) return;
  if (!project.getSegments().length) {
    showExportError('Add a clip first, then export.');
    return;
  }

  // The dashed selection box must never be part of the recording.
  selectedOverlayId = null;
  canvas.classList.remove('can-drag');
  player.setSelectedOverlay(null);
  renderPanel();
  timeline.render(selectedId, null);

  exporting = true;
  aiPanel.setLocked(true);
  updateButtons();

  exportError.hidden = true;
  exportRetryBtn.hidden = true;
  showExportSection('running');
  updateProgress(0);

  const settings = exportSize();
  exporter.start(settings);
});

cancelExportBtn.addEventListener('click', async () => {
  const stop = await showDialog({
    title: 'Stop export?',
    message: 'The recording will be thrown away and nothing will be saved.',
    confirmLabel: 'Stop',
    cancelLabel: 'Keep going',
    danger: true,
  });
  if (!stop) return;

  // The export may have finished or failed while the question was open.
  // Never touch a finished file.
  if (!exporting) return;

  exporter.cancel();
  releaseBlobUrl();   // free the old file as well
  lastFile = null;
  progressBar.style.width = '0%';
  progressText.textContent = '0%';
  exportTimeLine.textContent = '';
});

exportRetryBtn.addEventListener('click', () => {
  exportError.hidden = true;
  exportRetryBtn.hidden = true;
  showExportSection('setup');
  updateExportEstimate();
  scrollToElement(exportPanel, 'center');
});

exportAgainBtn.addEventListener('click', () => {
  releaseBlobUrl();
  lastFile = null;
  showExportSection('setup');
  startExportBtn.click();
});

shareBtn.addEventListener('click', () => {
  if (!lastFile || !navigator.share) return;
  navigator.share({ files: [lastFile], title: 'Shorts Editor video' }).catch(() => {
    // The user closed the share sheet: nothing to report.
  });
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
updateStorageLine();
runDeviceCheck(deviceList);

// Bring back the project saved on this phone, if there is one.
restoreSavedProject();


// --- autosave and restore ----------------------------------------------

function updateStorageLine() {
  if (!storageLine) return;
  if (!savedBytes && !savedFileIds.size) {
    storageLine.textContent = 'Nothing saved yet. Your work is saved here about a second after each change.';
    return;
  }
  const mb = savedBytes / (1024 * 1024);
  const size = mb >= 0.1 ? mb.toFixed(1) + ' MB' : Math.max(1, Math.round(savedBytes / 1024)) + ' KB';
  storageLine.textContent = 'Saved on this phone: ' + size;
}

// Save one clip or song, but only if it fits with 20% of the free space left.
// A file that is skipped or fails is never tried again this session, so the
// message is shown once and later edits stay quick.
async function saveOneFile(key, blob, name, type) {
  if (skippedFileIds.has(key)) return false;

  const status = await storageStatus();
  if (status.free > 0 && blob.size > status.free * 0.8) {
    lastSaveOk = false;
    skippedFileIds.add(key);
    showToast('This video is too big to save. Your edits are saved, but you will need to add the video again.');
    return false;
  }

  try {
    await saveFileBlob(key, blob, name, type);
    savedBytes += blob.size;
    return true;
  } catch (err) {
    lastSaveOk = false;
    skippedFileIds.add(key); // do not hammer a full or failing store
    if (isQuotaError(err)) showToast('Phone storage is full. The project could not be saved.');
    else showToast('This file could not be saved on this phone.');
    return false;
  }
}

// Called about a second after each change. Only one save runs at a time.
async function saveNow() {
  if (!storageReady || exporting || generating) return;

  // Already saving: remember that another one is needed and leave it alone.
  if (saving) {
    saveAgain = true;
    return;
  }

  saving = true;
  saveAgain = false;
  const generation = saveGeneration;

  try {
    if (!persistAsked) {
      persistAsked = true;
      requestPersistentStorage();
    }

    // 1. Files that are not saved yet. Each one is stored once, by its id.
    for (const source of project.getSources()) {
      if (!source.file || savedFileIds.has(source.id) || skippedFileIds.has(source.id)) continue;
      const done = await saveOneFile(source.id, source.file, source.file.name, source.file.type);
      if (generation !== saveGeneration) return; // the project was deleted meanwhile
      if (done) savedFileIds.add(source.id);
    }

    const audio = project.getAudio();
    if (audio.music && musicFile
      && !savedFileIds.has(audio.music.id)
      && !skippedFileIds.has(audio.music.id)) {
      const done = await saveOneFile(audio.music.id, musicFile, musicFile.name, musicFile.type);
      if (generation !== saveGeneration) return;
      if (done) savedFileIds.add(audio.music.id);
    }

    if (generation !== saveGeneration) return;

    // 2. The project itself: small, saved every time.
    const data = serialiseProject({
      sources: project.getSources(),
      segments: project.getSegments(),
      overlays: project.getOverlays(),
      captions: project.getCaptions(),
      audio,
      luts: project.getLuts().map((lut) => ({ ...lut, data: project.lutByLabel(lut.label).data })),
    storedFiles: [...savedFileIds],
      savedAt: Date.now(),
    });

    // An empty project is not worth keeping: remove the saved copy instead.
    if (isEmptyProject(data)) {
      await deleteSavedProject();
      if (generation !== saveGeneration) return;
      savedFileIds.clear();
      savedBytes = 0;
      updateStorageLine();
      return;
    }

    await saveProjectData(data);
    if (generation !== saveGeneration) return;
    lastSaveOk = true;
    updateStorageLine();
  } catch (err) {
    lastSaveOk = false;
    if (isQuotaError(err)) showToast('Phone storage is full. The project could not be saved.');
  } finally {
    saving = false;
    // An edit arrived while we were saving: do one more pass.
    if (saveAgain) {
      saveAgain = false;
      saveNow();
    }
  }
}

// Clear all / Start new / Delete saved project: stop any save in flight and
// forget what we had tried before, so nothing deleted can come back.
function invalidateSaves() {
  saveGeneration += 1;
  saveAgain = false;
  skippedFileIds.clear();
  lastSaveOk = false;
}

function scheduleSave() {
  if (!storageReady) return;
  if (exporting || generating) return; // never while exporting or listening
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveNow(); }, 1000);
}

// Rebuild everything from the saved data, with fresh object URLs.
async function restoreSavedProject() {
  try {
    await runRestore();
  } catch (err) {
    // A broken saved project must never block the app on every start.
    showToast('The saved project could not be restored.');
    try {
      await deleteSavedProject();
    } catch (deleteError) {
      // nothing more we can do
    }
    savedFileIds.clear();
    savedBytes = 0;
    updateStorageLine();
  } finally {
    storageReady = true;
    updateButtons();
  }
}

async function runRestore() {
  let raw = null;
  try {
    raw = await loadProjectData();
  } catch (err) {
    raw = null;
  }

  const data = deserialiseProject(raw);
  if (!data || isEmptyProject(data)) {
    storageReady = true;
    updateStorageLine();
    updateButtons();
    return;
  }

  const keep = await showDialog({
    title: 'Continue your last project?',
    message: 'A project saved on this phone was found. Continue where you left off, or start new?',
    confirmLabel: 'Continue',
    cancelLabel: 'Start new',
  });

  if (!keep) {
    invalidateSaves();
    await deleteSavedProject();
    savedFileIds.clear();
    savedBytes = 0;
    storageReady = true;
    updateStorageLine();
    updateButtons();
    return;
  }

  const restored = {
    sources: [],
    segments: data.segments,
    overlays: data.overlays,
    captions: data.captions,
    audio: data.audio,
  };

  let missing = 0;

  // Clips: make a fresh object URL from the saved blob.
  for (const source of data.sources) {
    if (!source.hasFile) {
      missing++;
      continue;
    }
    const record = await loadFileBlob(source.id);
    if (!record || !record.blob) {
      missing++;
      continue;
    }
    const file = new File([record.blob], record.name || source.name, { type: record.type || source.type });
    try {
      const prepared = await player.prepareSource(file);
      const entry = {
        id: source.id,
        file,
        url: prepared.url,
        duration: prepared.duration,
        width: prepared.width,
        height: prepared.height,
      };
      player.register(entry, prepared.video);
      restored.sources.push(entry);
      savedFileIds.add(source.id);
      savedBytes += record.blob.size;
    } catch (err) {
      missing++;
    }
  }

  // Music, if it was saved.
  if (data.audio && data.audio.music && data.audio.music.hasFile) {
    const record = await loadFileBlob(data.audio.music.id);
    if (record && record.blob) {
      musicFile = new File([record.blob], record.name || data.audio.music.name, { type: record.type || 'audio/*' });
      const url = URL.createObjectURL(musicFile);
      musicUrls.add(url);
      restored.audio = { ...data.audio, music: { ...data.audio.music, url } };
      savedFileIds.add(data.audio.music.id);
      savedBytes += record.blob.size;
    } else {
      restored.audio = { ...data.audio, music: null };
    }
  }

  project.restoreProject(restored);

  selectedId = null;
  selectedOverlayId = null;
  playheadT = 0;
  canvas.classList.remove('can-drag');
  storageReady = true;
  refreshAll();
  showTime(0, true);
  player.seek(0);

  if (missing) {
    showToast(missing + ' clip could not be restored. Add it again.');
  }
}

deleteSavedBtn.addEventListener('click', async () => {
  const ok = await showDialog({
    title: 'Delete saved project?',
    message: 'The saved copy on this phone will be removed. Your current work stays open on screen.',
    confirmLabel: 'Delete',
    danger: true,
  });
  if (!ok) return;

  invalidateSaves();
  await deleteSavedProject();
  savedFileIds.clear();
  savedBytes = 0;
  updateStorageLine();
  showToast('Saved project deleted.');
});

// --- small helpers -----------------------------------------------------

// A short buzz for actions that change the timeline, where the phone allows it
// and the person has not asked for less motion.
function haptic() {
  if (!('vibrate' in navigator)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    navigator.vibrate(10);
  } catch (err) {
    // some browsers refuse, that is fine
  }
}

function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function scrollToElement(element, block = 'center') {
  if (!element || typeof element.scrollIntoView !== 'function') return;
  element.scrollIntoView({ block, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

// --- LUTs ---------------------------------------------------------------

// The clip the strength slider changes: the selected one, or the first.
function lutTarget() {
  const segments = project.getSegments();
  return segments.find((segment) => segment.id === selectedId) || segments[0] || null;
}

function refreshLutRow() {
  const luts = project.getLuts();
  if (!lutRow) return;
  lutRow.hidden = luts.length === 0;
  if (!luts.length) return;
  const target = lutTarget();
  const grade = target && target.grade ? target.grade : null;
  const strength = grade && grade.lut && grade.lut.strength !== undefined ? grade.lut.strength : 1;
  lutStrength.value = String(Math.round(strength * 100));
  lutStrengthOut.textContent = Math.round(strength * 100) + '%';
  lutName.textContent = luts.map((lut) => lut.label + ': ' + lut.name).join(' · ');
}

if (addLutBtn && lutFileInput) {
  addLutBtn.addEventListener('click', () => lutFileInput.click());
  lutFileInput.addEventListener('change', async () => {
    const file = lutFileInput.files && lutFileInput.files[0];
    lutFileInput.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseCube(text);
      if (!parsed.ok) {
        showToast(parsed.error);
        return;
      }
      const added = project.addLut({ name: file.name, size: parsed.lut.size, data: parsed.lut.data });
      if (!added) {
        showToast('You can add up to 3 LUTs.');
        return;
      }
      refreshLutRow();
      scheduleSave();
      showToast('Added ' + added.label + '. Use it in a script as "lut": {"source": "' + added.label + '"}');
    } catch (err) {
      showToast('That file could not be read.');
    }
  });
}

if (lutStrength) {
  lutStrength.addEventListener('input', () => {
    const target = lutTarget();
    if (!target || !target.grade || !target.grade.lut) {
      lutStrengthOut.textContent = lutStrength.value + '%';
      return;
    }
    project.beginUndoGroup();
    project.updateSegment(target.id, {
      grade: { ...target.grade, lut: { ...target.grade.lut, strength: Number(lutStrength.value) / 100 } },
    });
    lutStrengthOut.textContent = lutStrength.value + '%';
    player.refresh();
    if (scopesOpen) updateScopes();
  });
  lutStrength.addEventListener('change', () => {
    project.endUndoGroup();
    scheduleSave();
  });
}

// --- compare and split (preview only) ------------------------------------

let splitOn = false;
let splitAt = 0.5;
let divider = null;

function applyCompare() {
  if (splitOn) player.setCompare({ split: splitAt });
  else player.setCompare(null);
  if (divider) {
    divider.hidden = !splitOn;
    divider.style.left = (splitAt * 100) + '%';
  }
}

function ensureDivider() {
  if (divider || !canvas || !canvas.parentElement) return;
  divider = document.createElement('div');
  divider.className = 'compare-divider';
  divider.hidden = true;
  canvas.parentElement.append(divider);

  let dragging = false;
  const move = (event) => {
    if (!dragging) return;
    const rect = canvas.getBoundingClientRect();
    splitAt = Math.max(0.05, Math.min(0.95, (event.clientX - rect.left) / rect.width));
    applyCompare();
  };
  const stop = () => { dragging = false; };

  canvas.parentElement.addEventListener('pointerdown', (event) => {
    if (!splitOn) return;
    dragging = true;
    move(event);
  });
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);
}

if (compareBtn) {
  const showOriginal = () => { player.setCompare('original'); };
  const showGraded = () => { applyCompare(); };
  compareBtn.addEventListener('pointerdown', showOriginal);
  compareBtn.addEventListener('pointerup', showGraded);
  compareBtn.addEventListener('pointerleave', showGraded);
  compareBtn.addEventListener('pointercancel', showGraded);
  // A tap on a keyboard or a screen reader should still work.
  compareBtn.addEventListener('click', () => {});
}

if (compareSplitBtn) {
  compareSplitBtn.addEventListener('click', () => {
    splitOn = !splitOn;
    compareSplitBtn.setAttribute('aria-pressed', splitOn ? 'true' : 'false');
    ensureDivider();
    applyCompare();
  });
}

// --- scopes -------------------------------------------------------------

// Reads the picture on screen and draws the histograms.
function updateScopes() {
  if (!scopesOpen || !scopeCanvas) return;
  const width = 120;
  const height = 214;
  const scratch = document.createElement('canvas');
  scratch.width = width;
  scratch.height = height;
  const sctx = scratch.getContext('2d');
  sctx.drawImage(canvas, 0, 0, width, height);
  const image = sctx.getImageData(0, 0, width, height);

  const red = new Array(256).fill(0);
  const green = new Array(256).fill(0);
  const blue = new Array(256).fill(0);
  const luma = new Array(256).fill(0);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    red[data[i]]++;
    green[data[i + 1]]++;
    blue[data[i + 2]]++;
    luma[Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])]++;
  }

  lastScopeStats = frameStats(data, width, height, 1);

  const ctx = scopeCanvas.getContext('2d');
  const w = scopeCanvas.width;
  const h = scopeCanvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0b0b0f';
  ctx.fillRect(0, 0, w, h);

  // Three histograms side by side, each in its own colour.
  const peak = Math.max(1, ...red, ...green, ...blue);
  const panelWidth = w / 3;
  const draw = (bins, colour, offset) => {
    ctx.beginPath();
    ctx.moveTo(offset, h);
    for (let i = 0; i < 256; i++) {
      const x = offset + (i / 255) * panelWidth;
      const y = h - (bins[i] / peak) * (h - 12);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(offset + panelWidth, h);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  };
  draw(red, 'rgba(255,90,95,0.55)', 0);
  draw(green, 'rgba(53,199,89,0.5)', panelWidth);
  draw(blue, 'rgba(80,140,255,0.5)', panelWidth * 2);

  // A luma curve over the top, so the shape is easy to read.
  const lumaPeak = Math.max(1, ...luma);
  ctx.beginPath();
  for (let i = 0; i < 256; i++) {
    const x = (i / 255) * w;
    const y = h - (luma[i] / lumaPeak) * (h - 12);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#f2f2f5';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (scopeReadout && lastScopeStats) {
    const stats = lastScopeStats;
    const cast = stats.cast.warmCool > 0.08 ? 'slightly warm'
      : stats.cast.warmCool < -0.08 ? 'slightly cool'
        : stats.cast.greenMagenta < -0.08 ? 'slightly green'
          : stats.cast.greenMagenta > 0.08 ? 'slightly magenta' : 'neutral';
    scopeReadout.textContent = 'Brightness ' + stats.meanLuma.toFixed(2)
      + ', blacks clipped ' + Math.round(stats.clippedBlack * 100) + '%, whites clipped '
      + Math.round(stats.clippedWhite * 100) + '%, cast: ' + cast + '.'
      + ' (' + diagnose(stats).join(', ') + ')';
  }
}

function toggleScopes() {
  scopesOpen = !scopesOpen;
  if (scopesPanel) scopesPanel.hidden = !scopesOpen;
  if (scopesOpen) {
    updateScopes();
    if (!scopesTimer) scopesTimer = setInterval(() => { if (player.isPlaying()) updateScopes(); }, 100);
  }
}

if (scopesBtn) scopesBtn.addEventListener('click', toggleScopes);
if (scopeCopyBtn) {
  scopeCopyBtn.addEventListener('click', async () => {
    if (!lastScopeStats) return;
    const stats = lastScopeStats;
    const text = 'Current frame: brightness ' + stats.meanLuma + ', p2 ' + stats.p2 + ', p50 ' + stats.p50
      + ', p98 ' + stats.p98 + ', contrast ' + stats.contrast
      + ', blacks clipped ' + Math.round(stats.clippedBlack * 100) + '%'
      + ', whites clipped ' + Math.round(stats.clippedWhite * 100) + '%'
      + ', saturation ' + stats.meanSaturation
      + ', cast warmCool ' + stats.cast.warmCool + ' greenMagenta ' + stats.cast.greenMagenta
      + ', skin ' + Math.round(stats.skinShare * 100) + '%'
      + '. Diagnosis: ' + diagnose(stats).join(', ') + '.';
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied the readout.');
    } catch (err) {
      showToast('Could not copy. Select the text and copy it by hand.');
    }
  });
}

if (scopeSaveBtn) {
  scopeSaveBtn.addEventListener('click', () => {
    if (!scopeCanvas) return;
    scopeCanvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'scopes.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      showToast('Scopes picture saved.');
    }, 'image/png');
  });
}

// --- performance monitor -----------------------------------------------

// While playing, watch the real frame rate. If effects are on and the preview
// is slow, drop the preview quality once and say so.
function startPerfMonitor() {
  if (perfTimer) return;
  perfTimer = setInterval(() => {
    if (!player.isPlaying()) return;
    const stats = player.stats();
    if (stats.samples < 20) return;

    const hasEffects = project.getSegments().some((segment) => {
      const grade = segment.grade && Object.keys(segment.grade).length > 0;
      return grade || (Array.isArray(segment.effects) && segment.effects.length > 0);
    });
    if (!hasEffects) return;

    if (stats.fps > 0 && stats.fps < 15 && previewScale > 0.5) {
      previewScale = 0.5;
      if (previewQuality) previewQuality.value = '0.5';
      applyCanvasShape();
      player.resetStats();
      if (!slowHintShown) {
        slowHintShown = true;
        showToast('Effects are heavy on this phone. Preview quality was lowered.');
      }
    }
  }, 1000);
}

// --- global error handlers ---------------------------------------------

// One calm toast, at most once every 10 seconds, and never during an export
// (the export panel already says what happened).
function onUnexpectedError(event) {
  const detail = event && (event.error || event.reason || event.message);
  console.error('Unexpected error:', detail);

  if (exporting) return;
  const now = Date.now();
  if (now - lastGlobalToastAt < 10000) return;
  lastGlobalToastAt = now;
  showToast(lastSaveOk
    ? 'Something went wrong. Your project is saved.'
    : 'Something went wrong.');
}

window.addEventListener('error', onUnexpectedError);
window.addEventListener('unhandledrejection', onUnexpectedError);

startPerfMonitor();

// A small hook used by the browser tests to compare the preview and the
// export drawing paths. It exposes nothing that is not already on the page.
window.__shortsEditorTest = {
  get project() { return project; },
  get player() { return player; },
  get preview() { return canvas; },
};

// --- offline banner ----------------------------------------------------

const appBanner = $('appBanner');
const appBannerText = $('appBannerText');
const appBannerAction = $('appBannerAction');
const appBannerClose = $('appBannerClose');

let bannerAction = null;

function hideBanner() {
  appBanner.hidden = true;
  bannerAction = null;
}

// Show the bottom banner. `action` is optional: a label and what to do.
function showBanner(message, actionLabel, action, closable = true) {
  appBannerText.textContent = message;
  appBannerAction.textContent = actionLabel || 'OK';
  appBannerAction.hidden = !actionLabel;
  appBannerClose.hidden = !closable;
  bannerAction = action || null;
  appBanner.hidden = false;
}

appBannerAction.addEventListener('click', () => {
  const action = bannerAction;
  hideBanner();
  if (action) action();
});

appBannerClose.addEventListener('click', () => {
  hideBanner();
});

// --- service worker ----------------------------------------------------

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js');

      // An update that is already waiting for us.
      if (registration.waiting && navigator.serviceWorker.controller) {
        showUpdateBanner();
      }

      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state !== 'installed') return;
          if (navigator.serviceWorker.controller) {
            // A new version replaced an old one: offer to reload.
            showUpdateBanner();
          } else {
            // First install: the app opens without a connection.
            showBanner('App ready. It opens without internet.', 'OK', null);
          }
        });
      });
    } catch (err) {
      console.warn('Service worker did not register:', err);
    }
  });
}

function showUpdateBanner() {
  showBanner('Update available.', 'Reload', () => {
    window.location.reload();
  });
}
