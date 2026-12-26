import test from 'node:test';
import assert from 'node:assert';
import { parseWav, buildEnvelope, mouthFromEnvelope, createMeSpeakProvider } from '../js/anime/dialogue/mespeak-provider.js';
import { createVoiceRegistry } from '../js/anime/dialogue/voice-provider.js';

// builds a tiny 16-bit mono WAV: half loud tone, half silence
function fakeWav(rate = 22050, samples = 11025) {
  const buf = new ArrayBuffer(44 + samples * 2);
  const dv = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i += 1) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + samples * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, 'data'); dv.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i += 1) dv.setInt16(44 + i * 2, i < samples / 2 ? Math.sin(i / 5) * 12000 : 0, true);
  return buf;
}

test('a WAV file is read into real PCM samples', () => {
  const parsed = parseWav(fakeWav());
  assert.equal(parsed.sampleRate, 22050);
  assert.equal(parsed.pcm.length, 11025);
  assert.ok(Math.abs(parsed.duration - 0.5) < 0.001);
  assert.ok(Math.max(...parsed.pcm.slice(0, 1000)) > 0.1);
});

test('a broken WAV is rejected with a clear error', () => {
  assert.throws(() => parseWav(new ArrayBuffer(64)), /WAV/i);
});

test('the audio envelope is normalised and follows the sound', () => {
  const parsed = parseWav(fakeWav());
  const { env, frameMs } = buildEnvelope(parsed.pcm, parsed.sampleRate, 20);
  assert.equal(frameMs, 20);
  assert.ok(env.length > 10);
  assert.ok(Math.max(...env) <= 1.0001);
  assert.ok(env[0] > 0.5, 'start should be loud');
  assert.equal(env[env.length - 1], 0, 'the end is silence');
});

test('the mouth opens on loud audio and closes on silence', () => {
  const parsed = parseWav(fakeWav());
  const envelope = buildEnvelope(parsed.pcm, parsed.sampleRate, 20);
  const line = { start: 1, end: 1.5, envelope };
  assert.equal(mouthFromEnvelope(line, 0.5), 0, 'before the line');
  assert.equal(mouthFromEnvelope(line, 2), 0, 'after the line');
  assert.ok(mouthFromEnvelope(line, 1.1) > 0.5, 'loud part should open the mouth');
  assert.equal(mouthFromEnvelope(line, 1.4), 0, 'silent part should close it');
  assert.equal(mouthFromEnvelope({ start: 1, end: 1.5 }, 1.1), 0, 'no envelope, no mouth');
});

test('the offline voice provider reports honestly before loading', async () => {
  const provider = createMeSpeakProvider();
  assert.equal(provider.id, 'mespeak');
  assert.equal(provider.kind, 'offline-tts');
  assert.equal(provider.offline, true);
  assert.equal(provider.canExportBuffer, true);
  assert.equal(provider.isAvailable(), false);
  const started = await provider.init();
  assert.equal(started.ok, false);
  assert.match(started.reason, /browser/i);
});

test('the offline voice refuses Hindi (Devanagari) instead of faking it', async () => {
  const provider = createMeSpeakProvider();
  // pretend it is loaded so the language check runs
  provider.isAvailable = () => true;
  const result = await provider.generateSpeech({ text: 'नमस्ते अमित' }, {});
  assert.equal(result.ok, false);
  assert.match(result.reason, /Hindi/i);
});

test('the registry now lists the offline voice provider', () => {
  const registry = createVoiceRegistry(null);
  const status = registry.status();
  const mespeak = status.find((s) => s.id === 'mespeak');
  assert.ok(mespeak, 'mespeak provider missing');
  assert.equal(mespeak.kind, 'offline-tts');
  assert.equal(mespeak.offline, true);
  assert.equal(mespeak.canExportBuffer, true);
  // in Node nothing is available yet, so nothing is picked
  assert.equal(registry.pick(), null);
});


test('the Mithi provider is listed and reports the real blocker, not a fake success', async () => {
  const registry = createVoiceRegistry(null);
  const mithi = registry.status().find((s) => s.id === 'mithi');
  assert.ok(mithi, 'mithi provider missing');
  assert.equal(mithi.kind, 'offline-tts');
  assert.equal(mithi.available, false);
  assert.match(mithi.note, /OOM|memory/i);
  const provider = registry.get('mithi');
  const result = await provider.generateSpeech({ text: 'नमस्ते' }, {});
  assert.equal(result.ok, false);
  assert.match(result.reason, /not available/i);
});


test('the espeak-ng provider picks Hindi for Devanagari and English for Latin text', async () => {
  const { espeakVoiceFor, createEspeakProvider } = await import('../js/anime/dialogue/espeak-provider.js');
  assert.equal(espeakVoiceFor('नमस्ते अमित'), 'hi');
  assert.equal(espeakVoiceFor('Hello there'), 'en');
  const provider = createEspeakProvider();
  assert.equal(provider.id, 'espeak-ng');
  assert.equal(provider.kind, 'offline-tts');
  assert.equal(provider.offline, true);
  assert.equal(provider.canExportBuffer, true);
  assert.equal(provider.isAvailable(), false);
  const started = await provider.init();
  assert.equal(started.ok, false);
  assert.match(started.reason, /browser/i);
});

test('the registry lists espeak-ng as an offline provider', () => {
  const registry = createVoiceRegistry(null);
  const espeak = registry.status().find((s) => s.id === 'espeak-ng');
  assert.ok(espeak, 'espeak-ng provider missing');
  assert.equal(espeak.kind, 'offline-tts');
  assert.equal(espeak.offline, true);
  assert.equal(espeak.canExportBuffer, true);
});
