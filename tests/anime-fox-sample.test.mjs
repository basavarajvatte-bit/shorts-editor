import test from 'node:test';
import assert from 'node:assert/strict';
import { FOX_SAMPLE } from '../js/anime/fox-sample.js';
import { validateCode, unknownApiCalls } from '../js/anime/anime-script.js';

test('the fox sample passes the same checks as pasted code', () => {
  assert.equal(validateCode(FOX_SAMPLE).ok, true);
  assert.deepEqual(unknownApiCalls(FOX_SAMPLE), []);
  new Function('api', FOX_SAMPLE);
});
