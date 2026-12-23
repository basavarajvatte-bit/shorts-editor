// executor.js - the whole app: paste production code, RUN, watch, download.
// The app has no brain: it validates the declarative plan and renders it.

import { validateProduction } from './production-format.js';
import { planToScene, demoPlan } from './production-bridge.js';
import { renderSceneFrame } from './main.js';
import { createRegistry } from './character-registry.js';

const code = document.getElementById('code');
const runButton = document.getElementById('run');
const downloadButton = document.getElementById('download');
const statusLine = document.getElementById('status');
const canvas = document.getElementById('stage');
const player = document.getElementById('player');
const registry = createRegistry();
const ctx = canvas.getContext('2d');
const FPS = 24;

let playing = null;
let videoUrl = '';

function say(text, isError = false) {
  statusLine.textContent = text;
  statusLine.className = isError ? 'error' : '';
}

function parse(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return { ok: false, errors: ['Paste production code first.'] };
  let plan;
  try {
    plan = JSON.parse(trimmed);
  } catch (error) {
    return { ok: false, errors: ['This is not valid JSON: ' + error.message] };
  }
  return validateProduction(plan);
}

function drawFrame(plan, time) {
  const built = planToScene(plan, time, { width: canvas.width, height: canvas.height });
  if (!built.ok) return built;
  for (const id of built.scene.characters) {
    if (!registry.has(id)) registry.add({ id, name: id });
  }
  renderSceneFrame(built.scene, built.localTime, ctx);
  return built;
}

// Draw the whole production once, so the user sees it even before export.
function playOnce(plan) {
  const total = validateProduction(plan).duration;
  const started = performance.now();
  const step = () => {
    const seconds = (performance.now() - started) / 1000;
    if (seconds >= total) { drawFrame(plan, Math.max(0, total - 0.05)); playing = null; runButton.disabled = false; return; }
    drawFrame(plan, seconds);
    playing = requestAnimationFrame(step);
  };
  playing = requestAnimationFrame(step);
}

// Records the real canvas to a video file the user can download.
async function record(plan) {
  const total = validateProduction(plan).duration;
  if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
    return { ok: false, error: 'This browser cannot record the canvas, so video export is not available here.' };
  }
  const stream = canvas.captureStream(FPS);
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) return { ok: false, error: 'This browser has no supported video format.' };
  const recorder = new MediaRecorder(stream, { mimeType: type });
  const chunks = [];
  recorder.ondataavailable = (event) => { if (event.data && event.data.size) chunks.push(event.data); };
  const done = new Promise((resolve) => { recorder.onstop = () => resolve(new Blob(chunks, { type })); });
  recorder.start();
  const frames = Math.max(1, Math.round(total * FPS));
  const frameMs = 1000 / FPS;
  const started = performance.now();
  for (let index = 0; index < frames; index++) {
    drawFrame(plan, index / FPS);
    // The recorder runs on wall-clock time, so the frames must be paced to it,
    // or the video comes out shorter than the production.
    const due = started + (index + 1) * frameMs;
    const wait = due - performance.now();
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, wait)));
  }
  recorder.stop();
  const blob = await done;
  return { ok: true, blob, type };
}

runButton.addEventListener('click', async () => {
  const check = parse(code.value);
  if (!check.ok) { say(check.errors.join('\n'), true); return; }
  if (playing) { cancelAnimationFrame(playing); playing = null; }
  runButton.disabled = true;
  downloadButton.disabled = true;
  say('Rendering ' + check.duration.toFixed(1) + ' s ...');
  const blankBox = document.getElementById('blank');
  if (blankBox) blankBox.style.display = 'none';
  canvas.style.display = 'block';
  playOnce(check.plan);
  const result = await record(check.plan);
  if (!result.ok) {
    say(result.error, true);
    runButton.disabled = false;
    return;
  }
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(result.blob);
  player.src = videoUrl;
  player.style.display = 'block';
  canvas.style.display = 'none';
  const blank = document.getElementById('blank');
  if (blank) blank.style.display = 'none';
  downloadButton.disabled = false;
  runButton.disabled = false;
  say('Ready. ' + (result.blob.size / 1024).toFixed(0) + ' KB, ' + check.duration.toFixed(1) + ' s.');
});

downloadButton.addEventListener('click', () => {
  if (!videoUrl) return;
  const link = document.createElement('a');
  link.href = videoUrl;
  link.download = 'anime.webm';
  link.click();
});

code.value = JSON.stringify(demoPlan(), null, 1);
window.executor = { parse, drawFrame, demoPlan };
