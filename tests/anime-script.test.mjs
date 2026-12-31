import test from 'node:test';
import assert from 'node:assert';
import { buildPrompt, validateCode, unknownApiCalls, SAMPLE_CODE, sampleNames, API_FUNCTIONS, EXPRESSIONS, POSES, API_VERSION } from '../js/anime/anime-script.js';

test('an empty story gives an error, not a prompt', () => {
  const r = buildPrompt({ story: '   ' });
  assert.equal(r.ok, false);
  assert.match(r.error, /story/i);
});

test('the prompt carries the story, the title and the duration', () => {
  const r = buildPrompt({ story: 'Ek ladka jungle me monster se milta hai.', title: 'Jungle', duration: 15 });
  assert.equal(r.ok, true);
  assert.match(r.prompt, /jungle me monster/);
  assert.match(r.prompt, /Jungle/);
  assert.match(r.prompt, /15 seconds/);
});

test('the prompt lists the real api functions and expressions', () => {
  const r = buildPrompt({ story: 'test' });
  for (const fn of API_FUNCTIONS) assert.ok(r.prompt.includes(fn.name), 'prompt is missing ' + fn.name);
  for (const e of EXPRESSIONS) assert.ok(r.prompt.includes(e), 'prompt is missing expression ' + e);
  assert.ok(r.prompt.includes(API_VERSION));
});

test('every sample passes validation', () => {
  for (const name of sampleNames()) {
    const result = validateCode(SAMPLE_CODE[name]);
    assert.equal(result.ok, true, name + ': ' + result.errors.join(' '));
  }
});

test('every sample only calls real api functions', () => {
  for (const name of sampleNames()) {
    assert.deepEqual(unknownApiCalls(SAMPLE_CODE[name]), [], name);
  }
});

test('there are five samples (talking, conversation, rooftop, flying, monster)', () => {
  // rooftop was added on main after this test was written.
  assert.equal(sampleNames().length, 5);
  for (const name of ['talking', 'conversation', 'rooftop', 'flying', 'monster']) {
    assert.ok(sampleNames().includes(name), name);
  }
});

test('empty code is refused', () => {
  assert.equal(validateCode('').ok, false);
  assert.equal(validateCode('   ').ok, false);
});

test('code without the two functions is refused', () => {
  const result = validateCode('console.log("hi")');
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /createAnime/);
  assert.match(result.errors.join(' '), /renderAnime/);
});

test('network and eval calls are refused', () => {
  const base = 'function createAnime(api) { fetch("http://x") }\nfunction renderAnime(ctx, t, api) {}';
  const result = validateCode(base);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /fetch/);
  assert.equal(validateCode('function createAnime(api) { eval("1") }\nfunction renderAnime() {}').ok, false);
});

test('an unknown api call is reported', () => {
  const code = 'function createAnime(api) { api.makeMagic(); }\nfunction renderAnime(ctx, t, api) {}';
  assert.deepEqual(unknownApiCalls(code), ['makeMagic']);
});

test('code with only real api calls reports none unknown', () => {
  const code = "function createAnime(api) { api.createScene('S1', { start: 0, end: 5 }); api.drawText('x', 0.5, 0.1); }";
  assert.deepEqual(unknownApiCalls(code), []);
});
