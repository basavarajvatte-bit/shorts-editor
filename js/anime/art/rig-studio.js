// rig-studio.js - the Phase 4 animation test studio: pick a character and a
// pose, play or scrub, and see the rigged animation with an optional skeleton
// overlay and ground line.
import { CAST, createCharacterStore } from './character-store.js';
import { POSE_NAMES, createSequence, sequenceNames } from './rig.js';
import { drawRigCharacter } from './rig-draw.js';
import { drawAnimeBackground } from './background.js';

const canvas = document.getElementById('rigCanvas');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('rigStatus');
const charEl = document.getElementById('rigCharacter');
const poseEl = document.getElementById('rigPose');
const viewEl = document.getElementById('rigView');
const speedEl = document.getElementById('rigSpeed');
const timeEl = document.getElementById('rigTime');
const debugEl = document.getElementById('rigDebug');
const groundEl = document.getElementById('rigGround');
const playEl = document.getElementById('rigPlay');
const compareEl = document.getElementById('rigCompare');
const seqEl = document.getElementById('rigSequence');
const store = createCharacterStore();

let characters = [];
let playing = false;
let time = 0;
let last = 0;
let raf = 0;

function say(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!isError);
}

function loadCharacters() {
  const saved = store.load();
  characters = saved.length ? saved : CAST.slice();
}

function fillSelects() {
  charEl.innerHTML = '';
  for (const profile of characters) {
    const option = document.createElement('option');
    option.value = profile.id;
    option.textContent = profile.name;
    charEl.appendChild(option);
  }
  poseEl.innerHTML = '';
  for (const name of POSE_NAMES) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    poseEl.appendChild(option);
  }
}

function currentProfile() {
  return characters.find((c) => c.id === charEl.value) || characters[0];
}

function draw() {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  drawAnimeBackground(ctx, { width: W, height: H, variant: 'day', time, scroll: time * 120 });
  const profile = currentProfile();
  const options = {
    x: W * 0.5, y: H * 0.88, height: H * 0.74,
    pose: poseEl.value, time, speed: Number(speedEl.value) || 1,
    view: viewEl.value, debug: debugEl.checked, showGround: groundEl.checked,
    expression: 'neutral',
    chair: poseEl.value === 'sitChair' || poseEl.value === 'standUp',
  };
  // an action sequence overrides the single pose
  if (seqEl && seqEl.value) {
    const sequence = createSequence(seqEl.value);
    if (sequence) options.angles = sequence.anglesAt(time, 1);
  }
  drawRigCharacter(ctx, profile, options);
  if (compareEl.checked) {
    // before/after: the same character in the rest pose next to the current one
    drawRigCharacter(ctx, profile, {
      x: W * 0.2, y: H * 0.88, height: H * 0.6, pose: 'idle', time: 0, view: viewEl.value,
      expression: 'neutral',
    });
    ctx.fillStyle = '#c9d2e0';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('rest pose', W * 0.2, H * 0.96);
    ctx.fillText(poseEl.value + ' @ ' + time.toFixed(2) + ' s', W * 0.5, H * 0.96);
  }
  timeEl.value = String(Math.min(4.5, time));
}

function frame(now) {
  if (!playing) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt * (Number(speedEl.value) || 1);
  if (time > 4.5) time = 0;
  draw();
  raf = requestAnimationFrame(frame);
}

function start() {
  if (playing) return;
  playing = true;
  last = performance.now();
  playEl.textContent = 'PAUSE';
  raf = requestAnimationFrame(frame);
}

function stop() {
  playing = false;
  playEl.textContent = 'PLAY';
  cancelAnimationFrame(raf);
}

playEl.addEventListener('click', () => { if (playing) stop(); else start(); });
timeEl.addEventListener('input', () => { stop(); time = Number(timeEl.value) || 0; draw(); });
for (const el of [charEl, poseEl, viewEl, speedEl, debugEl, groundEl, compareEl, seqEl]) {
  el.addEventListener('change', () => { draw(); });
}

loadCharacters();
fillSelects();
draw();
say('Rig studio ready — ' + characters.length + ' characters, ' + POSE_NAMES.length + ' poses.');
window.rigStudio = { getTime: () => time, setTime: (t) => { time = t; draw(); }, draw, characters };
