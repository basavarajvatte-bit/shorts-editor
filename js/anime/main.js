// main.js - wires the page to the maths and the drawing.
// Everything drawn is a function of (params, time), so a scrub and an export
// give the same picture.

import { DEFAULT_PARAMS, normaliseParams, evaluatePose, validateParams } from './rig.js';
import { drawScene } from './scene.js';
import { drawCharacter, LOGICAL_W, LOGICAL_H } from './draw.js';
import { cameraAt, driftKeys } from './scene.js';
import { buildSwatches, setToggle, selectOne, setStatus, setTimeLabel, HAIR_COLOURS, EYE_COLOURS } from './ui.js';
import { exportSize, runExport, describeFormats, createExportLock, estimateExportBytes, frameCount } from './recorder.js';
import { createClock } from './clock.js';
import { parseStory } from './story-parser.js';
import { createRegistry } from './character-registry.js';
import { parseCharacterPrompt } from './character-prompt-parser.js';
import { EXPRESSIONS, expressionLabel, applyExpression } from './expression-system.js';
import { paramsFromCharacter, drawDesign, designLimitations } from './character-design.js';
import { planMappings, applyMappings, validateSceneReferences, serialiseMappings } from './character-bridge.js';
import { POSES, poseIds, getPose, poseLimitations } from './pose-system.js';
import { stateAt, drawStateAt, addKeyframe, removeKeyframe, sortKeys, sceneLimitations } from './animation-engine.js';
import { PRESETS, getPreset, presetIds, presetFor, resolveBackground, describeBackground } from './background-system.js';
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
  // The character is drawn a little smaller than the frame and stands low.
  target.translate(LOGICAL_W / 2, LOGICAL_H * 0.62);
  target.scale(0.86, 0.86);
  target.translate(-LOGICAL_W / 2, -LOGICAL_H * 0.62);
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
      const size = exportSize('9:16', 'normal');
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

  const duration = audio.hasAudio() ? audio.info().duration : LOOP_SECONDS;
  const quality = 'normal';
  const size = exportSize('9:16', quality);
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
function openDb() {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open('anime-studio', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('characters')) db.createObjectStore('characters');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch (err) {
      resolve(null);
    }
  });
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

  const pose = evaluatePose(paramsFromCharacter(character, state.params), state.time, 0);
  ctx.save();
  ctx.fillStyle = '#1a1724';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  drawDesign(ctx, drawCharacter, character, pose, {
    expression: selectedExpression,
    params: paramsFromCharacter(character, state.params),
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
export function renderSceneFrame(scene, time, target, options = {}) {
  const width = options.width || LOGICAL_W;
  const height = options.height || LOGICAL_H;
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

  const total = frame.characters.length;
  frame.characters.forEach((entry, index) => {
    const character = registry.get(entry.id);
    if (!character) return;
    const spread = total > 1 ? (index - (total - 1) / 2) * 90 : 0;
    drawDesign(target, drawCharacter, character, entry.draw, {
      expression: entry.expression,
      params: paramsFromCharacter(character, state.params),
      x: entry.x + spread,
      y: entry.y,
      scale: 0.9,
    });
  });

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
  get bridged() { return bridged; },
  matchPlan() { return screenplay ? planMappings(screenplay, registry) : null; },
  get animScenes() { return animScenes; },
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
wireAnimation();
wireBackground();
loadCharacters();
renderCharacterList();
renderAnimControls();
renderBgControls();
setToggle(document.getElementById('hairStyleBtn'), state.params.hairStyle === 'bob', 'Hair: bob', 'Hair: long');
setToggle(document.getElementById('particlesBtn'), state.particles, 'Petals', 'No petals');
setToggle(document.getElementById('cameraBtn'), state.camera, 'Camera', 'No camera');
setStatus('Ready.');
draw();
