import test from 'node:test';
import assert from 'node:assert/strict';
import { PARIS_MEGA_SAMPLE } from '../js/anime/paris-mega.js';
import { validateCode, unknownApiCalls } from '../js/anime/anime-script.js';

test('the Paris effects show passes the same checks as pasted code', () => {
  assert.equal(validateCode(PARIS_MEGA_SAMPLE).ok, true);
  assert.deepEqual(unknownApiCalls(PARIS_MEGA_SAMPLE), []);
  new Function('api', PARIS_MEGA_SAMPLE);
});
