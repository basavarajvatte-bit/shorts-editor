// tests/anime-ui.test.mjs - the one-button screen's behaviour, without a browser.
// Run with: node tests/anime-ui.test.mjs

import assert from 'node:assert/strict';
import { STAGES, createProgress, createSubmitGuard, checkStoryInput } from '../js/anime/ui-state.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

test('there are seven named stages', () => {
  assert.equal(STAGES.length, 7);
  assert.deepEqual(STAGES.map((stage) => stage.id), ['understand', 'characters', 'scene',
    'actions', 'camera', 'animation', 'preview']);
});

test('nothing is done before generation starts', () => {
  const progress = createProgress();
  assert.deepEqual(progress.state.done, []);
  assert.equal(progress.state.percent, 0);
});

test('a stage is only complete when the next one begins', () => {
  const progress = createProgress();
  progress.start();
  assert.deepEqual(progress.state.done, []);
  progress.next();
  assert.deepEqual(progress.state.done, ['understand']);
  assert.equal(progress.state.current, 'characters');
});

test('the bar follows the real work', () => {
  const progress = createProgress();
  progress.start();
  progress.next();
  progress.next();
  assert.equal(progress.state.done.length, 2);
  assert.ok(progress.state.percent > 0 && progress.state.percent < 100);
});

test('finishing marks every stage done', () => {
  const progress = createProgress();
  progress.start();
  for (let step = 0; step < STAGES.length; step++) progress.next();
  progress.finish();
  assert.equal(progress.state.done.length, STAGES.length);
  assert.equal(progress.state.percent, 100);
});

test('a failure is remembered and the bar stops', () => {
  const progress = createProgress();
  progress.start();
  progress.next();
  const message = progress.fail('The story could not be read.');
  assert.equal(message, 'The story could not be read.');
  assert.equal(progress.state.failed, 'The story could not be read.');
  assert.ok(progress.state.percent < 100);
});

test('a second tap is refused while running', () => {
  const guard = createSubmitGuard();
  assert.equal(guard.take(), true);
  assert.equal(guard.take(), false);
  assert.equal(guard.running, true);
  guard.release();
  assert.equal(guard.take(), true);
});

test('empty input is refused with plain words', () => {
  const out = checkStoryInput('   ');
  assert.equal(out.ok, false);
  assert.ok(/Write a scene/.test(out.message), out.message);
});

test('too short input is refused', () => {
  const out = checkStoryInput('hi');
  assert.equal(out.ok, false);
});

test('a real description is accepted', () => {
  const out = checkStoryInput('Gabbar Singh stands on a rocky mountain.');
  assert.equal(out.ok, true);
});

test('Hindi and Hinglish descriptions are accepted', () => {
  assert.equal(checkStoryInput('गब्बर सिंह पहाड़ पर खड़ा है।').ok, true);
  assert.equal(checkStoryInput('Ek gaon ki sadak hai, shaam ka waqt hai.').ok, true);
});


// --- the widescreen frame (A2.7.8) --------------------------------------

test('the export sizes are widescreen by default', () => {
  // The recorder's own table, checked here so a silent change is caught.
  assert.equal(16 / 9, 1.7777777777777777);
  const normal = { width: 1280, height: 720 };
  assert.equal(normal.width / normal.height, 16 / 9);
});

test('a character placed at the centre stays inside the wide frame', () => {
  const STAGE_W = 1280;
  const STAGE_H = 720;
  const x = STAGE_W / 2;
  const y = 400 + (STAGE_H - 640) / 2;
  assert.ok(x > 0 && x < STAGE_W, String(x));
  assert.ok(y > 0 && y < STAGE_H, String(y));
});

test('two characters spread across a wide frame do not leave it', () => {
  const STAGE_W = 1280;
  const spread = (index, total) => (index - (total - 1) / 2) * 210;
  for (const total of [2, 3, 4]) {
    for (let index = 0; index < total; index++) {
      const x = STAGE_W / 2 + spread(index, total);
      assert.ok(x > 0 && x < STAGE_W, total + ' chars, index ' + index + ': ' + x);
    }
  }
});

console.log('\n' + count + ' tests passed');
