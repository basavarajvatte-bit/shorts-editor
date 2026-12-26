import test from 'node:test';
import assert from 'node:assert';
import { createProgress, STAGES, stageById, stepList } from '../js/anime/progress.js';

test('a fresh progress starts at zero with no stage', () => {
  const p = createProgress();
  assert.equal(p.percent, 0);
  assert.equal(p.stage, null);
  assert.equal(p.label, '');
});

test('stages cover 0 to 100 in order', () => {
  assert.equal(STAGES[0].from, 0);
  assert.equal(STAGES[STAGES.length - 1].to, 100);
  for (let i = 1; i < STAGES.length; i += 1) {
    assert.ok(STAGES[i].from >= STAGES[i - 1].from, 'stage ' + i + ' overlaps');
    assert.ok(STAGES[i].to >= STAGES[i].from);
  }
});

test('entering a stage lifts the number to its start', () => {
  const p = createProgress();
  assert.equal(p.enter('validate'), 0);
  assert.equal(p.enter('filter'), 25);
  assert.equal(p.stage, 'filter');
});

test('within() maps the real work into the stage range', () => {
  const p = createProgress();
  p.enter('filter');
  assert.equal(p.within(0), 25);
  assert.equal(p.within(0.5), 55);
  assert.equal(p.within(1), 85);
});

test('the number never moves backwards', () => {
  const p = createProgress();
  p.enter('filter');
  p.within(0.8);
  const high = p.percent;
  p.within(0.2);
  assert.equal(p.percent, high);
  p.enter('validate');
  assert.equal(p.percent, high);
});

test('within() ignores values outside 0..1', () => {
  const p = createProgress();
  p.enter('filter');
  assert.equal(p.within(5), 85);
  p.reset();
  p.enter('filter');
  assert.equal(p.within(-3), 25);
  assert.equal(p.within(NaN), 25);
});

test('only complete() reaches 100', () => {
  const p = createProgress();
  p.enter('verify');
  p.within(1);
  assert.equal(p.percent, 99);
  assert.equal(p.complete(), 100);
  assert.equal(p.stage, 'ready');
});

test('waiting for a file holds the number and changes the label', () => {
  const p = createProgress();
  p.enter('source');
  p.within(0.5);
  const held = p.percent;
  p.waitForFile();
  assert.equal(p.percent, held);
  assert.equal(p.waiting, true);
  assert.equal(p.label, 'Waiting for video file');
  p.enter('read');
  assert.equal(p.waiting, false);
  assert.ok(p.percent >= held);
});

test('an unknown stage changes nothing', () => {
  const p = createProgress();
  p.enter('filter');
  const before = p.percent;
  p.enter('nonsense');
  assert.equal(p.percent, before);
  assert.equal(stageById('nonsense'), null);
});

test('the step list marks done and current stages', () => {
  const list = stepList('filter');
  const filter = list.find((step) => step.id === 'filter');
  const validate = list.find((step) => step.id === 'validate');
  const mux = list.find((step) => step.id === 'mux');
  assert.equal(filter.current, true);
  assert.equal(validate.done, true);
  assert.equal(mux.done, false);
});

test('reset() puts it back to the start', () => {
  const p = createProgress();
  p.enter('filter');
  p.within(1);
  p.reset();
  assert.equal(p.percent, 0);
  assert.equal(p.stage, null);
});
