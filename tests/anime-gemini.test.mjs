import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAnimeCode, extractCode, MODELS } from '../js/anime/gemini.js';

const CODE = "function createAnime(api) { api.createScene('S1', { start: 0, end: 10 }); }\nfunction renderAnime(ctx, time, api) {}";
const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });
const good = reply(200, { candidates: [{ content: { parts: [{ text: 'x', thought: true }, { text: '```js\n' + CODE + '\n```' }] } }] });

test('takes the code out of a fenced answer', () => {
  assert.equal(extractCode('ok\n```javascript\nlet a;\n```'), 'let a;');
});

test('falls back to the second model when the first is out of quota', async () => {
  const used = [];
  const result = await generateAnimeCode('story', 'k', async (url) => {
    used.push(url);
    return used.length === 1 ? reply(429, {}) : good;
  });
  assert.equal(result.code, CODE);
  assert.equal(result.model, MODELS[1]);
  assert.ok(!used.some((u) => u.includes('key=')));
});

test('a bad key stops at once and empty input is refused', async () => {
  let calls = 0;
  const result = await generateAnimeCode('s', 'k', async () => { calls += 1; return reply(400, { error: { message: 'API key not valid' } }); });
  assert.equal(calls, 1);
  assert.match(result.error, /API key not valid/);
  assert.equal((await generateAnimeCode('', 'k')).ok, false);
  assert.equal((await generateAnimeCode('s', '')).ok, false);
});

test('progress percentages only go up to 59 while writing, then follow the video', async () => {
  const { writingPercent, videoPercent } = await import('../js/anime/gemini.js');
  assert.equal(writingPercent(0), 0);
  assert.ok(writingPercent(30) > writingPercent(10));
  assert.ok(writingPercent(100000) <= 59);
  assert.equal(videoPercent('Rendering 5.0 s of 10.0 s ...'), 79);
  assert.equal(videoPercent('Ready. 100 KB, 10.0 s.'), 100);
  assert.equal(videoPercent('Code tayyar'), null);
});
