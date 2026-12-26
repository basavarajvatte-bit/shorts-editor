import test from 'node:test';
import assert from 'node:assert/strict';
import { HANUMAN_FULL } from '../js/anime/hanuman-full.js';
import { validateCode, unknownApiCalls } from '../js/anime/anime-script.js';

test('the full-body Hanuman passes the same checks as pasted code', () => {
  assert.equal(validateCode(HANUMAN_FULL).ok, true);
  assert.deepEqual(unknownApiCalls(HANUMAN_FULL), []);
  new Function('api', HANUMAN_FULL);
});
