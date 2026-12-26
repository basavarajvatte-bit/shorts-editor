import test from 'node:test';
import assert from 'node:assert';
import { detectLanguage, parseDialogueLines, estimateLineDuration, timeDialogue, activeLineAt, mouthOpenAt, visemeAt, VISEMES } from '../js/anime/dialogue/dialogue-engine.js';
import { createVoiceRegistry, createVoiceProfile, voiceProfilesFor, saveVoiceProfiles, loadVoiceProfiles, emotionTweak, VOICE_STYLES } from '../js/anime/dialogue/voice-provider.js';
import { createAudioTimeline } from '../js/anime/dialogue/audio-timeline.js';
import { createStoryPlan } from '../js/anime/director/story-director.js';

test('language detection: Devanagari is Hindi, Roman Hindi is Hinglish, the rest English', () => {
  assert.equal(detectLanguage('नमस्ते अमित, तुम कैसे हो?'), 'hi');
  assert.equal(detectLanguage('Tum yahan kaise aaye?'), 'hinglish');
  assert.equal(detectLanguage('We need to leave now.'), 'en');
  assert.equal(detectLanguage(''), 'en');
});

test('dialogue lines are parsed with speaker and text', () => {
  const lines = parseDialogueLines('Rahul: "Tum yahan kaise aaye?"\nAmit: "Main tumse milne aaya hoon!"\nRahul: "Achha! Mujhe tumse zaroori baat karni hai."');
  assert.equal(lines.length, 3);
  assert.equal(lines[0].speaker, 'Rahul');
  assert.equal(lines[0].text, 'Tum yahan kaise aaye?');
  assert.equal(lines[1].speaker, 'Amit');
  assert.equal(lines[2].speaker, 'Rahul');
  assert.equal(lines[0].language, 'hinglish');
});

test('Hindi and English lines keep their own language', () => {
  const lines = parseDialogueLines('राहुल: "नमस्ते अमित, तुम कैसे हो?"\nSam: "We need to leave now."\nMia: "Wait, I am coming!"');
  assert.equal(lines.length, 3);
  assert.equal(lines[0].language, 'hi');
  assert.equal(lines[1].language, 'en');
  assert.equal(lines[2].speaker, 'Mia');
});

test('lines that are not dialogue are ignored and the text is not rewritten', () => {
  const lines = parseDialogueLines('Rahul jungle mein ja raha tha.\nRahul: "Sher aaya!"');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'Sher aaya!');
});

test('spoken duration grows with the text', () => {
  assert.ok(estimateLineDuration('Haan') < estimateLineDuration('Yeh ek lambi baat hai jo kaafi der tak chalti hai.'));
  assert.equal(estimateLineDuration(''), 0);
});

test('dialogue lines get non-overlapping times inside their scene', () => {
  const scenes = [{
    id: 'scene-1', start: 0, end: 8,
    dialogue: [
      { speaker: 'Rahul', text: 'Tum yahan kaise aaye?' },
      { speaker: 'Amit', text: 'Main tumse milne aaya hoon!' },
    ],
  }];
  const timed = timeDialogue(scenes);
  const [a, b] = timed[0].dialogue;
  assert.ok(a.start >= 0 && a.end > a.start);
  assert.ok(b.start >= a.end - 0.001, 'lines overlap: ' + b.start + ' < ' + a.end);
  assert.ok(b.end <= 8.01);
});

test('the active line is found at its time and not outside it', () => {
  const scenes = timeDialogue([{ id: 's', start: 0, end: 6, dialogue: [{ speaker: 'A', text: 'Hello there' }, { speaker: 'B', text: 'Hi' }] }]);
  const line = scenes[0].dialogue[0];
  assert.equal(activeLineAt(scenes, line.start + 0.05).line.speaker, 'A');
  assert.equal(activeLineAt(scenes, 99), null);
  assert.equal(activeLineAt(scenes, 0.0001) === null || activeLineAt(scenes, 0.0001).line.speaker === 'A', true);
});

test('the mouth opens only while a line is spoken, and it moves', () => {
  const line = { start: 1, end: 3, text: 'Tum yahan kaise aaye ho' };
  assert.equal(mouthOpenAt(line, 0.5), 0, 'before the line');
  assert.equal(mouthOpenAt(line, 3.5), 0, 'after the line');
  const values = [];
  for (let t = 1; t < 3; t += 0.05) values.push(mouthOpenAt(line, t));
  assert.ok(Math.max(...values) > 0.3, 'the mouth never opens');
  assert.ok(Math.min(...values) < 0.1, 'the mouth never closes');
  assert.deepEqual(values, values.slice());
});

test('the mouth curve is deterministic and the viseme follows it', () => {
  const line = { start: 0, end: 2, text: 'Hello world' };
  assert.equal(mouthOpenAt(line, 0.7), mouthOpenAt(line, 0.7));
  assert.equal(visemeAt(0), 'closed');
  assert.equal(visemeAt(0.9), 'rounded');
  assert.ok(VISEMES.includes(visemeAt(0.5)));
});

test('no voice provider is available in Node, and none is faked', async () => {
  const registry = createVoiceRegistry(null);
  const status = registry.status();
  assert.equal(status.length, 7);   // browser speech, espeak-ng, meSpeak, piper, mithi, kokoro, remote
  assert.ok(status.every((s) => s.available === false));
  assert.equal(registry.pick(), null);
  const provider = registry.get('browser-speech');
  const result = await provider.generateSpeech({ text: 'hello' }, {});
  assert.equal(result.ok, false);
  assert.match(result.reason, /voice/i);
  assert.equal(registry.get('remote-tts').needsKey, true);
  assert.equal(registry.get('piper').kind, 'offline-tts');
});

test('voice profiles are stable, distinct per character and can be saved', () => {
  const a = createVoiceProfile('Rahul', 0);
  const b = createVoiceProfile('Priya', 1);
  assert.deepEqual(a, createVoiceProfile('Rahul', 0));
  assert.notEqual(a.style + a.pitch, b.style + b.pitch);
  assert.ok(VOICE_STYLES.includes(a.style));
  const list = voiceProfilesFor(['Rahul', 'Amit', 'Priya']);
  assert.equal(list.length, 3);
  assert.equal(new Set(list.map((p) => p.character)).size, 3);

  const data = new Map();
  const area = { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, v) };
  assert.equal(saveVoiceProfiles(list, area).ok, true);
  const back = loadVoiceProfiles(area);
  assert.equal(back.length, 3);
  assert.equal(back.find((p) => p.character === 'Priya').style, list[2].style);
});

test('a full storage is reported, not thrown', () => {
  const area = { setItem: () => { throw new Error('quota'); }, getItem: () => null };
  const result = saveVoiceProfiles([createVoiceProfile('X', 0)], area);
  assert.equal(result.ok, false);
  assert.match(result.error, /storage/i);
});

test('emotion tweaks are small and documented approximations', () => {
  assert.ok(emotionTweak('angry').rate > 1);
  assert.ok(emotionTweak('sad').rate < 1);
  assert.deepEqual(emotionTweak('neutral'), { rate: 1, pitch: 1 });
  assert.deepEqual(emotionTweak('nonsense'), { rate: 1, pitch: 1 });
});

test('the audio timeline refuses to play when no voice exists', async () => {
  const registry = createVoiceRegistry(null);
  const timeline = createAudioTimeline({ registry, getProfiles: () => [] });
  const plan = createStoryPlan('Rahul: "Hello there"\nAmit: "Hi Rahul"');
  const result = await timeline.start(plan, 0);
  assert.equal(result.ok, false);
  assert.equal(timeline.playing, false);
  timeline.stop();
});

test('starting twice does not schedule the dialogue twice', async () => {
  const spoken = [];
  const fakeProvider = {
    id: 'fake', name: 'Fake', kind: 'device-voice', offline: true, needsKey: false, canExportBuffer: false,
    isAvailable: () => true,
    getAvailableVoices: () => [{ name: 'V1', lang: 'en-IN' }],
    async generateSpeech(line) { spoken.push(line.text); return { ok: true }; },
    cancel() {},
  };
  const registry = createVoiceRegistry(null);
  registry.add(fakeProvider);
  const timeline = createAudioTimeline({ registry, getProfiles: () => [] });
  const plan = createStoryPlan('Rahul: "Hello there"');
  await timeline.start(plan, 0);
  await timeline.start(plan, 0);
  timeline.stop();
  assert.ok(spoken.length <= 1, 'the line was scheduled more than once: ' + spoken.length);
});

test('a story with a dialogue script gives timed dialogue lines in the plan', () => {
  const plan = createStoryPlan('Rahul: "Tum yahan kaise aaye?"\nAmit: "Main tumse milne aaya hoon!"\nRahul: "Achha! Mujhe tumse zaroori baat karni hai."');
  const lines = plan.scenes.flatMap((s) => s.dialogue);
  assert.ok(lines.length >= 2);
  for (const line of lines) {
    assert.ok(line.start !== undefined && line.end > line.start);
    assert.ok(['hi', 'hinglish', 'en'].includes(line.language));
  }
  assert.equal(plan.validation.ok, true, plan.validation.errors.join(' '));
});
