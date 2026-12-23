// tests/anime-comfyui-ui.test.mjs - prompt mapping and the settings state.
// Run with: node tests/anime-comfyui-ui.test.mjs

import assert from 'node:assert/strict';
import { characterPrompt, scenePrompt, describeMissing } from '../js/comfyui/prompt-mapping.js';
import { createUiState, generationLabel, STATES } from '../js/comfyui/ui-state.js';
import { paramsFromCharacter } from '../js/anime/character-design.js';

let count = 0;
function test(name, fn) { fn(); count++; console.log('ok ' + count + ' - ' + name); }

// --- prompts -----------------------------------------------------------

test('a character prompt carries its real colours', () => {
  const character = { name: 'Jai', hairStyle: 'black', clothing: 'blue kurta' };
  const params = paramsFromCharacter(character);
  const result = characterPrompt(character, params);
  assert.equal(result.ok, true);
  assert.match(result.prompt, /Jai/);
  assert.match(result.prompt, new RegExp(params.hair));
  assert.match(result.prompt, new RegExp(params.outfit));
  assert.equal(result.incomplete, false);
});

test('a missing design is marked incomplete, not invented', () => {
  const character = { id: 'CHAR_004', name: 'Kaalia' };
  const result = characterPrompt(character, paramsFromCharacter(character));
  assert.equal(result.incomplete, true);
  assert.match(result.note, /incomplete/);
});

test('no character is an error, not a made-up prompt', () => {
  assert.equal(characterPrompt(null, null).ok, false);
});

test('a scene prompt keeps location, time, weather and mood', () => {
  const result = scenePrompt({ description: 'two men face each other', location: 'a rocky hill', timeOfDay: 'evening', weather: 'dry', lighting: 'golden', mood: 'tense', characters: [{ name: 'Gabbar' }, { name: 'Jai' }] });
  assert.equal(result.ok, true);
  assert.match(result.prompt, /rocky hill/);
  assert.match(result.prompt, /evening/);
  assert.match(result.prompt, /dry weather/);
  assert.match(result.prompt, /golden lighting/);
  assert.match(result.prompt, /tense mood/);
  assert.match(result.prompt, /Gabbar, Jai/);
});

test('an empty scene is an error', () => {
  assert.equal(scenePrompt({}).ok, false);
});

test('missing models and nodes are said in plain words', () => {
  const text = describeMissing(['anime.safetensors'], ['KSampler']);
  assert.match(text, /model is not installed/);
  assert.match(text, /nodes are not installed/);
  assert.equal(describeMissing([], []), '');
});

// --- settings state ----------------------------------------------------

test('the panel starts disconnected and says the app still works', () => {
  const ui = createUiState();
  assert.equal(ui.get().status, 'disconnected');
  assert.match(ui.get().message, /works without ComfyUI/);
});

test('connecting then connected moves through the states', () => {
  const ui = createUiState();
  const seen = [];
  ui.subscribe((state) => seen.push(state.status));
  ui.connecting('http://host:8188');
  ui.connected('http://host:8188', ['anime.safetensors']);
  assert.deepEqual(seen, ['disconnected', 'connecting', 'connected']);
  assert.match(ui.get().message, /1 checkpoints/);
});

test('a failure keeps a readable reason', () => {
  const ui = createUiState();
  ui.failed('The server did not answer in time.');
  assert.equal(ui.get().status, 'error');
  assert.match(ui.get().message, /did not answer/);
});

test('every state name is one of the four the panel knows', () => {
  const ui = createUiState();
  ui.connecting('x');
  assert.ok(STATES.includes(ui.get().status));
});

test('unsubscribing stops updates', () => {
  const ui = createUiState();
  let calls = 0;
  const off = ui.subscribe(() => { calls++; });
  off();
  ui.connecting('x');
  assert.equal(calls, 1);
});

// --- generation labels -------------------------------------------------

test('a queued job is never shown as finished', () => {
  assert.match(generationLabel({ state: 'queued' }), /queue/);
});

test('progress is shown as a percentage', () => {
  assert.match(generationLabel({ state: 'running', progress: 0.42 }), /42%/);
});

test('a finished job reports its image count', () => {
  assert.match(generationLabel({ state: 'completed', images: [1, 2] }), /2 image/);
});

test('a failed job shows the reason', () => {
  assert.match(generationLabel({ state: 'failed', error: 'CUDA out of memory' }), /out of memory/);
});

console.log('\n' + count + ' tests passed');
