import test from 'node:test';
import assert from 'node:assert';
import { hinglishScore, looksHinglish, toDevanagari, speechTextFor } from '../js/anime/dialogue/hinglish.js';
import { EMOTION_VOICE, voiceSettingsFor, clampVoice } from '../js/anime/dialogue/espeak-provider.js';

test('Roman Hinglish is detected and turned into Devanagari for the voice', () => {
  assert.equal(looksHinglish('Namaste, aap kaise hain?'), true);
  const r = speechTextFor('Namaste, aap kaise hain?');
  assert.equal(r.language, 'hi');
  assert.equal(r.converted, true);
  assert.equal(r.text, 'नमस्ते, आप कैसे हैं?');
});

test('the other Hinglish samples also convert', () => {
  assert.match(speechTextFor('Aaj hum ek nayi kahani banayenge.').text, /आज हम एक नई कहानी बनाएंगे/);
  assert.match(speechTextFor('Tum kahan ja rahe ho?').text, /तुम कहाँ जा रहे हो/);
});

test('names are not corrupted', () => {
  const r = speechTextFor('Mera naam Rahul hai.');
  assert.equal(r.converted, true);
  assert.ok(r.text.includes('Rahul'), r.text);
  assert.ok(r.text.includes('नाम'));
});

test('English is left alone', () => {
  assert.equal(looksHinglish('Hello, how are you?'), false);
  const r = speechTextFor('Hello, how are you?');
  assert.equal(r.language, 'en');
  assert.equal(r.converted, false);
  assert.equal(r.text, 'Hello, how are you?');
});

test('Devanagari is already Hindi and is not touched', () => {
  const r = speechTextFor('नमस्ते, आप कैसे हैं?');
  assert.equal(r.language, 'hi');
  assert.equal(r.converted, false);
  assert.equal(r.text, 'नमस्ते, आप कैसे हैं?');
});

test('punctuation and numbers survive the conversion', () => {
  const r = speechTextFor('Mera naam Rahul hai, aur mera number 123 hai!');
  assert.ok(r.text.includes('123'));
  assert.ok(r.text.includes('!'));
  assert.ok(r.text.includes(','));
});

test('the original text is never changed by the converter', () => {
  const original = 'Aaj hum ek nayi kahani banayenge.';
  const r = speechTextFor(original);
  assert.equal(original, 'Aaj hum ek nayi kahani banayenge.');
  assert.notEqual(r.text, original);
});

test('a low-confidence mixed sentence is not force-converted', () => {
  assert.equal(looksHinglish('The quick brown fox jumps over the lazy dog'), false);
  assert.ok(hinglishScore('The quick brown fox') < 0.4);
});

test('every emotion profile has real espeak parameters', () => {
  for (const name of ['normal', 'happy', 'sad', 'angry', 'surprised', 'whisper']) {
    const v = EMOTION_VOICE[name];
    assert.ok(v, name);
    assert.ok(v.pitch >= 0 && v.pitch <= 99, name + ' pitch');
    assert.ok(v.rate >= 80 && v.rate <= 320, name + ' rate');
    assert.ok(v.volume >= 20 && v.volume <= 200, name + ' volume');
  }
  assert.ok(EMOTION_VOICE.happy.pitch > EMOTION_VOICE.sad.pitch);
  assert.ok(EMOTION_VOICE.whisper.volume < EMOTION_VOICE.normal.volume);
});

test('character profiles change the voice settings', () => {
  const a = voiceSettingsFor('normal', { pitch: 0.75, rate: 1 });
  const b = voiceSettingsFor('normal', { pitch: 1.25, rate: 1.05 });
  assert.notEqual(a.pitch, b.pitch);
  assert.notEqual(a.rate, b.rate);
  assert.ok(b.pitch > a.pitch);
});

test('settings are clamped so speech stays intelligible', () => {
  const v = clampVoice({ pitch: 500, rate: 9999, range: -20, volume: 9999 });
  assert.equal(v.pitch, 99);
  assert.equal(v.rate, 320);
  assert.equal(v.range, 0);
  assert.equal(v.volume, 200);
  const low = voiceSettingsFor('normal', { pitch: 0.01, rate: 0.01 });
  assert.ok(low.rate >= 80 && low.pitch >= 0);
});

test('an unknown emotion falls back to the normal profile', () => {
  assert.deepEqual(voiceSettingsFor('nonsense'), EMOTION_VOICE.normal);
});
