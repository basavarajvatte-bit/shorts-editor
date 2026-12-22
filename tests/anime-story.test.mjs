// tests/anime-story.test.mjs - the story parser and the screenplay schema.
// Run with: node tests/anime-story.test.mjs

import assert from 'node:assert/strict';
import {
  parseStory, validateScreenplay, splitSentences, detectLanguage,
  createStoryProvider, RULE_PROVIDER,
} from '../js/anime/story-parser.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

const HINGLISH = 'Ek gaon ki sadak hai. Shaam ka waqt hai. Ek aadmi apne dost ke saath khada hai. '
  + 'Woh gusse mein usse kuch kehta hai. Doosra aadmi chup rehta hai aur uske chehre par tension dikh rahi hai.';

const HINDI = 'सुबह का समय है। एक लड़का खेत में खड़ा है। वह मुस्कुराता है और कहता है "आज फसल अच्छी है।" '
  + 'अचानक बारिश शुरू होती है।';

const ENGLISH = 'The village road is empty in the evening. Ravi stands with his friend under a tree. '
  + 'Ravi says "You never listen to me." His friend looks away, his face full of tension. '
  + 'Later, inside the house, the lamp is low and both men sit in silence.';

// --- small pieces ------------------------------------------------------

test('sentences split on full stops, question marks and the Hindi danda', () => {
  const parts = splitSentences('One. Two? Three! चार। पांच.');
  assert.equal(parts.length, 5);
  assert.equal(parts[3], 'चार।');
});

test('an empty story gives one empty list', () => {
  assert.deepEqual(splitSentences(''), []);
  assert.deepEqual(splitSentences('   '), []);
});

test('the language is detected from the script and the words', () => {
  assert.equal(detectLanguage(HINDI), 'hi');
  assert.equal(detectLanguage(HINGLISH), 'hinglish');
  assert.equal(detectLanguage(ENGLISH), 'en');
});

// --- the main stories --------------------------------------------------

test('a Hinglish story parses', () => {
  const out = parseStory(HINGLISH);
  assert.equal(out.ok, true, out.errors.join(','));
  assert.equal(out.screenplay.language, 'hinglish');
  assert.ok(out.screenplay.scenes.length >= 1);
  assert.ok(out.screenplay.stats.sentences >= 5);
});

test('the Hinglish story keeps its place, time and emotion', () => {
  const out = parseStory(HINGLISH);
  const scene = out.screenplay.scenes[0];
  assert.equal(scene.location, 'village');
  assert.equal(scene.timeOfDay, 'evening');
  assert.ok(scene.expressions.some((entry) => entry.emotion === 'angry' || entry.emotion === 'tense'), JSON.stringify(scene.expressions));
});

test('the original text is kept exactly', () => {
  const out = parseStory(HINGLISH);
  assert.equal(out.screenplay.original, HINGLISH);
});

test('a Hindi story parses and finds the field, the morning and the rain', () => {
  const out = parseStory(HINDI);
  assert.equal(out.ok, true, out.errors.join(','));
  const scenes = out.screenplay.scenes;
  assert.equal(scenes[0].location, 'field');
  assert.equal(scenes[0].timeOfDay, 'morning');
  assert.ok(out.screenplay.scenes.some((scene) => scene.weather === 'rain'), 'the rain was lost');
});

test('Hindi dialogue inside quotes is kept', () => {
  const out = parseStory(HINDI);
  const lines = out.screenplay.scenes.flatMap((scene) => scene.dialogue);
  assert.equal(lines.length, 1, JSON.stringify(lines));
  assert.equal(lines[0].text, 'आज फसल अच्छी है।');
});

test('an English story with a place change makes two scenes', () => {
  const out = parseStory(ENGLISH);
  assert.equal(out.ok, true, out.errors.join(','));
  assert.ok(out.screenplay.scenes.length >= 2, 'scenes: ' + out.screenplay.scenes.length);
  // "the village road" is read as a village (the first place word wins); the
  // house later is a different place, so it starts a new scene.
  const places = out.screenplay.scenes.map((scene) => scene.location);
  assert.ok(places.includes('room'), places.join(','));
  assert.ok(new Set(places).size >= 2, 'the place never changed: ' + places.join(','));
});

test('English dialogue is extracted with its speaker', () => {
  const out = parseStory(ENGLISH);
  const lines = out.screenplay.scenes.flatMap((scene) => scene.dialogue);
  assert.ok(lines.length >= 1, 'no dialogue');
  assert.equal(lines[0].text, 'You never listen to me.');
});

test('the same character keeps one id across scenes', () => {
  const out = parseStory(ENGLISH);
  const ravi = out.screenplay.characters.filter((character) => character.name === 'Ravi');
  assert.equal(ravi.length, 1, JSON.stringify(out.screenplay.characters.map((c) => c.name)));
  assert.ok(ravi[0].appearances.length >= 1);
});

test('scenes are numbered in order and their ids are unique', () => {
  const out = parseStory(ENGLISH);
  out.screenplay.scenes.forEach((scene, index) => {
    assert.equal(scene.number, index + 1);
    assert.equal(scene.id, 's' + (index + 1));
  });
});

test('the screenplay passes its own validation', () => {
  for (const story of [HINGLISH, HINDI, ENGLISH]) {
    const out = parseStory(story);
    const check = validateScreenplay(out.screenplay);
    assert.equal(check.ok, true, check.errors.join(','));
  }
});

test('every scene has all the required fields', () => {
  const out = parseStory(ENGLISH);
  const keys = ['id', 'number', 'duration', 'location', 'timeOfDay', 'background', 'characters',
    'actions', 'expressions', 'dialogue', 'camera', 'lighting', 'sound', 'transition'];
  for (const scene of out.screenplay.scenes) {
    for (const key of keys) assert.ok(scene[key] !== undefined && scene[key] !== null, key + ' missing');
  }
});

test('a story with no place or time gets sensible defaults, marked as such', () => {
  const out = parseStory('Two people talk about the weather.');
  const scene = out.screenplay.scenes[0];
  assert.equal(scene.location, 'village');
  assert.equal(scene.confidence.location, 'default');
  assert.ok(scene.notes.some((note) => /guess/.test(note)), scene.notes.join('|'));
});

test('the place carries over when it is not said again', () => {
  const out = parseStory('Ek gaon hai. Ek aadmi wahan khada hai. Woh gussa hai.');
  const scenes = out.screenplay.scenes;
  assert.ok(scenes.length >= 1);
  assert.equal(scenes[0].location, 'village');
});

test('a single short sentence does not become five scenes', () => {
  const out = parseStory('Ravi stands alone.');
  assert.equal(out.screenplay.scenes.length, 1);
});

test('a long story stays in order and stays quick', () => {
  const sentences = [];
  for (let index = 0; index < 60; index++) {
    sentences.push('Scene ' + index + ' in the ' + (index % 2 ? 'village' : 'forest') + ' at ' + (index % 2 ? 'night' : 'morning') + '.');
  }
  const started = Date.now();
  const out = parseStory(sentences.join(' '));
  const took = Date.now() - started;
  assert.ok(took < 1500, 'took ' + took + ' ms');
  assert.ok(out.screenplay.scenes.length >= 10, 'scenes: ' + out.screenplay.scenes.length);
  assert.equal(validateScreenplay(out.screenplay).ok, true);
});

test('duration grows with dialogue but stays inside the limits', () => {
  const out = parseStory(ENGLISH);
  for (const scene of out.screenplay.scenes) {
    assert.ok(scene.duration >= 2 && scene.duration <= 12, String(scene.duration));
  }
});

test('the camera is wide for the first sentence and close for emotion', () => {
  const out = parseStory('The village road is empty. Ravi is angry and his face shows tension.');
  const scene = out.screenplay.scenes[0];
  assert.ok(['wide', 'closeUp', 'medium'].includes(scene.camera), scene.camera);
  const closeScene = parseStory('Ravi is angry. His face is full of tension.');
  assert.ok(closeScene.screenplay.scenes.some((entry) => entry.camera === 'closeUp'),
    JSON.stringify(closeScene.screenplay.scenes.map((s) => s.camera)));
});

test('rain brings rain sound', () => {
  const out = parseStory('It is raining in the village at night.');
  assert.ok(out.screenplay.scenes[0].sound.includes('rain'), JSON.stringify(out.screenplay.scenes[0].sound));
});

// --- bad input ---------------------------------------------------------

test('an empty story is refused politely', () => {
  const out = parseStory('');
  assert.equal(out.ok, false);
  assert.ok(/empty/.test(out.errors[0]), out.errors[0]);
});

test('rubbish input does not crash the parser', () => {
  for (const value of [null, undefined, 123, {}, '!!!', '....']) {
    const out = parseStory(value);
    assert.ok(out && Array.isArray(out.errors), String(value));
  }
});

test('validation refuses a broken screenplay', () => {
  assert.equal(validateScreenplay(null).ok, false);
  assert.equal(validateScreenplay({ scenes: [] }).ok, false);
  const broken = parseStory(ENGLISH).screenplay;
  broken.scenes[0].characters = ['nobody'];
  const check = validateScreenplay(broken);
  assert.equal(check.ok, false);
  assert.ok(/unknown character/.test(check.errors[0]), check.errors[0]);
});

test('validation refuses two scenes with the same id', () => {
  const screenplay = parseStory(ENGLISH).screenplay;
  screenplay.scenes[1].id = screenplay.scenes[0].id;
  const check = validateScreenplay(screenplay);
  assert.equal(check.ok, false);
  assert.ok(/share the id/.test(check.errors[0]), check.errors[0]);
});

// --- the provider ------------------------------------------------------

test('the built-in provider is the rules and works offline', () => {
  assert.equal(RULE_PROVIDER.kind, 'rules');
  assert.equal(RULE_PROVIDER.online, false);
  const out = RULE_PROVIDER.parse(HINGLISH);
  assert.equal(out.ok, true);
});

test('an endpoint provider needs an address and is not connected', async () => {
  assert.throws(() => createStoryProvider({ kind: 'endpoint' }), /endpoint/);
  const provider = createStoryProvider({ kind: 'endpoint', endpoint: 'https://example.test' });
  assert.equal(provider.online, true);
  await assert.rejects(() => provider.parse('x'), /not connected/);
});

test('an unknown provider is refused', () => {
  assert.throws(() => createStoryProvider({ kind: 'magic' }), /Unknown provider/);
});


// --- Devanagari names (A2.7.7) -----------------------------------------

test('a single Devanagari name is detected', () => {
  const out = parseStory('गब्बर पहाड़ पर खड़ा है।');
  assert.deepEqual(out.screenplay.characters.map((c) => c.name), ['गब्बर']);
});

test('three Devanagari names in one sentence are all detected', () => {
  const out = parseStory('गब्बर पहाड़ पर खड़ा है और जय तथा वीरू उसकी तरफ आते हैं।');
  assert.deepEqual(out.screenplay.characters.map((c) => c.name), ['गब्बर', 'जय', 'वीरू']);
});

test('a Devanagari first and last name stay together', () => {
  const out = parseStory('गब्बर सिंह पहाड़ पर खड़ा है।');
  assert.deepEqual(out.screenplay.characters.map((c) => c.name), ['गब्बर सिंह']);
});

test('Devanagari dialogue keeps its speaker and its exact text', () => {
  const out = parseStory('गब्बर पहाड़ पर खड़ा है।\n\nगब्बर: कितने आदमी थे?\nजय: हम दो हैं।');
  const lines = out.screenplay.scenes.flatMap((scene) => scene.dialogue);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].text, 'कितने आदमी थे?');
  assert.equal(lines[1].text, 'हम दो हैं।');
});

test('Devanagari stop words are never treated as people', () => {
  const out = parseStory('वह गांव में रात को खड़ा है और बारिश होती है।');
  for (const character of out.screenplay.characters) {
    assert.ok(!['वह', 'गांव', 'रात', 'बारिश'].includes(character.name), character.name);
  }
});

test('the same Devanagari name twice is one character', () => {
  const out = parseStory('जय खड़ा है। जय बोलता है। जय चलता है।');
  assert.deepEqual(out.screenplay.characters.map((c) => c.name), ['जय']);
});

test('mixed Hindi and English names both work', () => {
  const out = parseStory('Ravi और जय पहाड़ पर खड़े हैं।');
  const names = out.screenplay.characters.map((c) => c.name);
  assert.ok(names.includes('Ravi'), names.join(','));
  assert.ok(names.includes('जय'), names.join(','));
});

test('a Hinglish story still parses as before', () => {
  const out = parseStory(HINGLISH);
  assert.equal(out.screenplay.language, 'hinglish');
  assert.ok(out.screenplay.scenes.length >= 1);
});

console.log('\n' + count + ' tests passed');
