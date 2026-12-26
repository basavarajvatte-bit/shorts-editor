// espeak-provider.js - the offline multilingual voice: espeak-ng compiled to
// WASM (GPL-3.0, vendored in vendor/espeak). 2.7 MB total, no model download.
// It speaks Hindi (Devanagari), English and 100+ other languages.

import { buildEnvelope } from './mespeak-provider.js';

export const ESPEAK_FILES = { script: 'vendor/espeak/espeak-ng.js', data: 'vendor/espeak/espeak-ng.data' };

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
        const voice = profile.voiceName || espeakVoiceFor(text, profile.language && profile.language.startsWith('hi') ? 'hi' : 'hi');
        worker.set_voice(voice);
        const chunks = [];
        let total = 0;
        // espeak keeps sending buffers while the callback returns 0
        worker.synthesize(text, (audioData) => {
          if (audioData && audioData.length) { chunks.push(audioData); total += audioData.length; }
          return 0;
        });
        if (!total) return { ok: false, reason: 'The voice engine returned no audio.' };
        const pcm = new Float32Array(total);
        let at = 0;
        for (const c of chunks) { for (let i = 0; i < c.length; i += 1) pcm[at + i] = c[i] / 32768; at += c.length; }
        const sampleRate = 22050;
        return { ok: true, pcm, sampleRate, duration: total / sampleRate, envelope: buildEnvelope(pcm, sampleRate, 20), mode: 'offline-tts', voice };
      } catch (e) {
        return { ok: false, reason: e.message || String(e) };
      }
    },
    cancel() { /* espeak synthesis is synchronous and short */ },
  };
}
