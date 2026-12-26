// creator.js - AI + Code Anime Creator: story -> prompt -> pasted code ->
// sandboxed runtime -> 2D animation -> video export.
import { buildPrompt, validateCode, unknownApiCalls, SAMPLE_CODE, API_VERSION } from './anime-script.js';

const storyEl = document.getElementById('story');
const titleEl = document.getElementById('title');
const durationEl = document.getElementById('duration');
const promptEl = document.getElementById('prompt');
const codeEl = document.getElementById('code');
const statusEl = document.getElementById('status');
const infoEl = document.getElementById('info');
const pctEl = document.getElementById('progPct');
const fillEl = document.getElementById('progFill');
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const sandbox = document.getElementById('sandbox');
const outVideo = document.getElementById('out');
const downloadBtn = document.getElementById('download');
const aspectEl = document.getElementById('aspect');

let sandboxReady = false;
let hooksReady = false;
let seq = 0;
let pending = new Map();
let running = false;
let rafId = 0;
let recordStream = null;
let recorder = null;
let chunks = [];
let outputUrl = '';
let outputName = 'anime-script.webm';
let exporting = false;
let startedAt = 0;

function say(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!isError);
}

function setProgress(fraction) {
  const pct = Math.max(0, Math.min(100, Math.round(fraction * 100)));
  pctEl.textContent = pct + '%';
  fillEl.style.width = pct + '%';
  return pct;
}

function dims() {
  return aspectEl.value === 'landscape' ? { width: 1280, height: 720 } : { width: 720, height: 1280 };
}

window.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'sandbox-ready') { sandboxReady = true; return; }
  if (data.type === 'ready') {
    hooksReady = true;
    say('Anime code accepted: ' + data.characters + ' character(s), ' + data.scenes + ' scene(s).');
    return;
  }
  if (data.type === 'frame') {
    const waiter = pending.get(data.id);
    if (waiter) { pending.delete(data.id); waiter(data.bitmap); }
    return;
  }
  if (data.type === 'error') {
    hooksReady = false;
    stopAll();
    say('Code error: ' + data.message, true);
  }
});

// Ask the sandbox for one frame at a time and wait for the bitmap.
function requestFrame(time) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('The sandbox did not answer in time.')); }, 4000);
    pending.set(id, (bitmap) => { clearTimeout(timer); resolve(bitmap); });
    sandbox.contentWindow.postMessage({ type: 'frame', id, time }, '*');
  });
}

function initSandbox(code) {
  hooksReady = false;
  pending.forEach((resolve) => resolve(null));
  pending.clear();
  const { width, height } = dims();
  canvas.width = width;
  canvas.height = height;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  sandbox.contentWindow.postMessage({ type: 'init', code, width, height }, '*');
  return new Promise((resolve) => {
    const started = Date.now();
    const wait = () => {
      if (hooksReady) { resolve(true); return; }
      if (Date.now() - started > 5000) { resolve(false); return; }
      setTimeout(wait, 50);
    };
    wait();
  });
}

function stopAll() {
  running = false;
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
}

function drawBitmap(bitmap) {
  if (!bitmap) return;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
}

async function play({ loop, record }) {
  const code = codeEl.value;
  const check = validateCode(code);
  if (!check.ok) { say(check.errors[0], true); return; }
  if (!sandboxReady) {
    sandbox.contentWindow.postMessage({ type: 'ping' }, '*');
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (!sandboxReady) { say('The animation sandbox is still loading. Tap again in a second.', true); return; }
  }
  stopAll();
  if (record) {
    exporting = true;
    chunks = [];
    recordStream = canvas.captureStream(0);
    recorder = new MediaRecorder(recordStream, { mimeType: 'video/webm;codecs=vp9' });
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = () => {
      exporting = false;
      const blob = new Blob(chunks, { type: 'video/webm' });
      if (outputUrl) URL.revokeObjectURL(outputUrl);
      outputUrl = URL.createObjectURL(blob);
      outVideo.src = outputUrl;
      outVideo.hidden = false;
      downloadBtn.hidden = false;
      const secs = Number(durationEl.value) || 10;
      infoEl.textContent = outputName + ' · ' + secs + ' s · ' + canvas.width + 'x' + canvas.height + ' · ' + Math.round(blob.size / 1024) + ' KB';
      setProgress(1);
      say('Video ready. Tap DOWNLOAD VIDEO.');
      if (recordStream) recordStream.getTracks().forEach((track) => track.stop());
    };
  }
  say('Starting the animation runtime...');
  const ok = await initSandbox(code);
  if (!ok) { say('The code could not be started. Check the error above.', true); exporting = false; return; }
  const duration = Number(durationEl.value) || 10;
  running = true;
  startedAt = performance.now();
  if (record) recorder.start();
  let inFlight = false;

  const tick = async () => {
    if (!running) return;
    const elapsed = (performance.now() - startedAt) / 1000;
    if (elapsed >= duration) {
      running = false;
      setProgress(1);
      if (record) {
        recorder.stop();
        say('Finishing the video...');
      } else {
        say('Animation finished. Tap EXPORT VIDEO to save it.');
      }
      return;
    }
    setProgress(elapsed / duration);
    if (!inFlight) {
      inFlight = true;
      try {
        const bitmap = await requestFrame(elapsed);
        drawBitmap(bitmap);
        if (record && recordStream) {
          const track = recordStream.getVideoTracks()[0];
          if (track && track.requestFrame) track.requestFrame();
        }
      } catch (error) {
        say(error.message, true);
        running = false;
        return;
      }
      inFlight = false;
    }
    if (loop) { rafId = requestAnimationFrame(tick); }
    else { rafId = requestAnimationFrame(tick); }
  };
  rafId = requestAnimationFrame(tick);
}

// ---- buttons ----
document.getElementById('makePrompt').addEventListener('click', () => {
  const built = buildPrompt({ story: storyEl.value, title: titleEl.value, duration: durationEl.value });
  if (!built.ok) { say(built.error, true); promptEl.value = ''; return; }
  promptEl.value = built.prompt;
  setProgress(0.2);
  say('Prompt ready. Copy it into ChatGPT, then paste the code back here. (AnimeScript API ' + API_VERSION + ')');
});

document.getElementById('copyPrompt').addEventListener('click', async () => {
  if (!promptEl.value) { say('Generate the prompt first.', true); return; }
  try {
    await navigator.clipboard.writeText(promptEl.value);
    say('Prompt copied. Paste it into ChatGPT.');
  } catch (error) {
    promptEl.select();
    document.execCommand('copy');
    say('Prompt selected and copied.');
  }
});

document.getElementById('sample1').addEventListener('click', () => { codeEl.value = SAMPLE_CODE.talking; say('Sample 1 loaded. Tap RUN ANIME.'); });
document.getElementById('sample2').addEventListener('click', () => { codeEl.value = SAMPLE_CODE.conversation; say('Sample 2 loaded. Tap RUN ANIME.'); });
document.getElementById('sample3').addEventListener('click', () => { codeEl.value = SAMPLE_CODE.monster; say('Sample 3 loaded. Tap RUN ANIME.'); });
document.getElementById('sample4').addEventListener('click', () => { codeEl.value = SAMPLE_CODE.flying; say('Sample 4 loaded. Tap RUN ANIME.'); });
document.getElementById('clearCode').addEventListener('click', () => { codeEl.value = ''; say('Code cleared.'); });

document.getElementById('validate').addEventListener('click', () => {
  const check = validateCode(codeEl.value);
  if (!check.ok) { say(check.errors.join(' '), true); return; }
  const unknown = unknownApiCalls(codeEl.value);
  if (unknown.length) { say('Unknown api calls: ' + unknown.join(', ') + '. The runtime does not have those.', true); return; }
  setProgress(0.1);
  say('Code looks valid. Tap RUN ANIME.');
});

document.getElementById('run').addEventListener('click', () => { if (!running) play({ loop: false, record: false }); });
document.getElementById('preview').addEventListener('click', () => { if (!running) play({ loop: true, record: false }); });
document.getElementById('stop').addEventListener('click', () => {
  stopAll();
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  exporting = false;
  say('Stopped.');
});

document.getElementById('export').addEventListener('click', () => { if (!running && !exporting) play({ loop: false, record: true }); });

document.getElementById('download').addEventListener('click', () => {
  if (!outputUrl) return;
  const link = document.createElement('a');
  link.href = outputUrl;
  link.download = outputName;
  link.click();
});
