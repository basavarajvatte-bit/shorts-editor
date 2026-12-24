import assert from 'node:assert';
import test from 'node:test';
import { SOURCE_LIMITS, checkSourceFile, sampleTimes, fitPlanToDuration, portraitStage } from '../js/anime/source-video.js';
import { demoPlan } from '../js/anime/production-bridge.js';

test('an empty file is refused', () => {
  assert.equal(checkSourceFile({ size: 0, duration: 10 }).ok, false);
});

test('a normal short video is accepted', () => {
  assert.equal(checkSourceFile({ size: 5 * 1024 * 1024, duration: 30 }).ok, true);
});

test('a too long video is refused with a readable message', () => {
  const r = checkSourceFile({ size: 1024, duration: SOURCE_LIMITS.maxSeconds + 10 });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /too long/);
});

test('a too large file is refused', () => {
  const r = checkSourceFile({ size: SOURCE_LIMITS.maxBytes + 1, duration: 10 });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /too large/);
});

test('sample times are inside the video and sorted', () => {
  const times = sampleTimes(30, 4);
  assert.equal(times.length, 4);
  assert.ok(times.every((t) => t > 0 && t < 30));
  assert.deepEqual([...times].sort((a, b) => a - b), times);
});

test('sample count is capped', () => {
  assert.ok(sampleTimes(60, 9999).length <= SOURCE_LIMITS.maxFrames);
});

test('a plan is cut to a shorter video', () => {
  const plan = demoPlan();
  const fitted = fitPlanToDuration(plan, 4);
  const total = fitted.scenes.reduce((a, s) => a + s.shots.reduce((b, x) => b + x.duration, 0), 0);
  assert.ok(total <= 4.01, String(total));
});

test('the last scene stretches to cover the audio', () => {
  const plan = demoPlan();
  const fitted = fitPlanToDuration(plan, 20);
  const total = fitted.scenes.reduce((a, s) => a + s.shots.reduce((b, x) => b + x.duration, 0), 0);
  assert.ok(total >= 19.9, String(total));
});

test('portrait stage is 9:16', () => {
  const stage = portraitStage(1280);
  assert.equal(stage.height, 1280);
  assert.equal(stage.width, 720);
});
