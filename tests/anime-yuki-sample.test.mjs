import test from 'node:test';
import assert from 'node:assert/strict';
import { YUKI_SAMPLE } from '../js/anime/yuki-sample.js';
import { validateCode, unknownApiCalls } from '../js/anime/anime-script.js';

test('the yuki sample passes the same checks as pasted code', () => {
  assert.equal(validateCode(YUKI_SAMPLE).ok, true);
  assert.deepEqual(unknownApiCalls(YUKI_SAMPLE), []);
  new Function('api', YUKI_SAMPLE);
});
