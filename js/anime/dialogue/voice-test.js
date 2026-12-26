// voice-test.js - the mobile test page for the offline Hindi voice (Android friendly).
import { createEspeakProvider } from './espeak-provider.js';
import { buildDiagnostic, createPlaybackGate } from './diagnostic.js';

const statusEl = document.getElementById('vtStatus');
const infoEl = document.getElementById('vtInfo');
const out = document.getElementById('vtOut');
const diagEl = document.getElementById('vtDiag');
const copyBtn = document.getElementById('vtCopy');
const stopBtn = document.getElementById('vtStop');

const provider = createEspeakProvider();
const gate = createPlaybackGate();
let audioCtx = null;
let source = null;
let busy = false;
const diag = { engineReady: false, lastAction: 'none', lastResult: 'none', error: 'none' };

function say(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!isError);
  diag.lastResult = text;
}

function refreshDiag() {
  diag.userAgent = navigator.userAgent;
  diag.viewport = window.innerWidth + 'x' + window.innerHeight;
  diag.online = navigator.onLine;
  diag.time = new Date().toISOString();
  diagEl.value = buildDiagnostic(diag);
}

function stopAudio() {
  gate.stop();
  if (source) { try { source.stop(); } catch (e) { /* already stopped */ } source = null; }
}

async function ensure() {
  if (provider.isAvailable()) return true;
  say('Loading the offline voice engine...');
  diag.lastAction = 'load engine';
  const started = await provider.init((m) => say(m));
  if (!started.ok) { diag.error = started.reason; say('Voice engine failed: ' + started.reason, true); refreshDiag(); return false; }
  diag.engineReady = true;
  say('Voice engine ready.');
  refreshDiag();
  return true;
}

async function playPcm(pcm, sampleRate) {
  // Android Chrome needs a user gesture before audio starts
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') await audioCtx.resume();
  stopAudio();
  const buffer = audioCtx.createBuffer(1, pcm.length, sampleRate);
  buffer.copyToChannel(pcm, 0);
  const node = audioCtx.createBufferSource();
  node.buffer = buffer;
  node.connect(audioCtx.destination);
  node.onended = () => { if (source === node) source = null; };
  source = node;
  gate.start(() => { try { node.stop(); } catch (e) { /* ignore */ } });
  node.start();
}

async function run(label, text, profile) {
  if (busy) { say('Please wait — the previous voice is still being generated.'); return; }
  busy = true;
  try {
    const ok = await ensure();
    if (!ok) return;
    diag.lastAction = label;
    say('Generating: ' + label + ' ...');
    const result = await provider.generateSpeech({ text }, profile || {});
    if (!result.ok) { diag.error = result.reason; say('FAILED (' + label + '): ' + result.reason, true); refreshDiag(); return; }
    let peak = 0;
    for (let i = 0; i < result.pcm.length; i += 1) { const v = Math.abs(result.pcm[i]); if (v > peak) peak = v; }
    diag.sampleRate = result.sampleRate;
    diag.duration = result.duration;
    diag.samples = result.pcm.length;
    diag.peak = peak;
    diag.error = 'none';
    const pass = result.pcm.length > 1000 && peak > 0.02;
    say((pass ? 'PASS' : 'FAIL') + ' — ' + label);
    infoEl.textContent = 'voice: ' + result.voice + ' · sample rate: ' + result.sampleRate + ' Hz · duration: ' + result.duration.toFixed(2)
      + ' s · samples: ' + result.pcm.length + ' · peak: ' + peak.toFixed(3)
      + (result.converted ? ' · Hinglish → Devanagari: ' + result.speechText : '')
      + ' · settings: pitch ' + result.settings.pitch + ', rate ' + result.settings.rate + ', volume ' + result.settings.volume;
    const btn = document.createElement('button');
    btn.textContent = 'PLAY ' + label;
    btn.className = 'play';
    btn.addEventListener('click', () => { playPcm(result.pcm, result.sampleRate).catch((e) => say('Play failed: ' + e.message, true)); });
    out.prepend(btn);
    refreshDiag();
    await playPcm(result.pcm, result.sampleRate);
  } catch (error) {
    diag.error = String(error && error.message || error);
    say('ERROR (' + label + '): ' + diag.error, true);
    refreshDiag();
  } finally {
    busy = false;
  }
}

document.getElementById('vtHindi').addEventListener('click', () => run('Hindi', 'नमस्ते! आप कैसे हैं? आज हम एक नई कहानी बनाएंगे।', {}));
document.getElementById('vtHinglish').addEventListener('click', () => run('Hinglish', 'Namaste, aap kaise hain? Aaj hum ek nayi kahani banayenge.', {}));
document.getElementById('vtVoiceA').addEventListener('click', () => run('Rahul', 'नमस्ते अमित, तुम कैसे हो?', { pitch: 0.75, rate: 1, expression: 'normal' }));
document.getElementById('vtVoiceB').addEventListener('click', () => run('Amit', 'नमस्ते अमित, तुम कैसे हो?', { pitch: 1.25, rate: 1.05, expression: 'normal' }));
document.getElementById('vtHappy').addEventListener('click', () => run('Happy', 'आज हमारी टीम जीत गई!', { expression: 'happy' }));
document.getElementById('vtSad').addEventListener('click', () => run('Sad', 'मुझे बहुत दुख है।', { expression: 'sad' }));
stopBtn.addEventListener('click', () => { stopAudio(); say('Stopped.'); diag.lastAction = 'stop'; refreshDiag(); });
copyBtn.addEventListener('click', async () => {
  refreshDiag();
  diagEl.select();
  try { await navigator.clipboard.writeText(diagEl.value); say('Diagnostic copied.'); }
  catch (e) { say('Copy failed — the text is selected, copy it by hand.'); }
});

// the page going to the background stops the audio (Android tab switch)
document.addEventListener('visibilitychange', () => { if (document.hidden) { stopAudio(); say('Paused (page in background).'); } });
window.addEventListener('pagehide', stopAudio);
window.addEventListener('error', (e) => { diag.error = e.message || 'script error'; refreshDiag(); });

say('Ready. Tap a sample to generate the voice.');
refreshDiag();
window.voiceTest = { provider, run, stop: stopAudio, diag };
