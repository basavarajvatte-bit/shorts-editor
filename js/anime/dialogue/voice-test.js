// voice-test.js - the small mobile test page for the offline Hindi voice.
import { createEspeakProvider } from './espeak-provider.js';

const statusEl = document.getElementById('vtStatus');
const infoEl = document.getElementById('vtInfo');
const out = document.getElementById('vtOut');

const provider = createEspeakProvider();
let audioCtx = null;

function say(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!isError);
}

async function ensure() {
  if (provider.isAvailable()) return true;
  say('Loading the offline voice engine...');
  const started = await provider.init((m) => say(m));
  if (!started.ok) { say('Voice engine failed: ' + started.reason, true); return false; }
  say('Voice engine ready.');
  return true;
}

function playPcm(pcm, sampleRate) {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const buffer = audioCtx.createBuffer(1, pcm.length, sampleRate);
  buffer.copyToChannel(pcm, 0);
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.connect(audioCtx.destination);
  source.start();
}

async function run(label, text, profile) {
  const ok = await ensure();
  if (!ok) return;
  say('Generating: ' + label + ' ...');
  const result = await provider.generateSpeech({ text }, profile || {});
  if (!result.ok) { say('FAILED (' + label + '): ' + result.reason, true); return; }
  let peak = 0;
  for (let i = 0; i < result.pcm.length; i += 1) { const v = Math.abs(result.pcm[i]); if (v > peak) peak = v; }
  const pass = result.pcm.length > 1000 && peak > 0.02;
  say((pass ? 'PASS' : 'FAIL') + ' — ' + label);
  infoEl.textContent = 'voice: ' + result.voice + ' · sample rate: ' + result.sampleRate + ' Hz · duration: ' + result.duration.toFixed(2)
    + ' s · samples: ' + result.pcm.length + ' · peak: ' + peak.toFixed(3)
    + (result.converted ? ' · Hinglish → Devanagari for the voice: ' + result.speechText : '')
    + ' · settings: pitch ' + result.settings.pitch + ', rate ' + result.settings.rate + ', volume ' + result.settings.volume;
  const btn = document.createElement('button');
  btn.textContent = 'PLAY ' + label;
  btn.className = 'play';
  btn.addEventListener('click', () => playPcm(result.pcm, result.sampleRate));
  out.prepend(btn);
}

document.getElementById('vtHindi').addEventListener('click', () => run('Hindi', 'नमस्ते! आप कैसे हैं? आज हम एक नई कहानी बनाएंगे।', {}));
document.getElementById('vtHinglish').addEventListener('click', () => run('Hinglish', 'Namaste, aap kaise hain? Aaj hum ek nayi kahani banayenge.', {}));
document.getElementById('vtVoiceA').addEventListener('click', () => run('Voice A (Rahul)', 'नमस्ते अमित, तुम कैसे हो?', { pitch: 0.75, rate: 1, expression: 'normal' }));
document.getElementById('vtVoiceB').addEventListener('click', () => run('Voice B (Priya)', 'नमस्ते अमित, तुम कैसे हो?', { pitch: 1.25, rate: 1.05, expression: 'happy' }));
document.getElementById('vtEmotion').addEventListener('click', () => run('Sad emotion', 'मुझे बहुत दुख है।', { expression: 'sad' }));

say('Ready. Tap a sample to generate the voice.');
window.voiceTest = { provider, run };
