import assert from 'node:assert';
import test from 'node:test';
import { VISION_PLAN_VERSION, validateVisionPlan, buildVisionPlan, checkFrameReading } from '../js/anime/vision-plan.js';
import { createProvider, analyseFrames, createTestProvider } from '../js/anime/vision-provider.js';

const source = { duration: 6, width: 540, height: 960 };
const readings = [
  { time: 0.5, characters: [{ id: 'C1', description: 'person in red shirt', action: 'idle', expression: 'neutral', confidence: 0.8 }] },
  { time: 1.5, characters: [{ id: 'C1', description: 'person in red shirt', action: 'walk', expression: 'happy', confidence: 0.7 }] },
  { time: 3.0, characters: [{ id: 'C1', description: 'person in red shirt', action: 'idle', expression: 'neutral' }, { id: 'C2', description: 'person in blue jacket', action: 'talk', expression: 'neutral', confidence: 0.6 }] },
  { time: 4.5, characters: [{ id: 'C1', description: 'person in red shirt', action: 'idle', expression: 'neutral' }, { id: 'C2', description: 'person in blue jacket', action: 'talk', expression: 'happy' }] },
];

test('a plan built from readings is valid', () => {
  const plan = buildVisionPlan(readings, source);
  assert.equal(plan.version, VISION_PLAN_VERSION);
  assert.equal(plan.scenes.length, 2);
  assert.deepEqual(validateVisionPlan(plan).errors, []);
});

test('scenes keep their timestamps in order', () => {
  const plan = buildVisionPlan(readings, source);
  assert.equal(plan.scenes[0].start, 0.5);
  assert.equal(plan.scenes[0].end, 1.5);
  assert.equal(plan.scenes[1].start, 3.0);
  assert.ok(plan.scenes[1].end >= plan.scenes[1].start);
});

test('a character keeps the same description across scenes', () => {
  const plan = buildVisionPlan(readings, source);
  const first = plan.scenes[0].characters[0];
  const later = plan.scenes[1].characters[0];
  assert.equal(first.id, 'C1');
  assert.equal(first.description, later.description);
});

test('a description change for the same id is refused', () => {
  const plan = buildVisionPlan([
    { time: 0.5, characters: [{ id: 'C1', description: 'red shirt' }] },
    { time: 1.5, characters: [{ id: 'C1', description: 'red shirt' }, { id: 'C2', description: 'blue jacket' }] },
    { time: 2.5, characters: [{ id: 'C1', description: 'green shirt' }] },
  ], source);
  assert.equal(plan.scenes.length, 3);
  const result = validateVisionPlan(plan);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /changed description/);
});

test('out of order scenes are refused', () => {
  const plan = buildVisionPlan(readings, source);
  plan.scenes[1].start = 1.0;
  assert.equal(validateVisionPlan(plan).ok, false);
});

test('a confidence outside 0..1 is refused', () => {
  const plan = buildVisionPlan([{ time: 0.5, characters: [{ id: 'C1', description: 'x', confidence: 1.7 }] }], source);
  const result = validateVisionPlan(plan);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /confidence/);
});

test('an unsupported action or expression is refused', () => {
  const plan = buildVisionPlan([{ time: 0.5, characters: [{ id: 'C1', description: 'x', action: 'fly', expression: 'smug' }] }], source);
  const result = validateVisionPlan(plan);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /unsupported action/);
  assert.match(result.errors.join(' '), /unsupported expression/);
});

test('a scene ending after the source video is refused', () => {
  const plan = buildVisionPlan([{ time: 0.5, characters: [{ id: 'C1', description: 'x' }] }], { duration: 0.2 });
  assert.equal(validateVisionPlan(plan).ok, false);
});

test('a missing frame reading is refused', () => {
  assert.equal(checkFrameReading(null).ok, false);
  assert.equal(checkFrameReading({ time: 1, characters: [{ description: 'no id' }] }).ok, false);
});

test('the test provider turns readings into a valid plan', async () => {
  const provider = createTestProvider(readings);
  const frames = readings.map((reading) => ({ time: reading.time, width: 540, height: 960, dataUrl: 'data:,' }));
  const result = await analyseFrames(provider, frames, { source });
  assert.equal(result.ok, true);
  assert.equal(result.frames, 4);
  assert.equal(provider.kind, 'test');
});

test('a provider that fails stops the run and does not fall back', async () => {
  const provider = createProvider({
    id: 'broken', name: 'Broken provider', kind: 'model',
    readFrame: async () => { throw new Error('model not loaded'); },
  });
  const result = await analyseFrames(provider, [{ time: 0.5 }], { source });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /model not loaded/);
  assert.equal(result.plan, undefined);
});

test('a provider that is not ready is refused', async () => {
  const provider = createProvider({ id: 'x', name: 'X', kind: 'model', isReady: () => false, readFrame: async () => ({}) });
  const result = await analyseFrames(provider, [{ time: 0.5 }], { source });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /not ready/);
});

test('a slow provider times out', async () => {
  const provider = createProvider({
    id: 'slow', name: 'Slow provider', kind: 'model',
    readFrame: () => new Promise(() => {}),
  });
  const result = await analyseFrames(provider, [{ time: 0.5 }], { source, timeoutMs: 30 });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /timed out/);
});

test('an invalid provider response is refused', async () => {
  const provider = createProvider({ id: 'bad', name: 'Bad provider', kind: 'model', readFrame: async () => ({ time: 0.5 }) });
  const result = await analyseFrames(provider, [{ time: 0.5 }], { source });
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /character list/);
});

test('no provider means no plan', async () => {
  const result = await analyseFrames(null, [{ time: 0.5 }], { source });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /No vision provider/);
});
