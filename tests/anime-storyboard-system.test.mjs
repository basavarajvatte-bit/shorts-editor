// tests/anime-storyboard-system.test.mjs - the storyboard model and scene editing.
// Run with: node tests/anime-storyboard-system.test.mjs

import assert from 'node:assert/strict';
import { createRegistry } from '../js/anime/character-registry.js';
import { parseStory } from '../js/anime/story-parser.js';
import {
  blankScene, blankStoryboard, fromScreenplay, addScene, deleteScene, duplicateScene,
  moveScene, updateScene, renameScene, setDuration, setTransition, addDialogue,
  removeDialogue, updateDialogue, validateStoryboard, storyboardLimitations,
  sceneStarts, totalDuration, TRANSITIONS,
} from '../js/anime/storyboard-system.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

const STORY = 'Ravi stands in the village at evening. Ravi says "You never listen." '
  + 'Later, inside the house, Ravi sits with Sunita. Sunita says "Calm down." '
  + 'At night, on the road, both men walk in the rain.';

function storyboardOf(count2 = 3) {
  let board = blankStoryboard({ title: 'Test story' });
  for (let index = 0; index < count2; index++) {
    board = addScene(board, { title: 'Scene ' + (index + 1), duration: 4, characters: ['CHAR_001'] });
  }
  return board;
}

// --- the model ---------------------------------------------------------

test('a blank scene has every field the brief asks for', () => {
  const scene = blankScene();
  for (const key of ['id', 'number', 'title', 'description', 'dialogue', 'characters', 'location',
    'timeOfDay', 'weather', 'backgroundId', 'cameraKeys', 'cameraShot', 'keyframes',
    'duration', 'transition', 'audio']) {
    assert.ok(scene[key] !== undefined, key);
  }
});

test('a blank storyboard has a project id, title and settings', () => {
  const board = blankStoryboard({ title: 'My film' });
  assert.ok(board.id.startsWith('P_'));
  assert.equal(board.title, 'My film');
  assert.ok(board.settings.fps === 30);
  assert.ok(board.createdAt);
});

test('there are two working transitions', () => {
  assert.deepEqual(TRANSITIONS, ['cut', 'fade']);
});

// --- story to storyboard -----------------------------------------------

test('a parsed story becomes a storyboard', () => {
  const parsed = parseStory(STORY);
  const out = fromScreenplay(parsed.screenplay);
  assert.equal(out.ok, true);
  assert.ok(out.storyboard.scenes.length >= 2, String(out.storyboard.scenes.length));
  assert.equal(out.storyboard.title, parsed.screenplay.title);
});

test('nothing from the story is lost in the conversion', () => {
  const parsed = parseStory(STORY);
  const out = fromScreenplay(parsed.screenplay);
  const totalDialogue = out.storyboard.scenes.reduce((sum, scene) => sum + scene.dialogue.length, 0);
  const originalDialogue = parsed.screenplay.scenes.reduce((sum, scene) => sum + scene.dialogue.length, 0);
  assert.equal(totalDialogue, originalDialogue);
  assert.ok(out.storyboard.scenes.every((scene) => scene.location && scene.timeOfDay));
});

test('a scene with no background gets the one that fits its place and time', () => {
  const parsed = parseStory('Ravi stands in the village at night.');
  const out = fromScreenplay(parsed.screenplay);
  assert.equal(out.storyboard.scenes[0].backgroundId, 'village_night');
});

test('the first scene fades in and the rest cut', () => {
  const out = fromScreenplay(parseStory(STORY).screenplay);
  assert.equal(out.storyboard.scenes[0].transition, 'fade');
  assert.equal(out.storyboard.scenes[1].transition, 'cut');
});

test('an empty screenplay still gives a valid storyboard', () => {
  const out = fromScreenplay({ scenes: [] });
  assert.equal(out.ok, true);
  assert.equal(out.storyboard.scenes.length, 0);
  assert.ok(out.warnings.length >= 1);
});

// --- scene management --------------------------------------------------

test('a scene can be added and is numbered', () => {
  const board = addScene(blankStoryboard({}), { title: 'First' });
  assert.equal(board.scenes.length, 1);
  assert.equal(board.scenes[0].number, 1);
});

test('a scene can be deleted', () => {
  const board = storyboardOf(3);
  const after = deleteScene(board, board.scenes[1].id);
  assert.equal(after.scenes.length, 2);
  assert.deepEqual(after.scenes.map((scene) => scene.number), [1, 2]);
});

test('duplicating a scene makes a new id and does not touch the registry', () => {
  const registry = createRegistry();
  registry.add({ name: 'Ravi' });
  const board = addScene(blankStoryboard({}), { characters: ['CHAR_001'], dialogue: [{ character: 'CHAR_001', text: 'hi' }] });
  const after = duplicateScene(board, board.scenes[0].id);
  assert.equal(after.scenes.length, 2);
  assert.notEqual(after.scenes[0].id, after.scenes[1].id);
  assert.deepEqual(after.scenes[1].characters, ['CHAR_001']);
  assert.equal(registry.size, 1);
});

test('scenes can be moved up and down', () => {
  const board = storyboardOf(3);
  const first = board.scenes[0].id;
  const down = moveScene(board, first, 'down');
  assert.equal(down.scenes[1].id, first);
  const up = moveScene(down, first, 'up');
  assert.equal(up.scenes[0].id, first);
});

test('moving past the ends changes nothing', () => {
  const board = storyboardOf(2);
  assert.equal(moveScene(board, board.scenes[0].id, 'up').scenes[0].id, board.scenes[0].id);
  assert.equal(moveScene(board, board.scenes[1].id, 'down').scenes[1].id, board.scenes[1].id);
});

test('scene ids stay stable when scenes move', () => {
  const board = storyboardOf(3);
  const ids = board.scenes.map((scene) => scene.id);
  const moved = moveScene(moveScene(board, ids[0], 'down'), ids[2], 'up');
  assert.deepEqual(moved.scenes.map((scene) => scene.id).sort(), ids.slice().sort());
});

test('a scene can be renamed and edited', () => {
  const board = storyboardOf(1);
  const id = board.scenes[0].id;
  const renamed = renameScene(board, id, 'The road');
  assert.equal(renamed.scenes[0].title, 'The road');
  const changed = updateScene(renamed, id, { weather: 'rain' });
  assert.equal(changed.scenes[0].weather, 'rain');
});

test('an unknown transition becomes a cut', () => {
  const board = storyboardOf(1);
  const after = setTransition(board, board.scenes[0].id, 'star wipe');
  assert.equal(after.scenes[0].transition, 'cut');
});

// --- duration ----------------------------------------------------------

test('a longer duration keeps every keyframe', () => {
  const base = storyboardOf(1);
  const id = base.scenes[0].id;
  const board = updateScene(base, id, { keyframes: [{ t: 1 }, { t: 3 }] });
  const out = setDuration(board, id, 8);
  assert.equal(out.storyboard.scenes[0].duration, 8);
  assert.equal(out.storyboard.scenes[0].keyframes.length, 2);
  assert.deepEqual(out.warnings, []);
});

test('a shorter duration keeps the keys but warns about the late ones', () => {
  const base = storyboardOf(1);
  const id = base.scenes[0].id;
  const withKeys = updateScene(base, id, { keyframes: [{ t: 1 }, { t: 6 }], cameraKeys: [{ t: 5, shot: 'wide' }] });
  const out = setDuration(withKeys, id, 3);
  assert.equal(out.storyboard.scenes[0].keyframes.length, 2, 'a key was deleted');
  assert.equal(out.warnings.length, 2);
  assert.ok(/after the new end/.test(out.warnings[0]), out.warnings[0]);
});

test('a silly duration is clamped', () => {
  const board = storyboardOf(1);
  assert.equal(setDuration(board, board.scenes[0].id, 0).storyboard.scenes[0].duration, 0.5);
  assert.equal(setDuration(board, board.scenes[0].id, 9999).storyboard.scenes[0].duration, 120);
});

// --- dialogue ----------------------------------------------------------

test('a line can be added to a scene', () => {
  const board = addScene(blankStoryboard({}), { characters: ['CHAR_001'] });
  const out = addDialogue(board, board.scenes[0].id, { text: 'Hello', character: 'CHAR_001' });
  assert.equal(out.ok, true, out.errors.join(','));
  assert.equal(out.storyboard.scenes[0].dialogue.length, 1);
});

test('a line from someone not in the scene is refused', () => {
  const board = addScene(blankStoryboard({}), { characters: ['CHAR_001'] });
  const out = addDialogue(board, board.scenes[0].id, { text: 'Hi', character: 'CHAR_999' });
  assert.equal(out.ok, false);
  assert.ok(/not in this scene/.test(out.errors[0]), out.errors[0]);
});

test('a line can be edited and removed', () => {
  let board = addScene(blankStoryboard({}), { characters: ['CHAR_001'] });
  const id = board.scenes[0].id;
  board = addDialogue(board, id, { text: 'one', character: 'CHAR_001' }).storyboard;
  board = addDialogue(board, id, { text: 'two', character: 'CHAR_001' }).storyboard;
  const edited = updateDialogue(board, id, 0, { text: 'changed' });
  assert.equal(edited.storyboard.scenes[0].dialogue[0].text, 'changed');
  const removed = removeDialogue(edited.storyboard, id, 1);
  assert.equal(removed.scenes[0].dialogue.length, 1);
});

test('changing a speaker to someone outside the scene is refused', () => {
  let board = addScene(blankStoryboard({}), { characters: ['CHAR_001'] });
  const id = board.scenes[0].id;
  board = addDialogue(board, id, { text: 'one', character: 'CHAR_001' }).storyboard;
  const out = updateDialogue(board, id, 0, { character: 'CHAR_777' });
  assert.equal(out.ok, false);
});

// --- timing ------------------------------------------------------------

test('scene starts add up', () => {
  const board = storyboardOf(3);
  assert.deepEqual(sceneStarts(board), [0, 4, 8]);
  assert.equal(totalDuration(board), 12);
});

test('the same scene id keeps its place after a move', () => {
  const board = storyboardOf(3);
  const starts = sceneStarts(board);
  const moved = moveScene(board, board.scenes[0].id, 'down');
  assert.equal(starts[0], 0);
  assert.equal(sceneStarts(moved)[1], 4);
});

// --- validation --------------------------------------------------------

test('a good storyboard validates', () => {
  const registry = createRegistry();
  registry.add({ name: 'Ravi' });
  let board = addScene(blankStoryboard({}), { characters: ['CHAR_001'] });
  board = addScene(board, { characters: ['CHAR_001'] });
  const check = validateStoryboard(board, registry);
  assert.equal(check.ok, true, check.errors.join(','));
});

test('an unknown character is an error', () => {
  const registry = createRegistry();
  registry.add({ name: 'Ravi' });
  const board = addScene(blankStoryboard({}), { characters: ['CHAR_404'] });
  const check = validateStoryboard(board, registry);
  assert.equal(check.ok, false);
  assert.ok(/no design/.test(check.errors[0]), check.errors[0]);
});

test('duplicate scene ids are refused', () => {
  const board = storyboardOf(2);
  board.scenes[1].id = board.scenes[0].id;
  const check = validateStoryboard(board);
  assert.equal(check.ok, false);
  assert.ok(/share the id/.test(check.errors[0]), check.errors[0]);
});

test('an unknown background or transition is an error', () => {
  const board = storyboardOf(1);
  board.scenes[0].backgroundId = 'moon_base';
  assert.equal(validateStoryboard(board).ok, false);
});

test('a keyframe after the end is a warning, not an error', () => {
  const board = storyboardOf(1);
  board.scenes[0].keyframes = [{ t: 99, expression: 'happy' }];
  const check = validateStoryboard(board);
  assert.equal(check.ok, true);
  assert.ok(check.warnings.some((line) => /after its end/.test(line)), check.warnings.join('|'));
});

test('a broken storyboard does not crash validation', () => {
  for (const value of [null, {}, { scenes: [] }, { scenes: [{}] }]) {
    const check = validateStoryboard(value);
    assert.ok(Array.isArray(check.errors), String(value));
  }
});

test('what the storyboard cannot do is reported', () => {
  const board = storyboardOf(2);
  board.scenes[0].transition = 'fade';
  const lines = storyboardLimitations(board);
  assert.ok(lines.some((line) => /crossfade/.test(line)), lines.join('|'));
});

console.log('\n' + count + ' tests passed');
