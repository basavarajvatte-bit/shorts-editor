// voice-provider.js - the voice (TTS) seam. Nothing here pretends to be a TTS
// engine: each provider says honestly whether it can speak on this device.

import { createMeSpeakProvider } from './mespeak-provider.js';
import { createEspeakProvider } from './espeak-provider.js';

export const PROVIDER_KINDS = ['device-voice', 'offline-tts', 'remote-tts'];

// ---- 1. the browser's own speech voices (device dependent) ----
export function createBrowserSpeechProvider(synth) {
  const speech = synth || (typeof speechSynthesis !== 'undefined' ? speechSynthesis : null);
  const Utterance = typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null;
  return {
    id: 'browser-speech',
    name: 'Browser speech voices (device TTS)',
    kind: 'device-voice',
    offline: true,
    needsKey: false,
    canExportBuffer: false,   // the browser does not give us the audio samples
    isAvailable() {
      if (!speech || !Utterance) return false;
      return this.getAvailableVoices().length > 0;
    },
    getAvailableVoices() {
      if (!speech) return [];
      try { return speech.getVoices() || []; } catch (error) { return []; }
    },
    note: 'Uses the voices installed on this device. The speech cannot be captured into the MP4.',
    // Speaks one line. Returns a small result object; it never fakes success.
    async generateSpeech(line, profile = {}) {
      const voices = this.getAvailableVoices();
      if (!voices.length) {
        return { ok: false, reason: 'This device/browser has no speech voices installed.' };
      }
      const voice = voices.find((v) => v.name === profile.voiceName)
        || voices.find((v) => profile.language && String(v.lang || '').toLowerCase().startsWith(profile.language))
        || voices[0];
      const utterance = new Utterance(String(line.text || ''));
      utterance.voice = voice;
      utterance.lang = voice.lang || profile.language || 'en-IN';
      utterance.pitch = profile.pitch === undefined ? 1 : profile.pitch;
      utterance.rate = profile.rate === undefined ? 1 : profile.rate;
      speech.speak(utterance);
      return { ok: true, mode: 'device-voice', voice: voice.name, canExportBuffer: false };
    },
    cancel() { if (speech) { try { speech.cancel(); } catch (error) { /* ignore */ } } },
  };
}

// ---- 2. offline TTS models that are NOT bundled ----
function unavailableProvider(id, name, kind, note) {
  return {
    id, name, kind, offline: kind !== 'remote-tts', needsKey: kind === 'remote-tts',
    canExportBuffer: false,
    isAvailable() { return false; },
    getAvailableVoices() { return []; },
    note,
    async generateSpeech() { return { ok: false, reason: name + ' is not available here: ' + note }; },
    cancel() {},
  };
}

export const PIPER_PROVIDER = unavailableProvider('piper', 'Piper TTS (offline)', 'offline-tts',
  'No Piper model is bundled: the Hindi voices are tens of MB and no WASM runtime is shipped in this app.');
export const KOKORO_PROVIDER = unavailableProvider('kokoro', 'Kokoro TTS (offline)', 'offline-tts',
  'Not bundled: no model weights or runtime are included in this app.');
export const MITHI_PROVIDER = unavailableProvider('mithi', 'Mithi v1 Edge (offline, 11 Indian languages)', 'offline-tts',
  'Not enabled here: the official browser stack (pyodide + onnxruntime-web + 40.8 MB onnx model) was tested and OOM-killed this sandbox at its 1607 MiB memory limit. See docs/MITHI-INTEGRATION-NOTES.md.');
export const REMOTE_TTS_PROVIDER = unavailableProvider('remote-tts', 'External TTS service', 'remote-tts',
  'Not connected. The app does not send your dialogue to any server.');

export function createVoiceRegistry(synth) {
  const providers = new Map();
  const add = (p) => { providers.set(p.id, p); return p; };
  add(createBrowserSpeechProvider(synth));
  add(createEspeakProvider());
  add(createMeSpeakProvider());
  add(PIPER_PROVIDER);
  add(MITHI_PROVIDER);
  add(KOKORO_PROVIDER);
  add(REMOTE_TTS_PROVIDER);
  return {
    add,
    get(id) { return providers.get(id) || null; },
    list() { return Array.from(providers.values()); },
    // the provider the app will use: the first one that is really available
    pick() { return Array.from(providers.values()).find((p) => p.isAvailable()) || null; },
    status() {
      return Array.from(providers.values()).map((p) => ({
        id: p.id, name: p.name, kind: p.kind, available: p.isAvailable(),
        offline: p.offline, needsKey: p.needsKey, canExportBuffer: p.canExportBuffer, note: p.note,
      }));
    },
  };
}

// ---- voice profiles: one per character, stable across scenes ----
export const VOICE_STYLES = ['young', 'deep', 'female', 'mature'];

export function createVoiceProfile(characterName, index = 0) {
  const name = String(characterName || 'character');
  const styles = VOICE_STYLES;
  const style = styles[Math.abs(index + name.length) % styles.length];
  const pitch = style === 'female' ? 1.25 : style === 'deep' ? 0.75 : style === 'mature' ? 0.85 : 1.1;
  const rate = style === 'young' ? 1.05 : style === 'mature' ? 0.9 : 1;
  return {
    character: name,
    style,
    pitch: Number(pitch.toFixed(2)),
    rate: Number(rate.toFixed(2)),
    voiceName: '',
    language: 'en-IN',
  };
}

export function voiceProfilesFor(names) {
  return (Array.isArray(names) ? names : []).map((name, i) => createVoiceProfile(name, i));
}

// Saved voice profiles (small JSON in localStorage).
const VOICE_KEY = 'anime-studio.voices.v1';

export function saveVoiceProfiles(profiles, area) {
  const store = area || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return { ok: false, error: 'No storage available.' };
  try {
    const data = {};
    for (const p of profiles || []) data[p.character] = p;
    store.setItem(VOICE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: 'Phone storage is full.' };
  }
}

export function loadVoiceProfiles(area) {
  const store = area || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return [];
  try {
    const raw = store.getItem(VOICE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Object.values(data || {}).filter((p) => p && p.character);
  } catch (error) {
    return [];
  }
}

// Emotion -> small rate/pitch tweak (clearly an approximation, not emotion TTS).
export function emotionTweak(expression) {
  switch (expression) {
    case 'angry': return { rate: 1.12, pitch: 0.92 };
    case 'sad': return { rate: 0.88, pitch: 0.95 };
    case 'crying': return { rate: 0.85, pitch: 1.05 };
    case 'happy': case 'laugh': return { rate: 1.06, pitch: 1.1 };
    case 'scared': case 'surprised': return { rate: 1.15, pitch: 1.12 };
    default: return { rate: 1, pitch: 1 };
  }
}
