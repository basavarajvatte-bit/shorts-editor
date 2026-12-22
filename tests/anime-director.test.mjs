// tests/anime-director.test.mjs - automatic direction and the pasted anime code.
// Run with: node tests/anime-director.test.mjs

import assert from 'node:assert/strict';
import { EXPRESSIONS } from '../js/anime/expression-system.js';
import { poseIds } from '../js/anime/pose-system.js';
import { createRegistry } from '../js/anime/character-registry.js';
import { parseStory } from '../js/anime/story-parser.js';
import { direct, expressionFor, poseFor, shotFor, backgroundFor, timeDialogue, describeDirection, beatsFor } from '../js/anime/director.js';
import { parseSpecText, validateSpec, specToScreenplay, SPEC_VERSION, SPEC_DOC } from '../js/anime/anime-spec.js';
import { validateStoryboard } from '../js/anime/storyboard-system.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

const STORY = 'Ravi stands in the village at evening. Ravi is angry and says "You never listen." '
  + 'Later, inside the house, Ravi sits with Sunita. Sunita is sad and says "Calm down." '
  + 'At night, on the road, both walk in the rain and Ravi is worried.';

function setup() {
  const registry = createRegistry();
  registry.add({ id: 'CHAR_001', name: 'Ravi' });
  registry.add({ id: 'CHAR_002', name: 'Sunita' });
  return registry;
}

// --- direction ---------------------------------------------------------

test('an angry scene gets an angry face', () => {
  assert.equal(expressionFor({ expressions: [{ emotion: 'angry' }] }), 'angry');
});

test('a feeling word in the text is enough', () => {
  assert.equal(expressionFor({ sentencesText: 'Woh bahut gussa tha.' }), 'angry');
  assert.equal(expressionFor({ sentencesText: 'He was crying.' }), 'crying');
});

test('a scene with no feeling is neutral', () => {
  assert.equal(expressionFor({ sentencesText: 'The road is empty.' }), 'neutral');
});

test('an action picks a pose', () => {
  assert.equal(poseFor({ actions: ['sitting'] }), 'sitting');
  assert.equal(poseFor({ actions: ['walking'] }), 'walking');
  assert.equal(poseFor({ actions: [] }), 'standing_neutral');
});

test('the first scene is wide and a strong feeling is close', () => {
  assert.equal(shotFor({}, 0, 3), 'wide');
  assert.equal(shotFor({ expressions: [{ emotion: 'angry' }] }, 1, 3), 'closeUp');
});

test('a place and time pick the background', () => {
  assert.equal(backgroundFor({ location: 'village', timeOfDay: 'night' }), 'village_night');
  assert.equal(backgroundFor({ location: 'room' }), 'house_traditional_inside');
  assert.equal(backgroundFor({ backgroundId: 'city_day' }), 'city_day');
});

test('dialogue is spread across the scene in order', () => {
  const lines = timeDialogue([{ text: 'one two three' }, { text: 'four five' }], 8);
  assert.equal(lines.length, 2);
  assert.ok(lines[0].start >= 0);
  assert.ok(lines[1].start > lines[0].start);
  assert.ok(lines[1].start < 8);
});

test('empty dialogue gives nothing', () => {
  assert.deepEqual(timeDialogue([], 5), []);
  assert.deepEqual(timeDialogue([{ text: '   ' }], 5), []);
});

test('a whole story is directed into a storyboard', () => {
  const registry = setup();
  const parsed = parseStory(STORY);
  const out = direct(parsed.screenplay, registry);
  assert.equal(out.ok, true);
  assert.ok(out.storyboard.scenes.length >= 2, String(out.storyboard.scenes.length));
  assert.equal(validateStoryboard(out.storyboard, registry).ok, true);
});

test('every scene gets a background, a shot, a keyframe and a camera key', () => {
  const registry = setup();
  const out = direct(parseStory(STORY).screenplay, registry);
  for (const scene of out.storyboard.scenes) {
    assert.ok(scene.backgroundId, scene.title);
    assert.ok(scene.cameraShot, scene.title);
    assert.ok(scene.keyframes.length >= 1, scene.title);
    assert.ok(scene.cameraKeys.length >= 1, scene.title);
    assert.ok(scene.duration >= 2, scene.title);
  }
});

test('the first and last scenes fade, the middle cuts', () => {
  const out = direct(parseStory(STORY).screenplay, setup());
  const scenes = out.storyboard.scenes;
  assert.equal(scenes[0].transition, 'fade');
  assert.equal(scenes[scenes.length - 1].transition, 'fade');
});

test('direction is deterministic', () => {
  const registry = setup();
  const parsed = parseStory(STORY);
  const one = direct(parsed.screenplay, registry);
  const two = direct(parsed.screenplay, registry);
  assert.deepEqual(one.storyboard.scenes.map((scene) => scene.backgroundId), two.storyboard.scenes.map((scene) => scene.backgroundId));
  assert.deepEqual(one.storyboard.scenes.map((scene) => scene.keyframes), two.storyboard.scenes.map((scene) => scene.keyframes));
});

test('a character with no design is left out and reported', () => {
  const registry = createRegistry();
  registry.add({ id: 'CHAR_001', name: 'Ravi' });
  const out = direct({ scenes: [{ characters: ['CHAR_001', 'CHAR_404'], dialogue: [], duration: 4 }] }, registry);
  assert.deepEqual(out.storyboard.scenes[0].characters, ['CHAR_001']);
  assert.ok(out.warnings.some((line) => /no design/.test(line)), out.warnings.join('|'));
});

test('the direction can be read in plain words', () => {
  const out = direct(parseStory(STORY).screenplay, setup());
  const lines = describeDirection(out.storyboard);
  assert.ok(lines.length === out.storyboard.scenes.length);
  assert.ok(/Scene 1:/.test(lines[0]), lines[0]);
});

// --- the pasted anime code ---------------------------------------------

test('the documented example is valid', () => {
  const out = validateSpec(SPEC_DOC);
  assert.equal(out.ok, true, out.errors.join(','));
  assert.equal(out.spec.characters.length, 1);
  assert.equal(out.spec.scenes.length, 1);
});

test('the schema has a version', () => {
  assert.equal(SPEC_VERSION, 1);
});

test('valid JSON text is read', () => {
  const out = parseSpecText(JSON.stringify(SPEC_DOC));
  assert.equal(out.ok, true, out.errors.join(','));
});

test('a fenced code block is read, as ChatGPT writes it', () => {
  const out = parseSpecText('```json\n' + JSON.stringify(SPEC_DOC) + '\n```');
  assert.equal(out.ok, true, out.errors.join(','));
});

test('broken JSON is refused with a plain message', () => {
  const out = parseSpecText('{ not json');
  assert.equal(out.ok, false);
  assert.ok(/not valid JSON/.test(out.errors[0]), out.errors[0]);
});

test('empty pasted text is refused', () => {
  assert.equal(parseSpecText('').ok, false);
});

test('pasted code is never executed', () => {
  const out = parseSpecText('{"scenes":[{"title":"x","duration":4}],"__proto__":{"polluted":true}}');
  assert.equal(out.ok, true);
  assert.equal({}.polluted, undefined);
});

test('a scene with no scenes is refused', () => {
  const out = validateSpec({ title: 'x', scenes: [] });
  assert.equal(out.ok, false);
  assert.ok(/no scenes/.test(out.errors[0]), out.errors[0]);
});

test('a duplicate character id is refused', () => {
  const out = validateSpec({ characters: [{ id: 'CHAR_001', name: 'A' }, { id: 'CHAR_001', name: 'B' }], scenes: [{ title: 'x' }] });
  assert.equal(out.ok, false);
  assert.ok(/used twice/.test(out.errors[0]), out.errors[0]);
});

test('a character with no name is refused', () => {
  const out = validateSpec({ characters: [{ id: 'CHAR_001' }], scenes: [{ title: 'x' }] });
  assert.equal(out.ok, false);
  assert.ok(/no name/.test(out.errors[0]), out.errors[0]);
});

test('a scene using an unknown character is refused', () => {
  const out = validateSpec({ characters: [{ id: 'CHAR_001', name: 'A' }], scenes: [{ title: 'x', characters: ['CHAR_009'] }] });
  assert.equal(out.ok, false);
  assert.ok(/not in the character list/.test(out.errors[0]), out.errors[0]);
});

test('fields the renderer does not use are kept, with a warning', () => {
  const out = validateSpec({ characters: [], scenes: [{ title: 'x', music: 'sad violin' }] });
  assert.equal(out.ok, true);
  assert.equal(out.spec.scenes[0].extras.music, 'sad violin');
  assert.ok(out.warnings.length >= 1);
});

test('a newer version is a warning, not an error', () => {
  const out = validateSpec({ version: 99, characters: [], scenes: [{ title: 'x' }] });
  assert.equal(out.ok, true);
  assert.ok(out.warnings.some((line) => /newer version/.test(line)), out.warnings.join('|'));
});

test('the spec becomes a screenplay the director understands', () => {
  const out = validateSpec(SPEC_DOC);
  const screenplay = specToScreenplay(out.spec);
  assert.equal(screenplay.scenes.length, 1);
  assert.equal(screenplay.scenes[0].location, 'village');
  assert.equal(screenplay.scenes[0].characters[0], 'CHAR_001');
});

test('a pasted spec can be directed end to end', () => {
  const registry = createRegistry();
  const out = validateSpec(SPEC_DOC);
  registry.add({ id: 'CHAR_001', name: 'Ravi', hairStyle: 'short black' });
  const screenplay = specToScreenplay(out.spec);
  const directed = direct(screenplay, registry);
  assert.equal(directed.storyboard.scenes.length, 1);
  assert.equal(directed.storyboard.scenes[0].backgroundId, 'village_sunset');
  assert.equal(validateStoryboard(directed.storyboard, registry).ok, true);
});

test('rubbish pasted values do not crash the reader', () => {
  for (const value of [null, 123, 'x', [], { scenes: [null] }]) {
    const out = validateSpec(value);
    assert.ok(out && Array.isArray(out.errors), String(value));
  }
});


// --- beat-driven direction (A2.7.4) ------------------------------------

function sceneOf(overrides = {}) {
  return {
    characters: ['CHAR_001'], location: 'village', timeOfDay: 'evening', duration: 10,
    dialogue: [], actions: [], expressions: [], sentencesText: 'Ravi stands.', ...overrides,
  };
}

function directed(scene, extra = []) {
  const registry = createRegistry();
  registry.add({ id: 'CHAR_001', name: 'Ravi' });
  for (const id of extra) registry.add({ id, name: id });
  return direct({ scenes: [scene] }, registry).storyboard.scenes[0];
}

test('1. two dialogue lines make the expected beat timeline', () => {
  const scene = directed(sceneOf({ dialogue: [
    { character: 'CHAR_001', text: 'one two' }, { character: 'CHAR_001', text: 'three four' },
  ] }));
  assert.deepEqual(scene.keyframes.map((key) => key.t), [0, 0.3, 5.2, 9.5]);
});

test('2. every cast member gets beat keyframes', () => {
  const scene = directed(sceneOf({ characters: ['CHAR_001', 'CHAR_002'] }), ['CHAR_002']);
  const ids = new Set(scene.keyframes.map((key) => key.characterId));
  assert.deepEqual([...ids].sort(), ['CHAR_001', 'CHAR_002']);
});

test('3. the speaker gets their own dialogue beat', () => {
  const scene = directed(sceneOf({ characters: ['CHAR_001', 'CHAR_002'],
    dialogue: [{ character: 'CHAR_002', text: 'mine' }] }), ['CHAR_002']);
  const beat = scene.keyframes.find((key) => key.t > 0 && key.characterId === 'CHAR_002');
  assert.ok(beat, JSON.stringify(scene.keyframes));
});

test('4. dialogue timestamps are preserved', () => {
  const scene = directed(sceneOf({ dialogue: [
    { character: 'CHAR_001', text: 'one two' }, { character: 'CHAR_001', text: 'three four' },
  ] }));
  assert.equal(scene.dialogue.length, 2);
  assert.ok(scene.dialogue[1].start > scene.dialogue[0].start);
  assert.ok(scene.dialogue.every((line) => line.start >= 0 && line.start < scene.duration));
});

test('5. the final dialogue beat gets a close-up', () => {
  const scene = directed(sceneOf({ dialogue: [
    { character: 'CHAR_001', text: 'first line here' }, { character: 'CHAR_001', text: 'last line here' },
  ] }));
  assert.deepEqual(scene.cameraKeys.map((key) => key.shot), ['wide', 'medium', 'closeUp', 'medium']);
});

test('6. camera keys are generated for the beats', () => {
  const scene = directed(sceneOf({ dialogue: [{ character: 'CHAR_001', text: 'a b' }] }));
  assert.ok(scene.cameraKeys.length >= 2, String(scene.cameraKeys.length));
});

test('7. camera keys are ordered by time', () => {
  const scene = directed(sceneOf({ dialogue: [{ character: 'CHAR_001', text: 'a b' }, { character: 'CHAR_001', text: 'c d' }] }));
  const times = scene.cameraKeys.map((key) => key.t);
  assert.deepEqual(times, times.slice().sort((a, b) => a - b));
});

test('8. duplicate character and time keys are removed', () => {
  const scene = directed(sceneOf({ dialogue: [{ character: 'CHAR_001', text: 'a' }, { character: 'CHAR_001', text: 'b' }] }));
  const stamps = scene.keyframes.map((key) => key.characterId + ':' + key.t);
  assert.equal(new Set(stamps).size, stamps.length);
});

test('9. duplicate camera and time keys are removed', () => {
  const scene = directed(sceneOf({ dialogue: [{ character: 'CHAR_001', text: 'a' }, { character: 'CHAR_001', text: 'b' }] }));
  const times = scene.cameraKeys.map((key) => key.t);
  assert.equal(new Set(times).size, times.length);
});

test('10. an empty cast keeps one fallback key with an empty id', () => {
  const scene = directed(sceneOf({ characters: [] }));
  assert.equal(scene.keyframes.length, 1);
  assert.equal(scene.keyframes[0].characterId, '');
  assert.equal(scene.keyframes[0].t, 0);
});

test('11. an empty cast keeps one fallback camera key', () => {
  const scene = directed(sceneOf({ characters: [] }));
  assert.equal(scene.cameraKeys.length, 1);
  assert.equal(scene.cameraKeys[0].t, 0);
});

test('12. a scene with no dialogue still gets valid direction', () => {
  const scene = directed(sceneOf());
  assert.ok(scene.keyframes.length >= 1);
  assert.ok(scene.cameraKeys.length >= 1);
  assert.ok(scene.duration >= 2);
});

test('13. generated expressions are supported values', () => {
  for (const dialogue of [[], [{ character: 'CHAR_001', text: 'one' }],
    [{ character: 'CHAR_001', text: 'a' }, { character: 'CHAR_001', text: 'b' }]]) {
    const scene = directed(sceneOf({ dialogue }));
    for (const key of scene.keyframes) {
      assert.ok(EXPRESSIONS.includes(key.expression),
        'bad expression ' + JSON.stringify(key.expression) + ' in ' + JSON.stringify(scene.keyframes));
    }
  }
});

test('14. generated poses are supported values', () => {
  const known = poseIds();
  for (const dialogue of [[], [{ character: 'CHAR_001', text: 'one' }]]) {
    const scene = directed(sceneOf({ dialogue }));
    for (const key of scene.keyframes) {
      assert.ok(known.includes(key.pose), 'bad pose ' + JSON.stringify(key.pose));
    }
  }
});

test('15. describeDirection keeps the Scene 1 prefix', () => {
  const registry = createRegistry();
  registry.add({ id: 'CHAR_001', name: 'Ravi' });
  const board = direct({ scenes: [sceneOf()] }, registry).storyboard;
  const lines = describeDirection(board);
  assert.ok(lines[0].startsWith('Scene 1:'), lines[0]);
  assert.ok(lines[0].includes(' s'), lines[0]);
});

console.log('\n' + count + ' tests passed');
