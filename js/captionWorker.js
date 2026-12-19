// captionWorker.js - runs Whisper with transformers.js inside a module worker,
// so the page stays responsive while it thinks.
//
// Messages in:  { type: 'load', model, device }
//               { type: 'run', audio: Float32Array, sampleRate, language, task }
// Messages out: { type: 'status', text }
//               { type: 'progress', phase, progress, loaded, total, file }
//               { type: 'ready' }
//               { type: 'result', words, text }
//               { type: 'error', message }

import { pipeline, env } from '../vendor/transformers.js';

const CHUNK_SECONDS = 30;
const STRIDE_SECONDS = 5;

// Everything comes from our own site except the model files.
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.useBrowserCache = true; // model files are kept in Cache Storage for next time

const vendorBase = new URL('../vendor/', self.location.href).href;
env.backends.onnx.wasm.wasmPaths = {
  mjs: vendorBase + 'ort-wasm-simd-threaded.jsep.mjs',
  wasm: vendorBase + 'ort-wasm-simd-threaded.jsep.wasm',
};

let transcriber = null;
let loadedKey = '';

function post(message) {
  self.postMessage(message);
}

function describe(error) {
  const text = String((error && error.message) || error || 'unknown error');
  if (/fetch|network|Failed to fetch|Load failed/i.test(text)) {
    return 'Could not download the model. Check your internet connection and try again.';
  }
  if (/memory|allocat|OOM/i.test(text)) {
    return 'The phone ran out of memory. Try the Tiny model or a shorter video.';
  }
  if (/not supported|WebAssembly|Worker/i.test(text)) {
    return 'This browser cannot run the speech model. Try a newer Chrome.';
  }
  return text;
}

// WebGPU only helps when there is a real adapter. Asking first avoids a
// failed start that would leave the runtime in a bad state.
async function hasWebGPU() {
  try {
    if (!navigator.gpu || typeof navigator.gpu.requestAdapter !== 'function') return false;
    const adapter = await navigator.gpu.requestAdapter();
    return !!adapter;
  } catch (error) {
    return false;
  }
}

async function loadModel(model, device) {
  const key = model + '|' + device;
  if (transcriber && loadedKey === key) {
    post({ type: 'ready' });
    return;
  }

  transcriber = null;
  loadedKey = '';

  const build = async (useDevice) => pipeline('automatic-speech-recognition', model, {
    dtype: 'q8',
    device: useDevice,
    progress_callback: (progress) => {
      post({
        type: 'progress',
        phase: 'download',
        file: progress.file || '',
        progress: progress.progress || 0,
        loaded: progress.loaded || 0,
        total: progress.total || 0,
      });
    },
  });

  if (device === 'webgpu' && await hasWebGPU()) {
    try {
      transcriber = await build('webgpu');
      loadedKey = key;
      post({ type: 'status', text: 'Using the graphics chip (WebGPU).' });
      post({ type: 'ready' });
      return;
    } catch (error) {
      post({ type: 'status', text: 'WebGPU did not work, using the processor instead.' });
      transcriber = null;
    }
  } else if (device === 'webgpu') {
    post({ type: 'status', text: 'No graphics chip available, using the processor.' });
  }

  transcriber = await build('wasm');
  loadedKey = model + '|wasm';
  post({ type: 'ready' });
}

// One chunk of audio -> words with times relative to the chunk.
async function transcribeChunk(samples, language, task) {
  const base = { chunk_length_s: 0, stride_length_s: 0 };
  if (language) base.language = language;
  if (task) base.task = task;

  try {
    const out = await transcriber(samples, { ...base, return_timestamps: 'word' });
    const chunks = out && out.chunks ? out.chunks : [];
    const words = [];
    for (const chunk of chunks) {
      const text = String(chunk.text || '').trim();
      if (!text) continue;
      const stamp = chunk.timestamp || [0, 0];
      words.push({
        text,
        start: Number(stamp[0]) || 0,
        end: Number.isFinite(stamp[1]) ? Number(stamp[1]) : (Number(stamp[0]) || 0),
      });
    }
    return { words, text: out.text || '', wordLevel: true };
  } catch (error) {
    // Some exports have no cross attentions: use chunk level and split later.
    const out = await transcriber(samples, { ...base, return_timestamps: true });
    const chunks = out && out.chunks ? out.chunks : [];
    return {
      words: chunks.map((chunk) => ({
        text: String(chunk.text || '').trim(),
        start: Number((chunk.timestamp || [0, 0])[0]) || 0,
        end: Number((chunk.timestamp || [0, 0])[1]) || 0,
      })),
      text: out.text || '',
      wordLevel: false,
    };
  }
}

async function run(msg) {
  const audio = msg.audio;
  const rate = Number(msg.sampleRate) || 16000;
  const totalSeconds = audio.length / rate;

  const words = [];
  let chunkStart = 0;
  let first = true;
  let wordLevel = true;

  while (chunkStart < totalSeconds) {
    const chunkEnd = Math.min(chunkStart + CHUNK_SECONDS, totalSeconds);
    const from = Math.round(chunkStart * rate);
    const to = Math.round(chunkEnd * rate);
    const slice = audio.subarray(from, to);

    const out = await transcribeChunk(slice, msg.language, msg.task);
    if (first) {
      wordLevel = out.wordLevel;
      first = false;
    }

    // With a stride, keep only the words that start before the next chunk,
    // so nothing is heard twice.
    const nextStart = chunkStart + CHUNK_SECONDS - STRIDE_SECONDS;
    const keepUntil = chunkEnd >= totalSeconds ? Infinity : nextStart;

    for (const word of out.words) {
      const start = chunkStart + word.start;
      const end = chunkStart + Math.max(word.end, word.start);
      if (start >= keepUntil) continue;
      words.push({ text: word.text, start, end: Math.min(end, totalSeconds) });
    }

    post({
      type: 'progress',
      phase: 'transcribe',
      progress: Math.min(1, chunkEnd / Math.max(totalSeconds, 0.001)),
      seconds: chunkEnd,
      totalSeconds,
    });

    if (chunkEnd >= totalSeconds) break;
    chunkStart = nextStart;
  }

  post({ type: 'result', words, wordLevel });
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  try {
    if (msg.type === 'load') {
      await loadModel(msg.model, msg.device === 'webgpu' ? 'webgpu' : 'wasm');
      return;
    }
    if (msg.type === 'run') {
      if (!transcriber) {
        post({ type: 'error', message: 'The model is not loaded yet.' });
        return;
      }
      await run(msg);
      return;
    }
  } catch (error) {
    post({ type: 'error', message: describe(error) });
  }
};
