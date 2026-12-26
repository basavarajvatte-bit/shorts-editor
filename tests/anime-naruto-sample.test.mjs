import test from 'node:test';
import assert from 'node:assert/strict';
import { NARUTO_SAMPLE } from '../js/anime/naruto-sample.js';
import { validateCode, unknownApiCalls } from '../js/anime/anime-script.js';

test('the ninja boy sample passes the same checks as pasted code', () => {
  assert.equal(validateCode(NARUTO_SAMPLE).ok, true);
  assert.deepEqual(unknownApiCalls(NARUTO_SAMPLE), []);
  new Function('api', NARUTO_SAMPLE);
});

test('the sample draws a head band after the hair so the plate stays visible', () => {
  const hair = NARUTO_SAMPLE.indexOf('spiky blonde hair');
  const band = NARUTO_SAMPLE.indexOf('forehead protector');
  assert.ok(hair > 0 && band > hair, 'the band must come after the hair');
});
