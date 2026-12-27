import test from 'node:test';
import assert from 'node:assert/strict';
import { PARIS_BABY_SAMPLE } from '../js/anime/paris-baby.js';
import { validateCode, unknownApiCalls } from '../js/anime/anime-script.js';

test('the Paris baby sample passes the same checks as pasted code', () => {
  assert.equal(validateCode(PARIS_BABY_SAMPLE).ok, true);
  assert.deepEqual(unknownApiCalls(PARIS_BABY_SAMPLE), []);
  new Function('api', PARIS_BABY_SAMPLE);
});
