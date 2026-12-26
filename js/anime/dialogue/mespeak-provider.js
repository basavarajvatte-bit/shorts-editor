// mespeak-provider.js - the offline voice provider: meSpeak (eSpeak compiled to
// asm.js, GPL-3.0, vendored in vendor/mespeak). It returns real PCM samples.
// English (en-us) only: there is no Hindi voice in this build.

export const MESPEAK_FILES = {
  script: 'vendor/mespeak/mespeak.js',
  config: 'vendor/mespeak/mespeak_config.json',
  voice: 'vendor/mespeak/en-us.json',
};

// Reads a 16-bit PCM WAV file into a Float32Array (mono mix).
export function parseWav(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  const tag = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (tag !== 'RIFF') throw new Error('The speech data is not a WAV file.');
  let pos = 12;
  let rate = 22050;
  let channels = 1;
  let bits = 16;
  let dataStart = -1;
  let dataSize = 0;
  while (pos + 8 <= arrayBuffer.byteLength) {
    const id = String.fromCharCode(dv.getUint8(pos), dv.getUint8(pos + 1), dv.getUint8(pos + 2), dv.getUint8(pos + 3));
    const size = dv.getUint32(pos + 4, true);
    if (id === 'fmt ') {
      channels = dv.getUint16(pos + 10, true);
      rate = dv.getUint32(pos + 12, true);
      bits = dv.getUint16(pos + 22, true);
    } else if (id === 'data') {
      dataStart = pos + 8;
      dataSize = size;
      break;
    }
    pos += 8 + size + (size % 2);
  }
  if (dataStart < 0 || bits !== 16) throw new Error('Unsupported WAV layout.');
  const samples = Math.floor(dataSize / 2);
  const out = new Float32Array(Math.floor(samples / channels));
  for (let i = 0; i < out.length; i += 1) {
    let sum = 0;
    for (let c = 0; c < channels; c += 1) sum += dv.getInt16(dataStart + (i * channels + c) * 2, true) / 32768;
    out[i] = sum / channels;
  }
  return { pcm: out, sampleRate: rate, duration: out.length / rate };
}

// RMS envelope of a PCM buffer in small frames (for audio-driven lip-sync).
export function buildEnvelope(pcm, sampleRate, frameMs = 20) {
  const frame = Math.max(1, Math.round((sampleRate * frameMs) / 1000));
  const count = Math.max(1, Math.ceil(pcm.length / frame));
  const env = new Float32Array(count);
  let peak = 0;
  for (let f = 0; f < count; f += 1) {
    let sum = 0;
    const start = f * frame;
    const end = Math.min(pcm.length, start + frame);
    for (let i = start; i < end; i += 1) sum += pcm[i] * pcm[i];
    const rms = Math.sqrt(sum / Math.max(1, end - start));
    env[f] = rms;
    if (rms > peak) peak = rms;
  }
  if (peak > 0) for (let f = 0; f < count; f += 1) env[f] = env[f] / peak;
  return { env, frameMs };
}

// Mouth opening (0..1) at a time inside a line, from the real audio envelope.
export function mouthFromEnvelope(line, time) {
  if (!line || !line.envelope || line.start === undefined) return 0;
  const t = Number(time) || 0;
  if (t < line.start || t >= line.end) return 0;
  const { env, frameMs } = line.envelope;
  const local = t - line.start;
  const index = Math.floor((local * 1000) / frameMs);
  if (index < 0 || index >= env.length) return 0;
  const v = env[index];
  // a small floor so silence really closes the mouth
  return v < 0.06 ? 0 : Math.min(1, v * 1.15);
}

export function createMeSpeakProvider(options = {}) {
  const base = options.base || '';
  const files = {
    script: base + MESPEAK_FILES.script,
    config: base + MESPEAK_FILES.config,
    voice: base + MESPEAK_FILES.voice,
  };
  let loaded = false;
  let loading = null;
  let error = null;

  const waitFor = (check, ms) => new Promise((resolve) => {
    const t0 = Date.now();
    const id = setInterval(() => {
      if (check() || Date.now() - t0 > ms) { clearInterval(id); resolve(!!check()); }
    }, 40);
  });

  return {
    id: 'mespeak',
    name: 'meSpeak offline voice (English)',
    kind: 'offline-tts',
    offline: true,
    needsKey: false,
    canExportBuffer: true,
    note: 'Offline eSpeak build (GPL-3.0). English voice only — no Hindi voice is bundled.',
    isAvailable() { return loaded; },
    getAvailableVoices() { return loaded ? [{ name: 'en-us', lang: 'en-US' }] : []; },
    status() { return { loaded, loading: !!loading, error }; },
    async init(onProgress) {
      if (loaded) return { ok: true };
      if (loading) return loading;
      loading = (async () => {
        try {
          if (typeof window === 'undefined') throw new Error('No browser window.');
          if (typeof window.meSpeak === 'undefined') {
            if (onProgress) onProgress('Loading the offline voice engine...');
            await new Promise((resolve, reject) => {
              const script = document.createElement('script');
              script.src = files.script;
              script.onload = () => resolve();
              script.onerror = () => reject(new Error('The offline voice engine could not be loaded.'));
              document.head.appendChild(script);
            });
          }
          if (onProgress) onProgress('Loading the voice data...');
          window.meSpeak.loadConfig(files.config);
          const configOk = await waitFor(() => window.meSpeak.isConfigLoaded(), 15000);
          if (!configOk) throw new Error('The voice configuration did not load.');
          window.meSpeak.loadVoice(files.voice);
          await waitFor(() => window.meSpeak.isVoiceLoaded(), 4000);
          loaded = true;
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
    // Real speech: returns PCM samples, or an error.
    async generateSpeech(line, profile = {}) {
      const text = String(line && line.text ? line.text : '');
      if (!text.trim()) return { ok: false, reason: 'Nothing to speak.' };
      // checked first: this build has no Hindi voice, so say so before loading
      if (/[\u0900-\u097f]/.test(text)) {
        return { ok: false, reason: 'The offline voice has no Hindi (Devanagari) voice in this build.' };
      }
      if (!loaded) {
        const started = await this.init();
        if (!started.ok) return { ok: false, reason: started.reason };
      }
      try {
        const pitch = Math.round(50 * (Number(profile.pitch) || 1));
        const speed = Math.round(175 * (Number(profile.rate) || 1));
        const wav = window.meSpeak.speak(text, {
          rawdata: 'arraybuffer',
          amplitude: 100,
          pitch: Math.max(0, Math.min(99, pitch)),
          speed: Math.max(80, Math.min(450, speed)),
          wordgap: 0,
        });
        if (!wav || !wav.byteLength) return { ok: false, reason: 'The voice engine returned no audio.' };
        const parsed = parseWav(wav);
        const envelope = buildEnvelope(parsed.pcm, parsed.sampleRate, 20);
        return { ok: true, pcm: parsed.pcm, sampleRate: parsed.sampleRate, duration: parsed.duration, envelope, mode: 'offline-tts' };
      } catch (e) {
        return { ok: false, reason: e.message || String(e) };
      }
    },
    cancel() { try { if (typeof window !== 'undefined' && window.meSpeak && window.meSpeak.stop) window.meSpeak.stop(); } catch (e) { /* ignore */ } },
  };
}
