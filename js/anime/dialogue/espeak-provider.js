// espeak-provider.js - the offline multilingual voice: espeak-ng compiled to
// WASM (GPL-3.0, vendored in vendor/espeak). 2.7 MB total, no model download.
// It speaks Hindi (Devanagari), English and 100+ other languages.

import { buildEnvelope } from './mespeak-provider.js';
import { speechTextFor } from './hinglish.js';

export const ESPEAK_FILES = { script: 'vendor/espeak/espeak-ng.js', data: 'vendor/espeak/espeak-ng.data' };

// espeak-ng ke real parameters: pitch 0-99, rate (words/min), range 0-99, volume 0-200.
// Ye APPROXIMATION hai, emotion-aware TTS nahi.
export const EMOTION_VOICE = {
  normal: { pitch: 50, rate: 175, range: 50, volume: 150 },
  happy: { pitch: 62, rate: 190, range: 62, volume: 165 },
  sad: { pitch: 40, rate: 140, range: 35, volume: 130 },
  angry: { pitch: 56, rate: 200, range: 72, volume: 185 },
  surprised: { pitch: 70, rate: 195, range: 65, volume: 170 },
  whisper: { pitch: 50, rate: 150, range: 20, volume: 55 },
};

export function clampVoice(v) {
  return {
    pitch: Math.max(0, Math.min(99, Math.round(v.pitch))),
    rate: Math.max(80, Math.min(320, Math.round(v.rate))),
    range: Math.max(0, Math.min(99, Math.round(v.range))),
    volume: Math.max(20, Math.min(200, Math.round(v.volume))),
  };
}

// base emotion profile × character profile (pitch/rate multipliers)
export function voiceSettingsFor(expression, profile = {}) {
  const base = EMOTION_VOICE[expression] || EMOTION_VOICE.normal;
  return clampVoice({
    pitch: base.pitch * (Number(profile.pitch) || 1),
    rate: base.rate * (Number(profile.rate) || 1),
    range: base.range,
    volume: base.volume,
  });
}

// Voice names follow espeak-ng: 'hi' Hindi, 'en' English, 'mr' Marathi...
export function espeakVoiceFor(text, fallback = 'hi') {
  const s = String(text || '');
  if (/[\u0900-\u097f]/.test(s)) return fallback === 'en' ? 'hi' : fallback;
  if (/[A-Za-z]/.test(s)) return 'en';
  return fallback;
}

export function createEspeakProvider(options = {}) {
  const base = options.base || '';
  let worker = null;
  let Module = null;
  let loading = null;
  let error = null;

  return {
    id: 'espeak-ng',
    name: 'espeak-ng offline voice (Hindi, English + more)',
    kind: 'offline-tts',
    offline: true,
    needsKey: false,
    canExportBuffer: true,
    note: 'espeak-ng WASM (GPL-3.0), 2.7 MB. Robotic formant voice but real Hindi speech.',
    isAvailable() { return !!worker; },
    getAvailableVoices() { return worker ? [{ name: 'hi', lang: 'hi-IN' }, { name: 'en', lang: 'en-US' }, { name: 'mr', lang: 'mr-IN' }] : []; },
    status() { return { loaded: !!worker, loading: !!loading, error }; },
    async init(onProgress) {
      if (worker) return { ok: true };
      if (loading) return loading;
      loading = (async () => {
        try {
          if (typeof window === 'undefined') throw new Error('No browser window.');
          if (onProgress) onProgress('Loading the offline voice...');
          const mod = await import('../../..' + '/' + base + ESPEAK_FILES.script);
          const createEspeak = mod.default || mod;
          Module = await createEspeak({ locateFile: (f) => base + 'vendor/espeak/' + f });
          worker = new Module.eSpeakNGWorker();
          error = null;
          return { ok: true };
        } catch (e) {
          error = e.message || String(e);
          return { ok: false, reason: error };
        } finally {
          loading = null;
        }
      })();
      return loading;
    },
    async generateSpeech(line, profile = {}) {
      if (!worker) {
        const started = await this.init();
        if (!started.ok) return { ok: false, reason: started.reason };
      }
      const text = String(line && line.text ? line.text : '').trim();
      if (!text) return { ok: false, reason: 'Nothing to speak.' };
      try {
        // Roman Hinglish -> Devanagari for the voice only (subtitle text untouched)
        const speech = speechTextFor(text);
        const spoken = speech.text;
        const voice = profile.voiceName || (speech.language === 'en' ? 'en' : espeakVoiceFor(spoken, 'hi'));
        worker.set_voice(voice);
        const settings = voiceSettingsFor(profile.expression || 'normal', profile);
        if (worker.set_pitch) worker.set_pitch(settings.pitch);
        if (worker.set_rate) worker.set_rate(settings.rate);
        if (worker.set_range) worker.set_range(settings.range);
        if (worker.set_volume) worker.set_volume(settings.volume);
        const chunks = [];
        let total = 0;
        // espeak keeps sending buffers while the callback returns 0
        worker.synthesize(spoken, (audioData) => {
          if (audioData && audioData.length) { chunks.push(audioData); total += audioData.length; }
          return 0;
        });
        if (!total) return { ok: false, reason: 'The voice engine returned no audio.' };
        const pcm = new Float32Array(total);
        let at = 0;
        for (const c of chunks) { for (let i = 0; i < c.length; i += 1) pcm[at + i] = c[i] / 32768; at += c.length; }
        const sampleRate = 22050;
        return { ok: true, pcm, sampleRate, duration: total / sampleRate, envelope: buildEnvelope(pcm, sampleRate, 20), mode: 'offline-tts', voice, speechText: spoken, converted: speech.converted, settings };
      } catch (e) {
        return { ok: false, reason: e.message || String(e) };
      }
    },
    cancel() { /* espeak synthesis is synchronous and short */ },
  };
}
