// main.js - wires the page to the maths and the drawing.
// Everything drawn is a function of (params, time), so a scrub and an export
// give the same picture.

import { DEFAULT_PARAMS, normaliseParams, evaluatePose, validateParams } from './rig.js';
import { drawScene } from './scene.js';
import { drawCharacter, LOGICAL_W, LOGICAL_H } from './draw.js';
import { planToScene, demoPlan } from './production-bridge.js';

// The frame is widescreen. The character keeps its own 360x640 drawing space
// and is placed inside the frame, so its proportions never change.
const STAGE_W = 1280;
const STAGE_H = 720;
const STAGE_X = STAGE_W / 2 - LOGICAL_W / 2;   // centre the character space
const STAGE_Y = (STAGE_H - LOGICAL_H) / 2;

// The last frame the renderer actually drew, kept for tests. A defensive copy
// is returned, so nothing outside can change the renderer's own state.
let lastFrame = null;
let blendOverride = null;

// Which body state a pose asks for in the character preview.
const POSE_TO_STATE_PREVIEW = {
  walking: 'walking', running: 'running', sitting: 'sitting', sitting_floor: 'sitting',
  standing_up: 'standing_up', turning: 'turning',
};
import { cameraAt, driftKeys } from './scene.js';
import { buildSwatches, setToggle, selectOne, setStatus, setTimeLabel, HAIR_COLOURS, EYE_COLOURS } from './ui.js';
import { exportSize, runExport, describeFormats, createExportLock, estimateExportBytes, frameCount } from './recorder.js';
import { createClock } from './clock.js';
import { parseStory } from './story-parser.js';
import { createRegistry } from './character-registry.js';
import { parseCharacterPrompt } from './character-prompt-parser.js';
import { EXPRESSIONS, expressionLabel, applyExpression } from './expression-system.js';
import { paramsFromCharacter, drawDesign, designLimitations } from './character-design.js';
import { planMappings, applyMappings, validateSceneReferences, serialiseMappings, resolveCharacters, withoutMissing } from './character-bridge.js';
import { POSES, poseIds, getPose, isPose, poseLimitations } from './pose-system.js';
import { stateAt, drawStateAt, addKeyframe, removeKeyframe, sortKeys, sceneLimitations } from './animation-engine.js';
import { PRESETS, getPreset, presetIds, presetFor, resolveBackground, describeBackground } from './background-system.js';
import {
  blankStoryboard, fromScreenplay, addScene, deleteScene, duplicateScene, moveScene,
  updateScene, setDuration, setTransition, addDialogue, removeDialogue,
  sceneAt, totalDuration, fadeAt, validateStoryboard, storyboardLimitations,
} from './storyboard-system.js';
import { openProjectDb, createProjectStore, debounce } from './project-store.js';
import { direct, describeDirection } from './director.js';
import { parseSpecText, specToScreenplay } from './anime-spec.js';
import { GABBAR, DRAWN_PARTS, NOT_DRAWN_PARTS, LOOK_VERSION } from './character-look.js';
import { STAGES, createProgress, createSubmitGuard, checkStoryInput } from './ui-state.js';
import { composition } from './composition.js';
import { validateBlend, snapshotFrame, frameSummary, chooseBlendPath } from './test-hooks.js';
import { planLayers, drawLayerGroup } from './depth-system.js';
// scene.js already exports cameraAt for the A1 drift; this one is the A2.4 camera.
import { SHOTS, getShot, cameraAt as cameraStateAt, keyForShot, cameraTransform, shotLimitations } from './camera-system.js';
import { createAudio } from './audio.js';

const STORE_KEY = 'anime-studio-a1';
const LOOP_SECONDS = 12;

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d', { alpha: false });

const audio = createAudio();

const state = {
  params: { ...DEFAULT_PARAMS },
  background: 'sunset_hills',
  particles: true,
  camera: true,
  playing: false,
  time: 0,
  mouth: 0,
};

// requestAnimationFrame draws; the audio clock says what time it is.
const clock = createClock({
  loop: LOOP_SECONDS,
  getAudioTime: () => audio.audioTime(),
  latency: 0,
  onEnded: () => {
    setPlaying(false);
    draw();
    setStatus('The sound has finished.', 'ok');
  },
});

// --- saving -------------------------------------------------------------

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved && saved.params) {
      const check = validateParams(saved.params);
      if (check.ok) state.params = normaliseParams(saved.params);
    }
    if (saved && typeof saved.background === 'string') state.background = saved.background;
    if (saved && typeof saved.particles === 'boolean') state.particles = saved.particles;
    if (saved && typeof saved.camera === 'boolean') state.camera = saved.camera;
  } catch (err) {
    // a phone with no storage still works, it just forgets
  }
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      params: state.params,
      background: state.background,
      particles: state.particles,
      camera: state.camera,
    }));
  } catch (err) {
    // ignore
  }
}

// --- drawing ------------------------------------------------------------

function cameraFor(t) {
  if (!state.camera) return null;
  return cameraAt(driftKeys(state.params.seed, LOOP_SECONDS), t % LOOP_SECONDS);
}

// The whole frame at one time. This is the only place a frame is drawn.
export function renderAt(t, target = ctx) {
  const time = Number(t) || 0;
  const pose = evaluatePose(state.params, time, state.mouth);

  target.save();
  target.fillStyle = '#000000';
  target.fillRect(0, 0, STAGE_W, STAGE_H);

  drawScene(target, {
    background: state.background,
    particles: state.particles ? 'petals' : 'none',
    seed: state.params.seed,
    t: time,
    width: STAGE_W,
    height: STAGE_H,
    camera: cameraFor(time),
  });

  target.save();
  // The character keeps its own space and is placed in the wide frame.
  target.translate(STAGE_X, STAGE_Y);
  drawCharacter(target, pose, state.params);
  target.restore();

  target.restore();
  return pose;
}

function draw() {
  // The mouth follows the sound at exactly the time being drawn.
  state.mouth = audio.hasAudio() ? audio.mouthAtTime(state.time) : 0;
  renderAt(state.time);
  setTimeLabel(state.time);
  updateProgress();
}

function updateProgress() {
  const bar = document.getElementById('progressBar');
  const label = document.getElementById('audioInfo');
  if (!audio.hasAudio()) {
    if (bar) bar.value = '0';
    return;
  }
  const info = audio.info();
  if (bar) bar.value = String(Math.round(clock.progress() * 1000));
  if (label) {
    label.textContent = info.name + ' · ' + info.duration.toFixed(1) + ' s · '
      + (state.playing ? 'playing' : 'paused');
  }
}

// --- the clock ----------------------------------------------------------

let rafHandle = null;
let lastStamp = 0;

function tick(stamp) {
  if (!state.playing) return;
  const delta = lastStamp ? Math.max(0, stamp - lastStamp) : 0;
  lastStamp = stamp;

  // The clock decides the time: the audio clock when there is sound, the frame
  // clock when there is not.
  state.time = clock.tick(delta);

  const scrubber = document.getElementById('scrubber');
  if (scrubber) scrubber.value = String(Math.round(state.time * 1000));
  draw();
  rafHandle = requestAnimationFrame(tick);
}

function setPlaying(on) {
  state.playing = on;
  setToggle(document.getElementById('playBtn'), on, 'Pause', 'Play');

  if (on) {
    clock.seek(state.time);
    clock.play();
    if (audio.hasAudio()) {
      audio.play(state.time, () => { /* handled by the clock's own end test */ });
    }
    lastStamp = 0;
    rafHandle = requestAnimationFrame(tick);
  } else {
    if (rafHandle) {
      cancelAnimationFrame(rafHandle);
      rafHandle = null;
    }
    clock.pause();
    audio.pause();
    state.time = clock.now();
  }
  updateProgress();
}

// --- the controls -------------------------------------------------------

function wire() {
  buildSwatches(document.getElementById('hairSwatches'), HAIR_COLOURS, state.params.hair, (colour) => {
    state.params.hair = colour;
    save();
    draw();
  });
  buildSwatches(document.getElementById('eyeSwatches'), EYE_COLOURS, state.params.eye, (colour) => {
    state.params.eye = colour;
    save();
    draw();
  });

  const hairStyleBtn = document.getElementById('hairStyleBtn');
  if (hairStyleBtn) {
    hairStyleBtn.addEventListener('click', () => {
      state.params.hairStyle = state.params.hairStyle === 'bob' ? 'long' : 'bob';
      setToggle(hairStyleBtn, state.params.hairStyle === 'bob', 'Hair: bob', 'Hair: long');
      save();
      draw();
    });
  }

  const particlesBtn = document.getElementById('particlesBtn');
  if (particlesBtn) {
    particlesBtn.addEventListener('click', () => {
      state.particles = !state.particles;
      setToggle(particlesBtn, state.particles, 'Petals', 'No petals');
      save();
      draw();
    });
  }

  const cameraBtn = document.getElementById('cameraBtn');
  if (cameraBtn) {
    cameraBtn.addEventListener('click', () => {
      state.camera = !state.camera;
      setToggle(cameraBtn, state.camera, 'Camera', 'No camera');
      save();
      draw();
    });
  }

  const backgrounds = [
    { id: 'bgSunset', name: 'sunset_hills' },
    { id: 'bgNight', name: 'night_sky' },
    { id: 'bgPlain', name: 'plain' },
  ];
  for (const entry of backgrounds) {
    const button = document.getElementById(entry.id);
    if (!button) continue;
    button.addEventListener('click', () => {
      state.background = entry.name;
      selectOne(backgrounds.map((item) => document.getElementById(item.id)), button);
      save();
      draw();
    });
  }

  const playBtn = document.getElementById('playBtn');
  if (playBtn) playBtn.addEventListener('click', () => setPlaying(!state.playing));

  const scrubber = document.getElementById('scrubber');
  if (scrubber) {
    scrubber.addEventListener('input', () => {
      if (state.playing) setPlaying(false);
      state.time = clock.seek(Number(scrubber.value) / 1000);
      draw();
    });
  }

  const importBtn = document.getElementById('importBtn');
  const audioFile = document.getElementById('audioFile');
  if (importBtn && audioFile) {
    importBtn.addEventListener('click', () => audioFile.click());
    audioFile.addEventListener('change', async () => {
      const file = audioFile.files && audioFile.files[0];
      audioFile.value = '';
      if (!file) return;
      setStatus('Reading the sound...');
      try {
        const info = await audio.loadFile(file);
        clock.setAudio({ duration: info.duration });
        showWaveform();
        setStatus('Sound loaded: ' + info.duration.toFixed(1) + ' s.', 'ok');
        draw();
      } catch (err) {
        setStatus('That sound could not be read. Try an MP3 or M4A file.', 'bad');
      }
    });
  }

  const recordBtn = document.getElementById('recordBtn');
  let recording = false;
  if (recordBtn) {
    recordBtn.addEventListener('click', async () => {
      if (!recording) {
        try {
          setStatus('Starting the microphone...');
          await audio.startRecording();
          recording = true;
          setToggle(recordBtn, true, 'Stop recording', 'Record voice');
          setStatus('Recording. Speak, then tap Stop recording.', 'ok');
        } catch (err) {
          const message = /denied|NotAllowed/i.test(err && err.message || '')
            ? 'The microphone is blocked. Allow it in Chrome settings, then try again.'
            : /secure/i.test(err && err.message || '')
              ? 'The microphone needs an https page.'
              : 'No microphone was found.';
          setStatus(message, 'bad');
        }
      } else {
        recording = false;
        setToggle(recordBtn, false, 'Stop recording', 'Record voice');
        setStatus('Saving the recording...');
        try {
          const info = await audio.stopRecording();
          clock.setAudio({ duration: info.duration });
          showWaveform();
          setStatus('Your voice is ready: ' + info.duration.toFixed(1) + ' s.', 'ok');
          draw();
        } catch (err) {
          setStatus('The recording could not be read.', 'bad');
        }
      }
    });
  }

  const stopSoundBtn = document.getElementById('stopSoundBtn');
  if (stopSoundBtn) {
    stopSoundBtn.addEventListener('click', () => {
      setPlaying(false);
      audio.stopSource();
      state.time = clock.stop();
      const scrubberEl = document.getElementById('scrubber');
      if (scrubberEl) scrubberEl.value = '0';
      draw();
      setStatus('Stopped.');
    });
  }

  const playStoryBtn = document.getElementById('playStoryBtn');
  if (playStoryBtn) {
    playStoryBtn.addEventListener('click', () => {
      if (!board || !board.scenes.length) {
        setStatus('Make a storyboard first.', 'bad');
        return;
      }
      clock.setAudio({ duration: totalDuration(board) });
      state.time = 0;
      setPlaying(true);
    });
  }

  const boardBtn = document.getElementById('boardBtn');
  if (boardBtn) {
    boardBtn.addEventListener('click', () => {
      if (!board || !board.scenes.length) makeStoryboard();
      else afterBoardChange();
    });
  }

  const sceneTitle = document.getElementById('sceneTitle');
  if (sceneTitle) sceneTitle.addEventListener('change', () => {
    if (!board) return;
    board = updateScene(board, board.scenes[boardScene].id, { title: sceneTitle.value });
    afterBoardChange();
  });
  const sceneDescription = document.getElementById('sceneDescription');
  if (sceneDescription) sceneDescription.addEventListener('change', () => {
    if (!board) return;
    board = updateScene(board, board.scenes[boardScene].id, { description: sceneDescription.value });
    afterBoardChange();
  });
  const sceneDuration = document.getElementById('sceneDuration');
  if (sceneDuration) sceneDuration.addEventListener('change', () => {
    if (!board) return;
    const out = setDuration(board, board.scenes[boardScene].id, sceneDuration.value);
    board = out.storyboard;
    afterBoardChange();
    if (out.warnings.length) setStatus(out.warnings.join(' '), 'bad');
  });
  const sceneTransition = document.getElementById('sceneTransition');
  if (sceneTransition) sceneTransition.addEventListener('change', () => {
    if (!board) return;
    board = setTransition(board, board.scenes[boardScene].id, sceneTransition.value);
    afterBoardChange();
  });
  const sceneBackground = document.getElementById('sceneBackground');
  if (sceneBackground) sceneBackground.addEventListener('change', () => {
    if (!board) return;
    board = updateScene(board, board.scenes[boardScene].id, { backgroundId: sceneBackground.value });
    afterBoardChange();
  });
  const addLineBtn = document.getElementById('addLineBtn');
  if (addLineBtn) addLineBtn.addEventListener('click', () => {
    if (!board) return;
    const scene = board.scenes[boardScene];
    const text = document.getElementById('newLine').value;
    const out = addDialogue(board, scene.id, { text, character: scene.characters[0] || null });
    if (!out.ok) {
      setStatus(out.errors.join(' '), 'bad');
      return;
    }
    board = out.storyboard;
    document.getElementById('newLine').value = '';
    afterBoardChange();
  });

  const exportBtn = document.getElementById('exportBtn');
  if (exportBtn) exportBtn.addEventListener('click', () => { startExport(); });

  const cancelExportBtn = document.getElementById('cancelExportBtn');
  if (cancelExportBtn) {
    cancelExportBtn.addEventListener('click', () => {
      cancelRequested = true;
      setStatus('Stopping the export...');
    });
  }

  const shareBtn = document.getElementById('shareBtn');
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      if (!lastExport || !navigator.share) return;
      try {
        const file = new File([lastExport.blob], 'anime-studio.' + lastExport.extension, { type: lastExport.mime });
        await navigator.share({ files: [file], title: 'Anime Studio' });
      } catch (err) {
        // the user closed the share sheet
      }
    });
  }

  const speedBtn = document.getElementById('speedBtn');
  if (speedBtn) {
    speedBtn.addEventListener('click', () => {
      const size = exportSize('16:9', 'normal');
      const scratch = document.createElement('canvas');
      scratch.width = size.width;
      scratch.height = size.height;
      const sctx = scratch.getContext('2d', { alpha: false });

      const frames = 90;
      const started = performance.now();
      for (let index = 0; index < frames; index++) {
        sctx.save();
        sctx.scale(size.width / LOGICAL_W, size.height / LOGICAL_H);
        renderAt(index / 30, sctx);
        sctx.restore();
      }
      const ms = performance.now() - started;
      const fps = Math.round((frames / ms) * 1000);
      setStatus('Speed test: ' + fps + ' fps, ' + (ms / frames).toFixed(1) + ' ms per frame at '
        + size.width + 'x' + size.height + '. This is this browser on this machine, not your phone.', 'ok');
    });
  }
}

// --- export -------------------------------------------------------------

const exportLock = createExportLock();
let exporting = false;
let cancelRequested = false;
let exportUrl = null;
let lastExport = null;

function setExporting(on) {
  exporting = on;
  const button = document.getElementById('exportBtn');
  const cancel = document.getElementById('cancelExportBtn');
  if (button) {
    button.hidden = on;
    button.disabled = on;
  }
  if (cancel) cancel.hidden = !on;
  const box = document.getElementById('exportBox');
  if (box) box.hidden = !on;
}

function releaseExportUrl() {
  if (exportUrl) {
    URL.revokeObjectURL(exportUrl);
    exportUrl = null;
  }
}

function drawExportFrame(index, target) {
  // The frame is a pure function of the time, so the file matches the preview.
  const time = index / 30;
  if (board && board.scenes.length) {
    storyFrameAt(time, target, {
      mouth: audio.hasAudio() ? audio.mouthAtTime(time) : 0,
      width: target.canvas ? target.canvas.width : LOGICAL_W,
      height: target.canvas ? target.canvas.height : LOGICAL_H,
    });
    return;
  }
  const current = animScenes[0] || null;
  if (current && (current.characters || []).length) {
    renderSceneFrame(current, time, target, {
      mouth: audio.hasAudio() ? audio.mouthAtTime(time) : 0,
      width: target.canvas ? target.canvas.width : LOGICAL_W,
      height: target.canvas ? target.canvas.height : LOGICAL_H,
    });
    return;
  }
  // No story yet: the plain A1 character, exactly as before.
  const pose = evaluatePose(state.params, time, audio.hasAudio() ? audio.mouthAtTime(time) : 0);
  target.save();
  target.fillStyle = '#000000';
  target.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  drawScene(target, {
    background: state.background,
    particles: state.particles ? 'petals' : 'none',
    seed: state.params.seed,
    t: time,
    width: LOGICAL_W,
    height: LOGICAL_H,
    camera: cameraFor(time),
  });
  target.save();
  target.translate(LOGICAL_W / 2, LOGICAL_H * 0.62);
  target.scale(0.86, 0.86);
  target.translate(-LOGICAL_W / 2, -LOGICAL_H * 0.62);
  drawCharacter(target, pose, state.params);
  target.restore();
  target.restore();
}

async function startExport() {
  if (!exportLock.take()) {
    setStatus('An export is already running.', 'bad');
    return;
  }

  const wasPlaying = state.playing;
  const wasTime = state.time;
  if (wasPlaying) setPlaying(false);

  const duration = board && board.scenes.length
    ? totalDuration(board)
    : (audio.hasAudio() ? audio.info().duration : LOOP_SECONDS);
  const quality = 'normal';
  const size = exportSize('16:9', quality);
  const formats = describeFormats((type) => {
    try { return MediaRecorder.isTypeSupported(type); } catch (err) { return false; }
  });

  if (!formats.mime) {
    setStatus('This browser cannot record video, so export is not possible here.', 'bad');
    exportLock.release();
    return;
  }

  const scratch = document.createElement('canvas');
  scratch.width = size.width;
  scratch.height = size.height;
  const sctx = scratch.getContext('2d', { alpha: false });

  // Draw straight onto the export canvas, scaled from the logical 360x640.
  const drawFrame = (index) => {
    sctx.save();
    sctx.scale(size.width / LOGICAL_W, size.height / LOGICAL_H);
    drawExportFrame(index, sctx);
    sctx.restore();
  };

  cancelRequested = false;
  setExporting(true);
  releaseExportUrl();
  const started = Date.now();

  try {
    const result = await runExport({
      canvas: scratch,
      duration,
      quality,
      audioBuffer: audio.bufferForExport ? audio.bufferForExport() : null,
      drawFrame,
      shouldStop: () => cancelRequested,
      onProgress: ({ percent, secondsLeft }) => {
        const bar = document.getElementById('exportBar');
        const text = document.getElementById('exportText');
        if (bar) bar.value = String(percent);
        if (text) {
          text.textContent = 'Exporting ' + percent + '%'
            + (secondsLeft === null || secondsLeft === undefined ? '' : ', about ' + Math.ceil(secondsLeft) + ' s left')
            + '. Keep this screen open.';
        }
      },
    });

    if (result.cancelled) {
      setStatus('Export cancelled. Nothing was saved.');
      return;
    }

    exportUrl = URL.createObjectURL(result.blob);
    lastExport = result;
    const card = document.getElementById('resultCard');
    const text = document.getElementById('resultText');
    const link = document.getElementById('saveLink');
    const share = document.getElementById('shareBtn');
    if (card) card.hidden = false;
    if (text) {
      text.textContent = formats.label + ' · ' + (result.bytes / (1024 * 1024)).toFixed(1) + ' MB · '
        + duration.toFixed(1) + ' s · ' + size.width + 'x' + size.height
        + ' · ' + result.frames + ' frames in ' + result.seconds + ' s.';
    }
    if (link) {
      link.href = exportUrl;
      link.download = 'anime-studio.' + result.extension;
    }
    if (share) {
      share.hidden = !(navigator.share && navigator.canShare);
    }
    setStatus('Export finished. ' + formats.honest, 'ok');
  } catch (err) {
    setStatus('The export failed: ' + (err && err.message ? err.message : 'unknown reason') + '.', 'bad');
  } finally {
    exporting = false;
    cancelRequested = false;
    setExporting(false);
    exportLock.release();
    // Back to how the user left it.
    state.time = wasTime;
    draw();
    if (wasPlaying) setPlaying(true);
  }
}

// --- characters ---------------------------------------------------------

const registry = createRegistry();
let selectedCharacter = null;
let selectedExpression = 'neutral';
let characterDb = null;

// A tiny IndexedDB store, so characters survive a refresh. If it is blocked,
// the page still works for this visit.
// The page opens the database once, through the project store, so the
// character store and the project store can never block each other.
async function openDb() {
  const db = await openProjectDb(window.indexedDB);
  projectStore = createProjectStore(db);
  return db;
}

async function saveCharacters() {
  if (!characterDb) return;
  try {
    const store = characterDb.transaction('characters', 'readwrite').objectStore('characters');
    store.put(registry.toJSON(), 'registry');
  } catch (err) {
    // the page keeps working without saving
  }
}

async function loadCharacters() {
  characterDb = await openDb();
  if (!characterDb) return;
  try {
    const request = characterDb.transaction('characters').objectStore('characters').get('registry');
    request.onsuccess = () => {
      if (request.result) {
        registry.fromJSON(request.result);
        renderCharacterList();
      }
    };
  } catch (err) {
    // nothing saved yet
  }
}

function renderCharacterList() {
  const list = document.getElementById('characterList');
  const status = document.getElementById('characterStatus');
  const limits = document.getElementById('characterLimits');
  const deleteBtn = document.getElementById('deleteCharacterBtn');
  if (!list) return;

  list.replaceChildren();
  const characters = registry.list();
  if (!characters.length) {
    if (status) status.textContent = 'No characters yet. Paste a specification and tap Add character.';
    if (limits) limits.textContent = '';
    if (deleteBtn) deleteBtn.disabled = true;
    return;
  }

  for (const character of characters) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'character-chip';
    chip.textContent = character.name;
    chip.setAttribute('aria-pressed', character.id === selectedCharacter ? 'true' : 'false');
    chip.addEventListener('click', () => {
      selectedCharacter = character.id;
      selectedExpression = character.defaultExpression || 'neutral';
      const select = document.getElementById('expressionSelect');
      if (select) select.value = selectedExpression;
      renderCharacterList();
      drawCharacterPreview();
    });
    list.append(chip);
  }

  if (!selectedCharacter || !registry.has(selectedCharacter)) {
    selectedCharacter = characters[0].id;
  }
  if (deleteBtn) deleteBtn.disabled = false;

  const character = registry.get(selectedCharacter);
  if (status) {
    status.textContent = characters.length + ' character' + (characters.length === 1 ? '' : 's')
      + '. Selected: ' + character.name + ' (' + character.id + ').'
      + (character.assumptions.length ? ' Assumptions: ' + character.assumptions.length + '.' : '');
  }
  if (limits) {
    const lines = designLimitations(character);
    limits.textContent = lines.length ? 'Not drawn yet: ' + lines.join('; ') + '.' : '';
  }
}

// Draws the selected character on the stage, with its expression.
function drawCharacterPreview() {
  const character = selectedCharacter ? registry.get(selectedCharacter) : null;
  if (!character) return false;

  const chosenPose = document.getElementById('animPose');
  const pose = evaluatePose(paramsFromCharacter(character, state.params), state.time, 0);
  pose.poseId = chosenPose ? chosenPose.value : (character.defaultPose || 'standing_neutral');
  // A test blend overrides the single pose with a blend of two.
  // The ends of a transition are the plain poses themselves, drawn by the same
  // code path, or the endpoints can never be pixel-identical. The decision
  // lives in a pure helper so it can be tested.
  const path = chooseBlendPath(blendOverride);
  if (path.mode === 'blend') {
    pose.poseId = path.to;
    pose.fromPose = path.from;
    pose.mix = path.mix;
    pose.rigPoseId = path.mix < 0.5 ? path.from : path.to;
  } else if (path.mode === 'source') {
    pose.poseId = path.from;
  } else if (path.mode === 'destination') {
    pose.poseId = path.to;
  }
  ctx.save();
  ctx.fillStyle = '#1a1724';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  drawDesign(ctx, drawCharacter, character, pose, {
    expression: selectedExpression,
    x: STAGE_W / 2,
    y: 400 + STAGE_Y,
    scale: 1.15,
    params: {
      ...paramsFromCharacter(character, state.params),
      time: state.time,
      // The pose travels with the parameters, which always reach the renderer.
      poseId: pose.poseId,
    },
  });
  ctx.restore();
  setStatus('Preview of ' + character.name + ', ' + selectedExpression + '.');
  return true;
}

function wireCharacters() {
  const addBtn = document.getElementById('addCharacterBtn');
  const text = document.getElementById('characterText');
  const status = document.getElementById('characterStatus');
  const select = document.getElementById('expressionSelect');
  const deleteBtn = document.getElementById('deleteCharacterBtn');

  if (select && !select.options.length) {
    for (const name of EXPRESSIONS) {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = expressionLabel(name);
      select.append(option);
    }
    select.addEventListener('change', () => {
      selectedExpression = select.value;
      drawCharacterPreview();
    });
  }

  if (addBtn && text) {
    addBtn.addEventListener('click', () => {
      const parsed = parseCharacterPrompt(text.value);
      if (!parsed.ok) {
        if (status) {
          status.textContent = parsed.errors.join(' ');
          status.style.color = 'var(--bad)';
        }
        return;
      }

      const added = [];
      const failed = [];
      for (const spec of parsed.characters) {
        const result = registry.add(spec);
        if (result.ok) added.push(result.character.name);
        else failed.push(result.errors.join(' '));
      }

      if (added.length) {
        selectedCharacter = registry.list()[registry.size - 1].id;
        saveCharacters();
        renderCharacterList();
        drawCharacterPreview();
      }
      if (status) {
        status.style.color = added.length ? '' : 'var(--bad)';
        status.textContent = added.length
          ? 'Added ' + added.join(', ') + '.' + (failed.length ? ' ' + failed.join(' ') : '')
          : failed.join(' ');
      }
    });
  }

  if (deleteBtn) {
    deleteBtn.addEventListener('click', () => {
      if (!selectedCharacter) return;
      const character = registry.get(selectedCharacter);
      if (!character) return;
      // Ask first, the same way the editor does.
      const sure = window.confirm('Delete ' + character.name + '? This cannot be undone.');
      if (!sure) return;
      registry.remove(selectedCharacter);
      selectedCharacter = null;
      saveCharacters();
      renderCharacterList();
      if (!drawCharacterPreview()) draw();
    });
  }
}

// --- the character library ----------------------------------------------

// Gabbar is a permanent library character, not something a story creates.
function ensureLibraryCharacter() {
  if (registry.has(GABBAR.id)) return;
  const result = registry.add({
    id: GABBAR.id,
    name: GABBAR.name,
    age: GABBAR.age,
    gender: GABBAR.gender,
    face: GABBAR.description,
    personality: GABBAR.personality,
    voice: GABBAR.voice,
    defaultPose: GABBAR.defaultPose,
    defaultExpression: GABBAR.defaultExpression,
    hairStyle: 'short',
    hairColour: GABBAR.look.hairColour,
    eyeColour: GABBAR.look.eyeColour,
    skinTone: GABBAR.look.skinTone,
    clothing: GABBAR.look.clothing,
    look: GABBAR.look,
  });
  if (result.ok) {
    saveCharacters();
    renderCharacterList();
  }
}

// --- animation ----------------------------------------------------------

// Scenes carry their own keyframes; this keeps the list the page edits.
let animScenes = [];
let selectedScene = 0;

function animScene() {
  return animScenes[selectedScene] || null;
}

function renderAnimControls() {
  const sceneSelect = document.getElementById('animScene');
  const characterSelect = document.getElementById('animCharacter');
  const expressionSelect = document.getElementById('animExpression');
  const poseSelect = document.getElementById('animPose');
  const list = document.getElementById('keyList');
  const status = document.getElementById('animStatus');
  const limits = document.getElementById('animLimits');
  if (!sceneSelect) return;

  // Scenes
  sceneSelect.replaceChildren();
  animScenes.forEach((entry, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = 'Scene ' + (index + 1) + ' · ' + (entry.location || 'scene');
    sceneSelect.append(option);
  });
  sceneSelect.value = String(selectedScene);

  const current = animScene();
  const cast = current ? current.characters : [];

  // Characters in this scene
  characterSelect.replaceChildren();
  for (const id of cast) {
    const character = registry.get(id);
    const option = document.createElement('option');
    option.value = id;
    option.textContent = character ? character.name : id + ' (no design)';
    characterSelect.append(option);
  }

  // Expressions and poses, once
  if (!expressionSelect.options.length) {
    for (const name of EXPRESSIONS) {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = expressionLabel(name);
      expressionSelect.append(option);
    }
  }
  if (!poseSelect.options.length) {
    for (const entry of POSES) {
      const option = document.createElement('option');
      option.value = entry.id;
      option.textContent = entry.name;
      poseSelect.append(option);
    }
  }

  // The keyframes of the chosen character
  list.replaceChildren();
  const chosen = characterSelect.value;
  const keys = current ? sortKeys(current.keyframes).filter((key) => key.characterId === chosen) : [];
  for (const key of keys) {
    const item = document.createElement('li');
    item.textContent = key.t.toFixed(1) + ' s · ' + (key.expression || '—') + ' · ' + getPose(key.pose).name;
    list.append(item);
  }

  if (status) {
    status.textContent = current
      ? (cast.length ? cast.length + ' character' + (cast.length === 1 ? '' : 's') + ' in this scene, '
        + keys.length + ' keyframe' + (keys.length === 1 ? '' : 's') + ' for the selected one.' : 'This scene has no characters.')
      : 'Break a story into scenes first.';
  }
  if (limits) {
    const lines = current ? sceneLimitations(current) : [];
    limits.textContent = lines.length ? 'Notes: ' + lines.join('; ') + '.' : '';
  }
}

// The one pipeline: background layers, characters, foreground layers, all
// inside the camera transform. The preview and the export both call this.
// Draw one frame of a validated production plan with the real scene renderer.
export function renderPlanFrame(productionPlan, time, target, options = {}) {
  const built = planToScene(productionPlan, time, { width: STAGE_W, height: STAGE_H });
  if (!built.ok) return built;
  // Make sure every character in the plan exists, so the renderer never skips one.
  for (const character of built.scene.designs || []) {
    if (!registry.has(character.id)) registry.add(character);
  }
  for (const id of built.scene.characters) {
    if (!registry.has(id)) registry.add({ id, name: id });
  }
  // The renderer needs the shot's own local time, or the walk cycle stays frozen.
  renderSceneFrame(built.scene, built.localTime, target, options);
  return built;
}

export function renderSceneFrame(scene, time, target, options = {}) {
  const width = options.width || STAGE_W;
  const height = options.height || STAGE_H;
  const background = resolveBackground(scene || {});
  const plan = planLayers(background, { hidden: (scene && scene.hiddenLayers) || [] });
  const camera = cameraStateAt((scene && scene.cameraKeys) || [], time);
  const frame = drawStateAt(scene || { characters: [] }, time, {
    mouth: options.mouth === undefined ? 0 : options.mouth,
  });
  const transform = cameraTransform(camera, width, height);

  target.save();
  target.fillStyle = '#000000';
  target.fillRect(0, 0, width, height);

  // Everything is drawn in the camera's frame.
  target.save();
  target.translate(transform.translateX, transform.translateY);
  target.scale(transform.scale, transform.scale);

  drawLayerGroup(target, plan.background, background.palette, width, height, camera, time);
  drawLayerGroup(target, plan.middle, background.palette, width, height, camera, time);

  // The composition decides the default standing place, but a scene state that
  // carries its own position (a production plan with travel) must win.
  const places = composition(frame.characters.length, camera.shot, { width, height });
  const drawn = [];
  frame.characters.forEach((entry, index) => {
    const character = registry.get(entry.id);
    const base = places[index] || places[0];
    const place = {
      x: Number.isFinite(entry.x) ? entry.x : base.x,
      y: Number.isFinite(entry.y) ? entry.y : base.y,
      scale: Number.isFinite(entry.scale) ? entry.scale : base.scale,
    };
    if (!character) {
      drawn.push({ id: entry.id, drawn: false, reason: 'no design in the registry' });
      return;
    }
    drawn.push({
      id: entry.id,
      name: character.name,
      drawn: true,
      hasLook: !!character.look,
      x: place.x,
      y: place.y,
      scale: place.scale,
      pose: entry.pose,
      fromPose: entry.fromPose || null,
      mix: entry.mix === undefined ? null : entry.mix,
    });
    drawDesign(target, drawCharacter, character, {
      ...entry.draw,
      poseId: entry.pose,
      // The engine says which state we are coming from and how far the change
      // has gone; the renderer blends them instead of cutting.
      fromPose: entry.fromPose || null,
      mix: Number(entry.mix) || 0,
      headTurn: entry.draw && entry.draw.eyeLookX ? entry.draw.eyeLookX * 6 : 0,
    }, {
      expression: entry.expression,
      params: { ...paramsFromCharacter(character, state.params), time: frame.time },
      x: place.x,
      y: place.y,
      scale: place.scale,
    });
  });

  // Keep a copy for the frame hook, never the live objects.
  lastFrame = {
    available: true,
    sceneCharacters: ((scene && scene.characters) || []).length,
    frameCharacters: frame.characters.length,
    time: frame.time,
    shot: camera.shot,
    drawn,
  };

  drawLayerGroup(target, plan.foreground, background.palette, width, height, camera, time);
  target.restore();
  target.restore();

  return { background, camera, frame, plan };
}

function previewAnimation() {
  const current = animScene();
  if (!current) return false;
  if (!(current.characters || []).length) return false;

  const out = renderSceneFrame(current, state.time, ctx, {
    mouth: audio.hasAudio() ? audio.mouthAtTime(state.time) : 0,
  });
  setStatus('Scene ' + (selectedScene + 1) + ' · ' + out.background.name + ' · at '
    + state.time.toFixed(1) + ' s · camera ' + out.camera.shot + '.');
  return true;
}

function wireAnimation() {
  const sceneSelect = document.getElementById('animScene');
  const characterSelect = document.getElementById('animCharacter');
  const timeSlider = document.getElementById('animTime');
  const timeOut = document.getElementById('animTimeOut');
  const addBtn = document.getElementById('addKeyBtn');
  const removeBtn = document.getElementById('removeKeyBtn');

  if (sceneSelect) {
    sceneSelect.addEventListener('change', () => {
      selectedScene = Number(sceneSelect.value) || 0;
      renderAnimControls();
      previewAnimation();
    });
  }
  if (characterSelect) {
    characterSelect.addEventListener('change', () => {
      renderAnimControls();
      previewAnimation();
    });
  }
  if (timeSlider) {
    timeSlider.addEventListener('input', () => {
      state.time = Number(timeSlider.value) / 1000;
      if (timeOut) timeOut.textContent = state.time.toFixed(1) + ' s';
      previewAnimation();
    });
  }
  if (addBtn) {
    addBtn.addEventListener('click', () => {
      const current = animScene();
      if (!current) return;
      const characterId = characterSelect.value;
      if (!characterId) return;
      const expression = document.getElementById('animExpression').value;
      const pose = document.getElementById('animPose').value;
      const updated = addKeyframe(current, { t: state.time, characterId, expression, pose, transition: 0.4 });
      animScenes[selectedScene] = updated;
      if (screenplay && screenplay.scenes[selectedScene]) {
        screenplay.scenes[selectedScene] = updated;
      }
      renderAnimControls();
      previewAnimation();
    });
  }
  if (removeBtn) {
    removeBtn.addEventListener('click', () => {
      const current = animScene();
      if (!current) return;
      const characterId = characterSelect.value;
      animScenes[selectedScene] = removeKeyframe(current, characterId, state.time);
      if (screenplay && screenplay.scenes[selectedScene]) {
        screenplay.scenes[selectedScene] = animScenes[selectedScene];
      }
      renderAnimControls();
      previewAnimation();
    });
  }
}

// --- the simple workflow -------------------------------------------------

let pendingStory = '';
let pendingMissing = [];
let pendingScreenplay = null;

const progress = createProgress();
const submitGuard = createSubmitGuard();

function showMissing(resolved) {
  const box = document.getElementById('missingBox');
  const text = document.getElementById('missingText');
  if (!box || !text) return;
  box.hidden = false;
  const names = resolved.missing.map((entry) => entry.name);
  text.textContent = names.length + ' character' + (names.length === 1 ? '' : 's')
    + ' need designs: ' + names.join(', ') + '.';
}

function hideMissing() {
  const box = document.getElementById('missingBox');
  if (box) box.hidden = true;
}

// The smallest reliable way into the existing character editor: fill its box
// with the missing name, open the panel, and keep the story text.
function createMissingCharacters() {
  if (!pendingMissing.length) return;
  const first = pendingMissing[0];
  const box = document.getElementById('characterText');
  if (box) box.value = 'NAME: ' + first.name + '\nHAIR: \nCLOTHING: ';
  const panels = document.getElementById('advancedPanels');
  if (panels) panels.hidden = false;
  const characters = document.getElementById('characterText');
  if (characters) characters.scrollIntoView({ block: 'center' });
  setStatus('Design ' + first.name + ', tap Add character, then come back and tap Create Anime again.', 'ok');
}

// Render only the characters that have designs.
async function continueWithoutMissing() {
  if (!pendingScreenplay) return;
  // A design may have been created since the warning was shown, so work out
  // who is still missing right now.
  const fresh = resolveCharacters(pendingScreenplay, registry);
  pendingMissing = fresh.missing;
  decisions = { ...fresh.matches };
  const trimmed = withoutMissing(pendingScreenplay, pendingMissing);
  hideMissing();
  simpleStep('Preparing scene...', 45);
  progress.next();
  showStages();
  // The scenes still carry the story's own character ids; map them to the
  // saved designs before directing, exactly as the normal path does.
  const mapped = applyMappings(trimmed, registry, decisions);
  const source = mapped.ok ? mapped.screenplay : trimmed;
  const directed = direct(source, registry, { mappings: decisions });
  board = directed.storyboard;
  boardScene = 0;
  afterBoardChange();
  renderStoryboard();
  renderSceneEditor();
  progress.next();
  progress.next();
  progress.next();
  progress.finish();
  showStages();
  const names = registry.list().map((character) => character.name);
  simpleStep('Done without ' + pendingMissing.map((entry) => entry.name).join(', ')
    + ': ' + board.scenes.length + ' scene(s), about ' + Math.round(totalDuration(board))
    + ' s. Designs used: ' + names.join(', ') + '.', 100);
  pendingMissing = [];
  saveProject();
  previewAnimation();
  return board;
}

function showStages() {
  const list = document.getElementById('stageList');
  if (!list) return;
  const state = progress.state;
  list.hidden = false;
  list.replaceChildren();
  for (const stage of STAGES) {
    const item = document.createElement('li');
    item.textContent = stage.label;
    if (state.done.includes(stage.id)) item.className = 'done';
    else if (state.current === stage.id) item.className = 'now';
    list.append(item);
  }
}

function simpleStep(text, percent) {
  const status = document.getElementById('simpleStatus');
  const bar = document.getElementById('simpleBar');
  if (status) status.textContent = text;
  if (bar) {
    bar.hidden = false;
    bar.value = String(percent);
  }
}

// One button: story or pasted code in, finished storyboard out.
async function createAnime() {
  if (!submitGuard.take()) return null;
  try {
    return await runCreateAnime();
  } finally {
    submitGuard.release();
  }
}

async function runCreateAnime() {
  const box = document.getElementById('simpleStory');
  const text = box ? box.value : '';
  const check = checkStoryInput(text);
  if (!check.ok) {
    simpleStep(check.message, 0);
    setStatus(check.message, 'bad');
    return null;
  }
  progress.start();
  showStages();

  simpleStep('Understanding story...', 8);
  progress.next(); showStages();
  await new Promise((resolve) => setTimeout(resolve, 0));

  // Pasted anime code is JSON; a story is words.
  let screenplaySource = null;
  const looksLikeJson = /^\s*[\[{]/.test(text) || /```/.test(text);

  if (looksLikeJson) {
    const parsedSpec = parseSpecText(text);
    if (!parsedSpec.ok) {
      simpleStep(parsedSpec.errors.join(' '), 0);
      return null;
    }
    simpleStep('Identifying characters...', 22);
    progress.next(); showStages();
    const added = [];
    for (const character of parsedSpec.spec.characters) {
      if (registry.has(character.id)) continue;
      const result = registry.add(character);
      if (result.ok) added.push(character.name);
    }
    if (added.length) {
      renderCharacterList();
      saveCharacters();
    }
    screenplaySource = specToScreenplay(parsedSpec.spec);
    bridged = screenplaySource;
    decisions = {};
    screenplay = screenplaySource;
  } else {
    simpleStep('Understanding story...', 12);
    const parsed = parseStory(text);
    if (!parsed.ok) {
      progress.fail(parsed.errors.join(' '));
      showStages();
      simpleStep(parsed.errors.join(' '), 0);
      return null;
    }
    screenplay = parsed.screenplay;

    // A name with no saved design is NOT given a made-up character. It is
    // reported, and the user chooses what to do.
    simpleStep('Identifying characters...', 28);
    progress.next(); showStages();

    const resolved = resolveCharacters(parsed.screenplay, registry);
    decisions = { ...resolved.matches };

    if (resolved.missing.length) {
      pendingStory = text;
      pendingMissing = resolved.missing;
      pendingScreenplay = parsed.screenplay;
      showMissing(resolved);
      simpleStep(resolved.missing.length + ' character(s) need designs: '
        + resolved.missing.map((entry) => entry.name).join(', ')
        + '. Tap Create missing characters, or continue without them.', 30);
      progress.fail('Missing character designs.');
      showStages();
      return null;
    }
    hideMissing();

    simpleStep('Preparing scene...', 42);
    progress.next(); showStages();
    const out = applyMappings(parsed.screenplay, registry, decisions);
    bridged = out.ok ? out.screenplay : parsed.screenplay;
    screenplay = bridged;
  }

  simpleStep('Creating character actions...', 58);
  progress.next(); showStages();
  simpleStep('Directing camera...', 68);
  progress.next(); showStages();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const directed = direct(screenplay, registry, { mappings: decisions });
  board = directed.storyboard;
  boardScene = 0;

  simpleStep('Building animation...', 84);
  progress.next(); showStages();
  afterBoardChange();
  renderStoryboard();
  renderSceneEditor();

  const lines = describeDirection(board);
  const names = registry.list().map((character) => character.name);
  const dialogues = board.scenes.reduce((total, scene) => total + scene.dialogue.length, 0);
  const backgrounds = [...new Set(board.scenes.map((scene) => getPreset(scene.backgroundId).name))];
  progress.next();
  progress.finish();
  showStages();
  simpleStep('Done: ' + names.length + ' character(s): ' + (names.join(', ') || 'none')
    + ' · ' + board.scenes.length + ' scenes · about ' + Math.round(totalDuration(board)) + ' s'
    + ' · ' + dialogues + ' dialogue line(s) · ' + backgrounds.join(', ')
    + '. Tap Export video when you are ready.', 100);
  setStatus(lines.slice(0, 3).join(' | '), 'ok');
  setStatus('Anime ready. ' + (directed.warnings[0] || ''), directed.warnings.length ? 'bad' : 'ok');
  saveProject();
  previewAnimation();
  return board;
}

function wireSimple() {
  const createBtn = document.getElementById('createAnimeBtn');
  if (createBtn) createBtn.addEventListener('click', () => { createAnime(); });

  const createMissingBtn = document.getElementById('createMissingBtn');
  if (createMissingBtn) createMissingBtn.addEventListener('click', createMissingCharacters);

  const continueBtn = document.getElementById('continueWithoutBtn');
  if (continueBtn) continueBtn.addEventListener('click', () => { continueWithoutMissing(); });

  const playBtn = document.getElementById('simplePlay');
  if (playBtn) playBtn.addEventListener('click', () => setPlaying(!state.playing));

  const restartBtn = document.getElementById('simpleRestart');
  if (restartBtn) restartBtn.addEventListener('click', () => {
    setPlaying(false);
    state.time = clock.stop();
    draw();
  });

  const exportBtn = document.getElementById('simpleExport');
  if (exportBtn) exportBtn.addEventListener('click', () => { startExport(); });

  const libraryBtn = document.getElementById('libraryBtn');
  const settingsBtn = document.getElementById('settingsBtn');
  const openAdvanced = () => {
    const panels = document.getElementById('advancedPanels');
    if (panels) panels.hidden = false;
    const toggle = document.getElementById('advancedBtn');
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    if (panels) panels.scrollIntoView({ block: 'start' });
  };
  if (libraryBtn) libraryBtn.addEventListener('click', openAdvanced);
  if (settingsBtn) settingsBtn.addEventListener('click', openAdvanced);

  const pasteBtn = document.getElementById('pasteCodeBtn');
  if (pasteBtn) {
    pasteBtn.addEventListener('click', async () => {
      const box = document.getElementById('simpleStory');
      try {
        const text = await navigator.clipboard.readText();
        if (text && box) box.value = text;
        simpleStep('Anime code pasted. Tap Create Anime.', 0);
      } catch (err) {
        simpleStep('Your browser did not let the page read the clipboard. Long-press the box and paste.', 0);
      }
    });
  }

  const advancedBtn = document.getElementById('advancedBtn');
  if (advancedBtn) {
    advancedBtn.addEventListener('click', () => {
      const panels = document.getElementById('advancedPanels');
      const open = panels && panels.hidden;
      if (panels) panels.hidden = !open;
      advancedBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
}

// --- the storyboard ------------------------------------------------------

let board = null;
let boardScene = 0;
let projectStore = null;
let saveState = 'idle';

function storyFrameAt(globalTime, target, options = {}) {
  if (!board || !board.scenes.length) return null;
  const found = sceneAt(board, globalTime);
  if (!found) return null;

  renderSceneFrame(found.scene, found.local, target, options);

  // Fades are drawn on top, so a scene change is never a sudden jump.
  const fade = fadeAt(board, globalTime);
  if (fade > 0) {
    const width = target.canvas ? target.canvas.width : LOGICAL_W;
    const height = target.canvas ? target.canvas.height : LOGICAL_H;
    target.save();
    target.globalAlpha = Math.min(1, fade);
    target.fillStyle = '#000000';
    target.fillRect(0, 0, width, height);
    target.restore();
  }
  return found;
}

// Draws a small, real picture of a scene for its card.
function sceneThumbnail(scene, canvasEl) {
  const thumb = canvasEl.getContext('2d');
  thumb.save();
  thumb.scale(canvasEl.width / STAGE_W, canvasEl.height / STAGE_H);
  renderSceneFrame(scene, Math.min(0.5, scene.duration / 2), thumb);
  thumb.restore();
}

function renderStoryboard() {
  const list = document.getElementById('sceneCards');
  const status = document.getElementById('boardStatus');
  if (!list) return;

  list.replaceChildren();
  if (!board || !board.scenes.length) {
    if (status) status.textContent = 'No storyboard yet. Break a story into scenes first.';
    return;
  }

  board.scenes.forEach((scene, index) => {
    const card = document.createElement('div');
    card.className = 'scene-card' + (index === boardScene ? ' selected' : '');

    const canvasEl = document.createElement('canvas');
    canvasEl.width = 160;
    canvasEl.height = 90;
    canvasEl.className = 'scene-thumb';
    sceneThumbnail(scene, canvasEl);

    const info = document.createElement('div');
    info.className = 'scene-info';
    const title = document.createElement('strong');
    title.textContent = (index + 1) + '. ' + scene.title;
    const people = scene.characters.map((id) => {
      const character = registry.get(id);
      return character ? character.name : id;
    });
    const detail = document.createElement('span');
    detail.className = 'scene-note';
    detail.textContent = getPreset(scene.backgroundId).name + ' · ' + scene.duration + ' s · '
      + scene.transition + (people.length ? ' · ' + people.join(', ') : ' · nobody');
    info.append(title, detail);

    const actions = document.createElement('div');
    actions.className = 'scene-actions';
    const make = (label, handler, disabled) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn small';
      button.textContent = label;
      button.disabled = !!disabled;
      button.addEventListener('click', handler);
      return button;
    };
    actions.append(
      make('Up', () => { board = moveScene(board, scene.id, 'up'); afterBoardChange(); }, index === 0),
      make('Down', () => { board = moveScene(board, scene.id, 'down'); afterBoardChange(); }, index === board.scenes.length - 1),
      make('Copy', () => { board = duplicateScene(board, scene.id); afterBoardChange(); }),
      make('Delete', () => {
        if (!window.confirm('Delete scene ' + (index + 1) + '? This cannot be undone.')) return;
        board = deleteScene(board, scene.id);
        boardScene = Math.max(0, boardScene - (index <= boardScene ? 1 : 0));
        afterBoardChange();
      }),
      make('Edit', () => { boardScene = index; renderStoryboard(); renderSceneEditor(); }),
    );

    card.append(canvasEl, info, actions);
    card.addEventListener('click', (event) => {
      if (event.target.closest('button')) return;
      boardScene = index;
      renderStoryboard();
      renderSceneEditor();
    });
    list.append(card);
  });

  if (status) {
    status.textContent = board.scenes.length + ' scene' + (board.scenes.length === 1 ? '' : 's')
      + ' · ' + Math.round(totalDuration(board)) + ' s in total · saved: ' + saveState;
  }
}

function renderSceneEditor() {
  const panel = document.getElementById('sceneEditor');
  const status = document.getElementById('sceneEditorStatus');
  if (!panel) return;
  const scene = board && board.scenes[boardScene];
  if (!scene) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;

  document.getElementById('sceneTitle').value = scene.title;
  document.getElementById('sceneDescription').value = scene.description;
  document.getElementById('sceneDuration').value = String(scene.duration);
  document.getElementById('sceneTransition').value = scene.transition;
  const presetSelect = document.getElementById('sceneBackground');
  if (presetSelect && !presetSelect.options.length) {
    for (const preset of PRESETS) {
      const option = document.createElement('option');
      option.value = preset.id;
      option.textContent = preset.name;
      presetSelect.append(option);
    }
  }
  if (presetSelect) presetSelect.value = scene.backgroundId;

  const people = document.getElementById('scenePeople');
  if (people) {
    people.textContent = scene.characters.length
      ? 'People: ' + scene.characters.map((id) => {
        const character = registry.get(id);
        return character ? character.name : id;
      }).join(', ')
      : 'Nobody in this scene yet.';
  }

  const dialogue = document.getElementById('dialogueList');
  if (dialogue) {
    dialogue.replaceChildren();
    scene.dialogue.forEach((line, index) => {
      const item = document.createElement('li');
      const who = line.character ? (registry.get(line.character) || {}).name || line.character : 'narrator';
      item.textContent = who + ': "' + line.text + '" (' + line.start + ' s) ';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn small';
      remove.textContent = 'Remove';
      remove.addEventListener('click', () => {
        board = removeDialogue(board, scene.id, index);
        afterBoardChange();
      });
      item.append(remove);
      dialogue.append(item);
    });
  }

  if (status) {
    const check = validateStoryboard(board, registry);
    const limits = storyboardLimitations(board);
    status.textContent = (check.ok ? '' : check.errors.join(' ') + ' ')
      + (check.warnings.length ? check.warnings.join(' ') + ' ' : '')
      + (limits.length ? 'Notes: ' + limits.join('; ') + '.' : '');
  }
}

function afterBoardChange() {
  // Keep the animation and background sections looking at the same scene list.
  animScenes = board ? board.scenes : [];
  selectedScene = Math.min(boardScene, Math.max(0, animScenes.length - 1));
  bgSceneIndex = selectedScene;
  renderStoryboard();
  renderSceneEditor();
  renderAnimControls();
  renderBgControls();
  scheduleSave();
  previewAnimation();
}

const scheduleSave = debounce(() => { saveProject(); }, 1000);

async function saveProject() {
  if (!projectStore || !projectStore.available || !board) return;
  const status = document.getElementById('boardStatus');
  saveState = 'saving';
  try {
    await projectStore.save({
      id: board.id,
      title: board.title,
      storyboard: board,
      mappings: decisions,
      settings: board.settings,
      characters: registry.toJSON(),
    });
    saveState = 'saved ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  } catch (err) {
    saveState = 'not saved';
    if (status) status.textContent = 'The project could not be saved. ' + (err && err.message ? err.message : '');
  }
  renderStoryboard();
}

async function loadLastProject() {
  if (!projectStore) {
    const db = await openDb();
    projectStore = createProjectStore(db);
  }
  if (!projectStore.available) {
    saveState = 'saving not available';
    return;
  }
  try {
    const list = await projectStore.list();
    if (!list.length) return;
    const record = await projectStore.load(list[0].id);
    if (!record || !record.storyboard) return;
    board = record.storyboard;
    if (record.characters && record.characters.characters) {
      registry.fromJSON(record.characters);
      renderCharacterList();
    }
    decisions = record.mappings || {};
    saveState = 'restored';
    animScenes = board.scenes;
    selectedScene = 0;
    bgSceneIndex = 0;
    renderStoryboard();
    renderSceneEditor();
    renderAnimControls();
    renderBgControls();
    setStatus('Your last project was opened.');
  } catch (err) {
    saveState = 'not restored';
  }
}

function makeStoryboard() {
  if (!screenplay) {
    setStatus('Break a story into scenes first.', 'bad');
    return null;
  }
  const source = bridged || screenplay;
  const out = fromScreenplay(source);
  board = out.storyboard;
  if (registry.size) board.characterIds = registry.list().map((character) => character.id);
  boardScene = 0;
  afterBoardChange();
  setStatus('Storyboard ready: ' + board.scenes.length + ' scene(s).', 'ok');
  return board;
}

// --- background and camera ----------------------------------------------

let bgSceneIndex = 0;

function bgScene() {
  return animScenes[bgSceneIndex] || null;
}

function renderBgControls() {
  const sceneSelect = document.getElementById('bgScene');
  const presetSelect = document.getElementById('bgPreset');
  const shotSelect = document.getElementById('bgShot');
  const status = document.getElementById('bgStatus');
  const limits = document.getElementById('bgLimits');
  if (!sceneSelect) return;

  sceneSelect.replaceChildren();
  animScenes.forEach((entry, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = 'Scene ' + (index + 1) + ' · ' + (entry.location || 'scene');
    sceneSelect.append(option);
  });
  sceneSelect.value = String(bgSceneIndex);

  if (!presetSelect.options.length) {
    for (const preset of PRESETS) {
      const option = document.createElement('option');
      option.value = preset.id;
      option.textContent = preset.name;
      presetSelect.append(option);
    }
  }
  if (!shotSelect.options.length) {
    for (const shot of SHOTS) {
      const option = document.createElement('option');
      option.value = shot.id;
      option.textContent = shot.name;
      shotSelect.append(option);
    }
  }

  const current = bgScene();
  if (current) {
    presetSelect.value = current.backgroundId || presetFor(current.location, current.timeOfDay);
    const timeSelect = document.getElementById('bgTime');
    if (timeSelect) timeSelect.value = current.timeOfDay === 'evening' ? 'sunset' : (current.timeOfDay || 'day');
    const weatherSelect = document.getElementById('bgWeather');
    if (weatherSelect) weatherSelect.value = current.weather || 'clear';
    const lastKey = (current.cameraKeys || [])[(current.cameraKeys || []).length - 1];
    if (lastKey) shotSelect.value = lastKey.shot;
  }

  if (status) {
    status.textContent = current
      ? getPreset(presetSelect.value).name + ' · camera keys: ' + ((current.cameraKeys || []).length) + '.'
      : 'Break a story into scenes first.';
  }
  if (limits) {
    const lines = shotLimitations(shotSelect.value);
    limits.textContent = lines.length ? 'Note: ' + lines.join('; ') + '.' : '';
  }
}

function wireBackground() {
  const sceneSelect = document.getElementById('bgScene');
  const presetSelect = document.getElementById('bgPreset');
  const timeSelect = document.getElementById('bgTime');
  const weatherSelect = document.getElementById('bgWeather');
  const shotSelect = document.getElementById('bgShot');
  const describeBtn = document.getElementById('bgDescribeBtn');

  const refresh = () => {
    const current = bgScene();
    if (current) {
      current.backgroundId = presetSelect.value;
      current.timeOfDay = timeSelect.value;
      current.weather = weatherSelect.value;
    }
    renderBgControls();
    previewAnimation();
  };

  if (sceneSelect) sceneSelect.addEventListener('change', () => {
    bgSceneIndex = Number(sceneSelect.value) || 0;
    selectedScene = bgSceneIndex;
    renderBgControls();
    previewAnimation();
  });
  for (const control of [presetSelect, timeSelect, weatherSelect]) {
    if (control) control.addEventListener('change', refresh);
  }
  if (shotSelect) shotSelect.addEventListener('change', () => renderBgControls());

  const addBtn = document.getElementById('addCamKeyBtn');
  if (addBtn) addBtn.addEventListener('click', () => {
    const current = bgScene();
    if (!current) return;
    const state2 = stateAt(current, state.time);
    const character = state2.characters[0] || null;
    const key = keyForShot(shotSelect.value, state.time, character);
    current.cameraKeys = [...(current.cameraKeys || []), key].sort((a, b) => a.t - b.t);
    renderBgControls();
    previewAnimation();
  });

  const removeBtn = document.getElementById('removeCamKeyBtn');
  if (removeBtn) removeBtn.addEventListener('click', () => {
    const current = bgScene();
    if (!current) return;
    current.cameraKeys = (current.cameraKeys || []).filter((key) => Math.abs(key.t - state.time) > 0.001);
    renderBgControls();
    previewAnimation();
  });

  const resetBtn = document.getElementById('resetCamBtn');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    const current = bgScene();
    if (!current) return;
    current.cameraKeys = [];
    renderBgControls();
    previewAnimation();
    setStatus('Camera reset to the wide shot.');
  });

  if (describeBtn) describeBtn.addEventListener('click', () => {
    const box = document.getElementById('bgDescribe');
    const out = describeBackground(box ? box.value : '');
    const current = bgScene();
    if (current) {
      current.backgroundId = out.preset;
      current.timeOfDay = out.timeOfDay;
      current.weather = out.weather;
    }
    renderBgControls();
    previewAnimation();
    setStatus(out.note, /Nothing/.test(out.note) ? 'bad' : 'ok');
  });
}

// --- the story ----------------------------------------------------------

let screenplay = null;

function showScreenplay(result) {
  const list = document.getElementById('sceneList');
  const status = document.getElementById('storyStatus');
  if (!list || !status) return;

  list.replaceChildren();
  if (!result.ok || !result.screenplay) {
    status.textContent = 'The story could not be read: ' + (result.errors[0] || 'unknown reason');
    status.style.color = 'var(--bad)';
    return;
  }

  screenplay = result.screenplay;
  animScenes = screenplay.scenes.map((scene) => ({ ...scene, keyframes: scene.keyframes || [] }));
  selectedScene = 0;
  bgSceneIndex = 0;
  renderAnimControls();
  renderBgControls();
  decisions = {};
  bridged = null;
  const matchButton = document.getElementById('matchBtn');
  if (matchButton) matchButton.disabled = registry.size === 0;
  const stats = screenplay.stats;
  status.textContent = stats.scenes + ' scene' + (stats.scenes === 1 ? '' : 's') + ', '
    + stats.characters + ' character' + (stats.characters === 1 ? '' : 's') + ', '
    + stats.dialogueLines + ' line' + (stats.dialogueLines === 1 ? '' : 's') + ', about '
    + stats.seconds + ' s. Language: ' + screenplay.language + '.';
  status.style.color = '';

  for (const scene of screenplay.scenes) {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = 'Scene ' + scene.number + ' · ' + scene.location + ' · ' + scene.timeOfDay
      + ' · ' + scene.duration + ' s';
    item.append(title);

    const detail = document.createElement('span');
    detail.className = 'scene-note';
    const parts = [];
    if (scene.characters.length) {
      const names = scene.characters.map((id) => {
        const character = registry.get(id);
        return character ? character.name : id;
      });
      parts.push('people: ' + names.join(', '));
    }
    if (scene.expressions.length) parts.push('feelings: ' + scene.expressions.map((entry) => entry.emotion).join(', '));
    if (scene.dialogue.length) parts.push('says: "' + scene.dialogue.map((line) => line.text).join(' / ') + '"');
    if (scene.weather) parts.push('weather: ' + scene.weather);
    parts.push('camera: ' + scene.camera);
    if (scene.notes.length) parts.push('guesses: ' + scene.notes.join(' '));
    detail.textContent = parts.join(' · ');
    item.append(detail);
    list.append(item);
  }
}

// --- matching screenplay characters to designs ---------------------------

let decisions = {};
let bridged = null;

function renderMatchList() {
  const list = document.getElementById('matchList');
  const confirmBtn = document.getElementById('confirmMatchBtn');
  const matchBtn = document.getElementById('matchBtn');
  if (!list) return;

  const characters = registry.list();
  if (!screenplay || !characters.length) {
    list.hidden = true;
    if (confirmBtn) confirmBtn.hidden = true;
    return;
  }

  const plan = planMappings(screenplay, registry);
  list.replaceChildren();
  list.hidden = false;
  if (confirmBtn) confirmBtn.hidden = false;
  if (matchBtn) matchBtn.disabled = false;

  for (const mapping of plan.mappings) {
    const row = document.createElement('div');
    row.className = 'match-row' + (mapping.needsConfirmation ? ' unsure' : '');

    const label = document.createElement('span');
    label.textContent = mapping.screenplayName + (mapping.needsConfirmation ? ' ?' : '');
    row.append(label);

    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Design for ' + mapping.screenplayName);
    const none = document.createElement('option');
    none.value = '';
    none.textContent = '— no design —';
    select.append(none);
    for (const character of characters) {
      const option = document.createElement('option');
      option.value = character.id;
      option.textContent = character.name;
      select.append(option);
    }
    select.value = mapping.registryId || '';
    select.addEventListener('change', () => {
      decisions[mapping.screenplayId] = select.value || null;
      saveCharacters();
    });
    row.append(select);
    list.append(row);
  }
}

function confirmMatches() {
  if (!screenplay) return;
  const out = applyMappings(screenplay, registry, decisions);
  const status = document.getElementById('storyStatus');
  if (!out.ok) {
    if (status) {
      status.textContent = out.errors.join(' ');
      status.style.color = 'var(--bad)';
    }
    return;
  }
  const merged = out.screenplay;
  const check = validateSceneReferences(merged, registry);
  if (status) {
    status.style.color = check.ok ? '' : 'var(--bad)';
    status.textContent = (check.ok ? 'Matches confirmed. ' : '') + (out.warnings.join(' ') || '')
      + (check.ok ? '' : check.errors.join(' '));
  }
  showScreenplay({ ok: true, screenplay: merged });
  // showScreenplay resets the bridge for a new parse, so set it afterwards.
  bridged = merged;
  saveCharacters();
}

function wireStory() {
  const parseBtn = document.getElementById('parseBtn');
  const clearBtn = document.getElementById('clearStoryBtn');
  const box = document.getElementById('storyText');
  const status = document.getElementById('storyStatus');

  if (parseBtn && box) {
    parseBtn.addEventListener('click', () => {
      if (status) status.textContent = 'Reading the story...';
      // Let the button press show before the work starts.
      setTimeout(() => showScreenplay(parseStory(box.value)), 0);
    });
  }
  const matchBtn = document.getElementById('matchBtn');
  if (matchBtn) {
    matchBtn.addEventListener('click', () => {
      renderMatchList();
      setStatus('Choose a design for each character, then tap Confirm matches.');
    });
  }
  const confirmBtn = document.getElementById('confirmMatchBtn');
  if (confirmBtn) confirmBtn.addEventListener('click', () => confirmMatches());

  if (clearBtn && box) {
    clearBtn.addEventListener('click', () => {
      box.value = '';
      const list = document.getElementById('sceneList');
      if (list) list.replaceChildren();
      if (status) {
        status.textContent = 'Write a story in Hindi, Hinglish or English.';
        status.style.color = '';
      }
      screenplay = null;
    });
  }
}

// --- the waveform strip -------------------------------------------------

function showWaveform() {
  const strip = document.getElementById('audioStrip');
  const canvasEl = document.getElementById('waveCanvas');
  if (!strip || !canvasEl) return;
  strip.hidden = false;

  const ctx2 = canvasEl.getContext('2d');
  const columns = audio.waveform(canvasEl.width);
  ctx2.clearRect(0, 0, canvasEl.width, canvasEl.height);
  ctx2.fillStyle = '#b06cf0';
  for (let index = 0; index < columns.length; index++) {
    const height = Math.max(1, columns[index] * canvasEl.height);
    ctx2.fillRect(index, (canvasEl.height - height) / 2, 1, height);
  }
  updateProgress();
}

// --- the debug hook -----------------------------------------------------

window.__anime = {
  get params() { return { ...state.params }; },
  set params(value) {
    const check = validateParams(value);
    if (check.ok) {
      state.params = normaliseParams(value);
      save();
      draw();
    }
  },
  get state() {
    return {
      time: state.time,
      playing: state.playing,
      background: state.background,
      particles: state.particles,
      camera: state.camera,
    };
  },
  state_at(t) {
    return evaluatePose(state.params, t, state.mouth);
  },
  renderAt(t) {
    return renderAt(t);
  },
  setMouth(value) {
    state.mouth = Math.max(0, Math.min(1, Number(value) || 0));
    draw();
  },
  setTime(value) {
    state.time = clock.seek(Number(value) || 0);
    draw();
  },
  get audio() { return audio.info(); },
  get screenplay() { return screenplay; },
  get registry() { return registry; },
  get selectedCharacter() { return selectedCharacter; },
  addCharacterText(text) {
    const parsed = parseCharacterPrompt(text);
    const out = [];
    for (const spec of parsed.characters) out.push(registry.add(spec));
    renderCharacterList();
    return { parsed: parsed.ok, errors: parsed.errors, added: out.map((entry) => entry.ok) };
  },
  selectCharacter(id) {
    selectedCharacter = id;
    renderCharacterList();
    return drawCharacterPreview();
  },
  setExpression(name) {
    selectedExpression = name;
    const select = document.getElementById('expressionSelect');
    if (select) select.value = name;
    return drawCharacterPreview();
  },
  get expression() { return selectedExpression; },
  get lookParts() { return { drawn: DRAWN_PARTS, notDrawn: NOT_DRAWN_PARTS, version: LOOK_VERSION }; },
  selectGabbar() { return this.selectCharacter('CHAR_GABBAR'); },
  get bridged() { return bridged; },
  matchPlan() { return screenplay ? planMappings(screenplay, registry) : null; },
  get animScenes() { return animScenes; },
  get board() { return board; },
  createAnime(text) {
    const box = document.getElementById('simpleStory');
    if (box && text !== undefined) box.value = text;
    return createAnime();
  },
  parseSpec(text) { return parseSpecText(text); },
  makeStoryboard() { return makeStoryboard(); },
  addScene() {
    if (!board) return null;
    board = addScene(board, { title: 'New scene' });
    afterBoardChange();
    return board;
  },
  duplicateScene(index) {
    if (!board) return null;
    board = duplicateScene(board, board.scenes[index].id);
    afterBoardChange();
    return board;
  },
  moveScene(index, direction) {
    if (!board) return null;
    board = moveScene(board, board.scenes[index].id, direction);
    afterBoardChange();
    return board;
  },
  deleteScene(index) {
    if (!board) return null;
    board = deleteScene(board, board.scenes[index].id);
    afterBoardChange();
    return board;
  },
  setSceneDuration(index, seconds) {
    if (!board) return null;
    const out = setDuration(board, board.scenes[index].id, seconds);
    board = out.storyboard;
    afterBoardChange();
    return { board, warnings: out.warnings };
  },
  addLine(index, text) {
    if (!board) return null;
    const scene = board.scenes[index];
    const out = addDialogue(board, scene.id, { text, character: scene.characters[0] || null });
    if (out.ok) board = out.storyboard;
    afterBoardChange();
    return { ok: out.ok, errors: out.errors };
  },
  storyTimeAt(t) {
    if (!board) return null;
    const found = sceneAt(board, t);
    return found ? { index: found.index, local: found.local, total: found.total, fade: fadeAt(board, t) } : null;
  },
  renderStoryAt(t) {
    if (!board) return null;
    const found = storyFrameAt(t, ctx);
    return found ? { index: found.index, local: found.local } : null;
  },
  saveProject() { return saveProject(); },
  get saveState() { return saveState; },
  get progress() { return progress.state; },
  // Read-only snapshot of the frame that was actually drawn.
  frame() {
    return snapshotFrame(lastFrame);
  },
  frameSummary() {
    return frameSummary(lastFrame);
  },
  // Test-only: drive the real blend path in the preview.
  renderPlanFrame(productionPlan, time) {
    const canvas = document.getElementById('stage');
    if (!canvas) return { ok: false, errors: ['No stage canvas.'] };
    const result = renderPlanFrame(productionPlan, time, canvas.getContext('2d'));
    return result.ok
      ? { ok: true, scene: result.scene.id, characters: result.scene.characters.map((c) => c.id), state: result.state }
      : result;
  },
  demoPlan: () => demoPlan(),
  setBodyBlend(from, to, mix) {
    const checked = validateBlend(from, to, mix, isPose);
    if (!checked.ok) return checked;
    // A second request while one is running continues from where the body is,
    // instead of snapping back to the new pair's start.
    // Only a transition that is still in flight can be continued. A finished
    // blend (mix 0 or 1) must never chain, or the next request is corrupted.
    const midFlight = blendOverride && blendOverride.mix > 0 && blendOverride.mix < 1;
    if (midFlight && checked.blend.from === blendOverride.to) {
      const carried = blendOverride.mix + (1 - blendOverride.mix) * checked.blend.mix;
      blendOverride = { from: blendOverride.from, to: checked.blend.to, mix: Math.max(0, Math.min(1, carried)) };
      const shown = drawCharacterPreview();
      return { ok: true, applied: { ...blendOverride }, drew: !!shown, continued: true };
    }
    blendOverride = checked.blend;
    const shown = drawCharacterPreview();
    return { ok: true, applied: { ...blendOverride }, drew: !!shown };
  },
  clearBodyBlend() {
    blendOverride = null;
    drawCharacterPreview();
    return { ok: true };
  },
  get missing() { return pendingMissing.map((entry) => entry.name); },
  createMissingCharacters() { createMissingCharacters(); },
  continueWithoutMissing() { return continueWithoutMissing(); },
  get generating() { return submitGuard.running; },
  selectScene(index) {
    selectedScene = Number(index) || 0;
    renderAnimControls();
    return previewAnimation();
  },
  addKey(t, characterId, expression, pose) {
    const current = animScene();
    if (!current) return null;
    animScenes[selectedScene] = addKeyframe(current, { t, characterId, expression, pose, transition: 0.4 });
    renderAnimControls();
    return animScenes[selectedScene];
  },
  animState(t) { return animScene() ? stateAt(animScene(), t) : null; },
  previewAnimation() { return previewAnimation(); },
  renderSceneFrame(t) {
    const current = animScene();
    if (!current) return null;
    const out = renderSceneFrame(current, t, ctx);
    return { background: out.background.id, camera: out.camera, characters: out.frame.characters.length };
  },
  setBackground(id) {
    const current = bgScene();
    if (!current) return null;
    current.backgroundId = id;
    renderBgControls();
    previewAnimation();
    return current.backgroundId;
  },
  describeBackground(text) { return describeBackground(text); },
  addCameraKey(shot, t) {
    const current = bgScene();
    if (!current) return null;
    const out = stateAt(current, t);
    current.cameraKeys = [...(current.cameraKeys || []), keyForShot(shot, t, out.characters[0] || null)];
    return current.cameraKeys;
  },
  cameraAt(t) {
    const current = bgScene();
    return current ? cameraStateAt(current.cameraKeys || [], t) : null;
  },
  confirmMatches(choices) {
    decisions = { ...(choices || decisions) };
    confirmMatches();
    return bridged;
  },
  parseStory(text) {
    const result = parseStory(text);
    showScreenplay(result);
    return result.screenplay;
  },
  mouthAt(t) { return audio.mouthAtTime(t); },
  exportInfo() {
    return {
      busy: exporting,
      formats: describeFormats((type) => {
        try { return MediaRecorder.isTypeSupported(type); } catch (err) { return false; }
      }),
      estimate: estimateExportBytes(audio.hasAudio() ? audio.info().duration : LOOP_SECONDS),
      frames: frameCount(audio.hasAudio() ? audio.info().duration : LOOP_SECONDS),
    };
  },
  startExport() { return startExport(); },
  cancelExport() { cancelRequested = true; },
  clock() {
    return {
      mode: clock.mode,
      playing: clock.playing,
      position: clock.now(),
      duration: clock.duration,
      progress: clock.progress(),
    };
  },
};

// --- start --------------------------------------------------------------

load();
wire();
wireStory();
wireCharacters();
ensureLibraryCharacter();
wireAnimation();
wireBackground();
wireSimple();
loadCharacters();
renderCharacterList();
renderAnimControls();
renderBgControls();
renderStoryboard();
renderSceneEditor();
loadLastProject();
setToggle(document.getElementById('hairStyleBtn'), state.params.hairStyle === 'bob', 'Hair: bob', 'Hair: long');
setToggle(document.getElementById('particlesBtn'), state.particles, 'Petals', 'No petals');
setToggle(document.getElementById('cameraBtn'), state.camera, 'Camera', 'No camera');
setStatus('Ready.');
draw();
