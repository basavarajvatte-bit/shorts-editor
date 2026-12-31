// executor.js - the whole app: paste production code, RUN, watch, download.
// The app has no brain: it validates the declarative plan and renders it.

import { validateProduction } from './production-format.js';
import { planToScene, demoPlan } from './production-bridge.js';
import { renderPlanFrame } from './main.js';
import { validateCode, unknownApiCalls, SAMPLE_CODE } from './anime-script.js';
import { openProjectDb } from './project-store.js';
import { createProductionStore } from './production-store.js';
import { createCharacterStore } from './character-store.js';
import { checkContinuity, continuitySummary } from './character-continuity.js';
import {
  productionFromPlan, productionReport, recoverProduction, reconcileChunks, resumePoint, projectIdForPlan,
} from './production.js';
import { runProduction, encoderAvailable } from './production-runner.js';

const code = document.getElementById('code');
const runButton = document.getElementById('run');
const downloadButton = document.getElementById('download');
const statusLine = document.getElementById('status');
const canvas = document.getElementById('stage');
const player = document.getElementById('player');
const ctx = canvas.getContext('2d');
const FPS = 24;

let playing = null;
let videoUrl = '';

// The production of the plan that was run last, and the IndexedDB store that
// keeps it. Everything the production layer needs is in js/anime/production*.js.
let productionStore = null;
let characterStore = null;
let currentProduction = null;
let lastRun = null;

// Opens the database and says if an unfinished production is waiting.
async function initProduction() {
  try {
    const db = await openProjectDb(window.indexedDB);
    productionStore = createProductionStore(db);
    characterStore = createCharacterStore(db);
    if (!productionStore.available) return;
    // Aarav and Meera are written the first time the Character Library is empty.
    if (characterStore.available) await characterStore.ensureInitialProfiles();
    for (const item of await productionStore.listProductions()) {
      const saved = await productionStore.loadProduction(item.projectId);
      if (!saved.ok || !saved.record || !saved.record.execution) continue;
      const recovered = recoverProduction(saved.record);
      if (!recovered.ok) continue;
      const next = resumePoint(recovered.production.execution);
      if (next) {
        say('Unfinished production "' + item.title + '" found: shot ' + next + ' is next. Paste the same plan and tap RUN to resume.');
        return;
      }
    }
  } catch (error) {
    productionStore = null;
  }
}

function say(text, isError = false) {
  statusLine.textContent = text;
  statusLine.className = isError ? 'error' : '';
}

// The textarea takes two kinds of code:
//   1. AnimeScript JavaScript (function createAnime(api) { ... }) - runs in the sandbox
//   2. the older JSON production plan - kept so old plans still work
function looksLikeJavaScript(text) {
  return /function\s+createAnime\s*\(/.test(text) || /function\s+renderAnime\s*\(/.test(text);
}

function parse(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return { ok: false, errors: ['Paste your anime code first.'] };

  if (looksLikeJavaScript(trimmed)) {
    const check = validateCode(trimmed);
    if (!check.ok) return { ok: false, errors: check.errors };
    try {
      // Compiles only - it does not run. The sandbox is where it actually runs.
      new Function('api', trimmed);
    } catch (error) {
      return { ok: false, errors: ['JavaScript syntax error: ' + error.message] };
    }
    const unknown = unknownApiCalls(trimmed);
    if (unknown.length) {
      return { ok: false, errors: ['This code calls api.' + unknown[0] + ' which does not exist. Check the API list in the prompt.'] };
    }
    return { ok: true, js: true, duration: 10 };
  }

  let plan;
  try {
    plan = JSON.parse(trimmed);
  } catch (error) {
    return { ok: false, errors: ['That is not JSON, and it does not look like anime code either. Paste JavaScript that defines function createAnime(api) and function renderAnime(ctx, time, api).'] };
  }
  const checked = validateProduction(plan);
  return checked.ok ? { ok: true, plan: checked.plan, duration: checked.duration } : checked;
}

// ---- AnimeScript JavaScript path: runs inside the sandboxed iframe ----
const sandboxFrame = document.getElementById('sandbox');
let sandboxReady = false;
let jsReady = false;
let jsDuration = 10;
let jsError = '';
let frameSeq = 0;
const frameWaiters = new Map();

window.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'sandbox-ready') { sandboxReady = true; return; }
  if (data.type === 'ready') { jsReady = true; jsDuration = Number(data.duration) || 10; return; }
  if (data.type === 'frame') {
    const waiter = frameWaiters.get(data.id);
    if (waiter) { frameWaiters.delete(data.id); waiter(data.bitmap); }
    return;
  }
  if (data.type === 'error') { jsError = String(data.message || 'unknown error'); jsReady = false; }
});

function requestJsFrame(time) {
  return new Promise((resolve) => {
    const id = ++frameSeq;
    const timer = setTimeout(() => { frameWaiters.delete(id); resolve(null); }, 4000);
    frameWaiters.set(id, (bitmap) => { clearTimeout(timer); resolve(bitmap); });
    sandboxFrame.contentWindow.postMessage({ type: 'frame', id, time }, '*');
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let stopRequested = false;
let jsRecorder = null;
let runNumber = 0; // a newer run makes an older loop quit

async function runJavaScript(options) {
  const record = !options || options.record !== false;
  const loop = !!(options && options.loop);
  const myRun = ++runNumber;
  stopRequested = false;
  if (!sandboxFrame || !sandboxFrame.contentWindow) {
    say('The animation sandbox did not load.', true);
    return;
  }
  if (!sandboxReady) {
    sandboxFrame.contentWindow.postMessage({ type: 'ping' }, '*');
    await sleep(400);
    if (!sandboxReady) { say('The animation sandbox is still loading. Tap RUN again in a second.', true); return; }
  }
  jsReady = false;
  jsError = '';
  runButton.disabled = true;
  downloadButton.disabled = true;
  say('Starting the animation runtime...');
  sandboxFrame.contentWindow.postMessage({ type: 'init', code: code.value, width: canvas.width, height: canvas.height }, '*');
  for (let i = 0; i < 100 && !jsReady && !jsError; i += 1) await sleep(50);
  if (jsError) { say('Code error: ' + jsError, true); runButton.disabled = false; return; }
  if (!jsReady) { say('The animation did not start. Check the code.', true); runButton.disabled = false; return; }

  const blankBox = document.getElementById('blank');
  if (blankBox) blankBox.style.display = 'none';
  canvas.style.display = 'block';
  player.style.display = 'none';
  downloadButton.disabled = true;

  const total = jsDuration;
  let recorder = null;
  let track = null;
  let chunks = [];
  let done = null;
  if (record) {
    const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) { say('This browser has no supported video format.', true); runButton.disabled = false; return; }
    const stream = canvas.captureStream(0);
    track = stream.getVideoTracks()[0];
    recorder = new MediaRecorder(stream, { mimeType: type });
    jsRecorder = recorder;
    recorder.ondataavailable = (event) => { if (event.data && event.data.size) chunks.push(event.data); };
    done = new Promise((resolve) => { recorder.onstop = () => resolve(new Blob(chunks, { type })); });
    recorder.start();
  }

  let started = performance.now();
  while (true) {
    if (stopRequested || myRun !== runNumber) break;
    let elapsed = (performance.now() - started) / 1000;
    if (elapsed >= total) {
      if (loop && !stopRequested) { started = performance.now(); continue; }
      break;
    }
    say((record ? 'Rendering ' : 'Previewing ') + elapsed.toFixed(1) + ' s of ' + total.toFixed(1) + ' s ...');
    const bitmap = await requestJsFrame(elapsed);
    if (bitmap) { ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close(); }
    if (track && track.requestFrame) track.requestFrame();
  }
  if (myRun !== runNumber) { if (recorder && recorder.state !== 'inactive') recorder.stop(); return; }
  if (!record) {
    runButton.disabled = false;
    say(stopRequested ? 'Stopped.' : 'Preview finished. Tap RUN to record it.');
    return;
  }
  recorder.stop();
  const blob = await done;
  jsRecorder = null;
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(blob);
  player.src = videoUrl;
  player.style.display = 'block';
  canvas.style.display = 'none';
  downloadButton.disabled = false;
  runButton.disabled = false;
  say('Ready. ' + (blob.size / 1024).toFixed(0) + ' KB, ' + total.toFixed(1) + ' s.');
}

// One shared path: the same function the preview uses, so recording cannot
// drift from the preview or use a different character registry.
function drawFrame(plan, time) {
  return renderPlanFrame(plan, time, ctx);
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

// Runs a JSON production plan through the production layer: build the manifest
// and the shot graph, validate them, restore any saved checkpoint, then render
// shot by shot. Every shot that finishes is saved before the next one starts.
async function runPlanProduction(plan) {
  stopRequested = false;
  const projectId = projectIdForPlan(plan);
  // The Character Library: saved profiles and their reference images.
  let profiles = [];
  const referenceAssets = {};
  if (characterStore && characterStore.available) {
    profiles = await characterStore.listProfiles();
    for (const image of await characterStore.listImages()) {
      referenceAssets[image.assetId] = { hash: image.hash, size: image.size, mime: image.mime, status: await characterStore.imageStatus(image.assetId) };
    }
  }
  const built = productionFromPlan(plan, {
    projectId, title: 'Anime Studio plan', width: canvas.width, height: canvas.height, fps: FPS,
    profiles, referenceAssets,
  });
  if (!built.ok) {
    say('This production cannot start:\n' + built.errors.join('\n'), true);
    runButton.disabled = false;
    return;
  }
  // Character identity continuity: metadata must match the library profiles.
  const continuity = checkContinuity({ manifest: built.production.manifest, graph: built.production.graph, profiles, assets: built.production.assets });
  if (!continuity.ok) {
    say('Character identity check failed:\n' + continuity.errors.join('\n'), true);
    runButton.disabled = false;
    return;
  }
  let production = built.production;
  let chunks = {};
  let resumed = false;
  if (productionStore && productionStore.available) {
    const saved = await productionStore.loadProduction(projectId);
    if (saved.ok && saved.record && saved.record.execution) {
      const recovered = recoverProduction(saved.record);
      if (recovered.ok) {
        // The saved checkpoint is only reused while the character identities
        // still match the Character Library (a changed identity starts again).
        const savedContinuity = checkContinuity({ manifest: recovered.production.manifest, graph: recovered.production.graph, profiles, assets: recovered.production.assets });
        if (savedContinuity.ok) {
          production = recovered.production;
          chunks = await productionStore.loadShotChunks(projectId);
          production = reconcileChunks(production, chunks).production;
          const next = resumePoint(production.execution);
          resumed = next !== null && production.execution.status !== 'idle' && Object.values(production.execution.shots).some((shot) => shot.status === 'done');
          if (resumed) say('Resuming production at shot ' + next + ' ...');
        }
      }
    }
  }
  currentProduction = production;
  // The whole production record is saved before the first shot: manifest,
  // shot specification, shot graph, asset registry and the checkpoint.
  if (productionStore && productionStore.available) {
    const saved = await productionStore.saveProduction(production);
    if (!saved.ok) say('The production could not be saved (' + saved.errors[0] + '). Rendering will go on without saving.', true);
  }
  if (continuity.warnings.length) say('Note: ' + continuity.warnings.join(' '));
  const blankBox = document.getElementById('blank');
  if (blankBox) blankBox.style.display = 'none';
  canvas.style.display = 'block';
  player.style.display = 'none';

  if (!encoderAvailable()) {
    // No WebCodecs: the older real-time recorder, unchanged.
    return runPlanFallback(plan);
  }

  const result = await runProduction({
    canvas,
    production,
    drawFrame: (time) => drawFrame(plan, time),
    fps: FPS,
    store: productionStore,
    projectId,
    savedChunks: chunks,
    shouldStop: () => stopRequested,
    onStatus: (text) => say(text),
    onState: (state) => { currentProduction = state; },
  });
  currentProduction = result.production || production;
  lastRun = { ok: result.ok, restored: result.restored || { shots: [], chunks: 0 } };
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
  downloadButton.disabled = false;
  runButton.disabled = false;
  if (productionStore && productionStore.available) await productionStore.saveProduction(currentProduction);
  const report = productionReport(currentProduction);
  say('Ready. ' + (result.blob.size / 1024).toFixed(0) + ' KB, ' + report.completedShots + ' of ' + report.shotCount + ' shots.'
    + ' Characters: ' + (currentProduction.manifest.characters || []).map((c) => c.name).join(', ') + '. '
    + continuitySummary(continuity));
}

// The old path, used only when the browser has no WebCodecs encoder.
async function runPlanFallback(plan) {
  say('Rendering ' + validateProduction(plan).duration.toFixed(1) + ' s ...');
  playOnce(plan);
  const result = await record(plan);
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
  say('Ready. ' + (result.blob.size / 1024).toFixed(0) + ' KB, ' + validateProduction(plan).duration.toFixed(1) + ' s.');
}

runButton.addEventListener('click', async () => {
  const check = parse(code.value);
  if (!check.ok) { say(check.errors.join('\n'), true); return; }
  if (check.js) { await runJavaScript({ record: true }); return; }
  if (playing) { cancelAnimationFrame(playing); playing = null; }
  runButton.disabled = true;
  downloadButton.disabled = true;
  await runPlanProduction(check.plan);
});

downloadButton.addEventListener('click', () => {
  if (!videoUrl) return;
  const link = document.createElement('a');
  link.href = videoUrl;
  link.download = 'anime.webm';
  link.click();
});

// Start with the rooftop story sample so the first run has a visible example.
code.value = SAMPLE_CODE.rooftop;
// The preview hook lets a test compare the same run's canvas against the
// recorded video. It only draws; it decides nothing.
window.executor = {
  parse, drawFrame, demoPlan, canvas,
  production: () => currentProduction,
  productionReport: () => (currentProduction ? productionReport(currentProduction) : null),
  lastRun: () => lastRun,
  store: () => productionStore,
  characters: () => characterStore,
};
say('The Last Promise sample is ready. Tap RUN to render and export it.');

initProduction();


// ---- extra buttons: load the Hanuman sample, preview, stop ----
const sampleButton = document.getElementById('sample');
const previewButton = document.getElementById('preview');
const stopButton = document.getElementById('stop');

if (sampleButton) {
  sampleButton.addEventListener('click', () => {
    code.value = SAMPLE_CODE.flying;
    say('Hanuman Ji sample loaded. Tap RUN to record it or PREVIEW to watch it.');
  });
}
if (previewButton) {
  previewButton.addEventListener('click', async () => {
    const check = parse(code.value);
    if (!check.ok) { say(check.errors.join('\n'), true); return; }
    if (!check.js) { say('Preview is for anime code. For a JSON plan tap RUN.', true); return; }
    await runJavaScript({ record: false, loop: true });
  });
}
if (stopButton) {
  stopButton.addEventListener('click', () => {
    stopRequested = true;
    if (jsRecorder && jsRecorder.state !== 'inactive') jsRecorder.stop();
    if (playing) { cancelAnimationFrame(playing); playing = null; }
    runButton.disabled = false;
    say('Stopped.');
  });
}
