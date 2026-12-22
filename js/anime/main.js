// main.js - wires the page to the maths and the drawing.
// Everything drawn is a function of (params, time), so a scrub and an export
// give the same picture.

import { DEFAULT_PARAMS, normaliseParams, evaluatePose, validateParams } from './rig.js';
import { drawScene } from './scene.js';
import { drawCharacter, LOGICAL_W, LOGICAL_H } from './draw.js';
import { cameraAt, driftKeys } from './scene.js';
import { buildSwatches, setToggle, selectOne, setStatus, setTimeLabel, HAIR_COLOURS, EYE_COLOURS } from './ui.js';
import { exportSize } from './recorder.js';

const STORE_KEY = 'anime-studio-a1';
const LOOP_SECONDS = 12;

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d', { alpha: false });

const state = {
  params: { ...DEFAULT_PARAMS },
  background: 'sunset_hills',
  particles: true,
  camera: true,
  playing: false,
  time: 0,
  mouth: 0,
};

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
  renderAt(state.time);
  setTimeLabel(state.time);
}

// --- the clock ----------------------------------------------------------

let rafHandle = null;
let lastStamp = 0;

function tick(stamp) {
  if (!state.playing) return;
  const delta = lastStamp ? Math.min(0.1, (stamp - lastStamp) / 1000) : 0;
  lastStamp = stamp;
  state.time = (state.time + delta) % LOOP_SECONDS;
  const scrubber = document.getElementById('scrubber');
  if (scrubber) scrubber.value = String(Math.round(state.time * 1000));
  draw();
  rafHandle = requestAnimationFrame(tick);
}

function setPlaying(on) {
  state.playing = on;
  setToggle(document.getElementById('playBtn'), on, 'Pause', 'Play');
  if (on) {
    lastStamp = 0;
    rafHandle = requestAnimationFrame(tick);
  } else if (rafHandle) {
    cancelAnimationFrame(rafHandle);
    rafHandle = null;
  }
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
      setPlaying(false);
      state.time = Number(scrubber.value) / 1000;
      draw();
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
    state.time = Number(value) || 0;
    draw();
  },
};

// --- start --------------------------------------------------------------

load();
wire();
setToggle(document.getElementById('hairStyleBtn'), state.params.hairStyle === 'bob', 'Hair: bob', 'Hair: long');
setToggle(document.getElementById('particlesBtn'), state.particles, 'Petals', 'No petals');
setToggle(document.getElementById('cameraBtn'), state.camera, 'Camera', 'No camera');
setStatus('Ready.');
draw();
