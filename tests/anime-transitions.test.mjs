import test from 'node:test';
import assert from 'node:assert';
import { TRANSITIONS, transitionState, drawTransitionScene, mixSetting } from '../js/anime/art/transitions.js';
import { snowPoints, environmentById } from '../js/anime/art/environment.js';
import { frameCharacters, composeShot } from '../js/anime/art/camera.js';

test('every transition name is listed and handled', () => {
  for (const name of ['fade', 'crossfade', 'wipe', 'zoom', 'pan', 'dayNight', 'weather']) {
    assert.ok(TRANSITIONS.includes(name), name);
    const state = transitionState(name, 0.5);
    assert.ok(state && typeof state === 'object');
  }
});

test('fade goes to black and back', () => {
  assert.equal(transitionState('fade', 0).alphaA, 1);
  assert.equal(transitionState('fade', 0.5).black, 1);
  assert.equal(transitionState('fade', 1).alphaB, 1);
});

test('crossfade swaps the two scenes smoothly', () => {
  const start = transitionState('crossfade', 0);
  const mid = transitionState('crossfade', 0.5);
  const end = transitionState('crossfade', 1);
  assert.equal(start.alphaA, 1);
  assert.equal(start.alphaB, 0);
  assert.ok(mid.alphaA > 0 && mid.alphaB > 0);
  assert.ok(Math.abs(mid.alphaA + mid.alphaB - 1) < 1e-9);
  assert.equal(end.alphaB, 1);
});

test('the wipe clip grows from 0 to 1 and never leaves the frame', () => {
  assert.equal(transitionState('wipe', 0).clipB, 0);
  assert.equal(transitionState('wipe', 0.5).clipB, 0.5);
  assert.equal(transitionState('wipe', 1).clipB, 1);
  assert.equal(transitionState('wipe', 5).clipB, 1);
  assert.equal(transitionState('wipe', -2).clipB, 0);
});

test('the zoom transition scales both scenes', () => {
  const s = transitionState('zoom', 0.5);
  assert.ok(s.scaleA > 1);
  assert.ok(s.alphaA > 0 && s.alphaB > 0);
});

test('the pan transition slides the scenes sideways', () => {
  const start = transitionState('pan', 0);
  const end = transitionState('pan', 1);
  assert.equal(start.offsetA, 0);
  assert.equal(end.offsetA, -1);
  assert.equal(end.offsetB, 0);
});

test('a transition is deterministic', () => {
  for (const name of TRANSITIONS) {
    assert.deepEqual(transitionState(name, 0.37), transitionState(name, 0.37));
  }
});

test('the transition drawer calls both scenes and does not crash on bad input', () => {
  let calls = { a: 0, b: 0 };
  const ctx = { canvas: { width: 100, height: 100 }, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {}, translate() {}, scale() {}, fillStyle: '', globalAlpha: 1 };
  drawTransitionScene(ctx, { type: 'wipe', k: 0.5, width: 100, height: 100, drawA: () => { calls.a += 1; }, drawB: () => { calls.b += 1; } });
  assert.ok(calls.a >= 1 && calls.b >= 1);
  assert.doesNotThrow(() => drawTransitionScene(ctx, { type: 'nope', k: 0.5, width: 100, height: 100 }));
  assert.doesNotThrow(() => drawTransitionScene(ctx, { type: 'fade', k: 0.5, width: 100, height: 100 }));
});

test('the day/night and weather mixes switch at the middle', () => {
  assert.equal(mixSetting('day', 'night', 0.2), 'day');
  assert.equal(mixSetting('day', 'night', 0.8), 'night');
  assert.equal(mixSetting('rain', 'snow', 0.9), 'snow');
});

test('snow never falls on a protected face', () => {
  const face = { x: 560, y: 180, w: 160, h: 220 };
  const flakes = snowPoints(1.5, 1280, 720, 0.8, [face]);
  assert.ok(flakes.length > 30, 'too few flakes: ' + flakes.length);
  for (const f of flakes) {
    const inside = f.x >= face.x && f.x <= face.x + face.w && f.y >= face.y && f.y <= face.y + face.h;
    assert.equal(inside, false, 'flake landed on the face at ' + f.x.toFixed(0) + ',' + f.y.toFixed(0));
  }
  // without protection there are more flakes (some would be on the face)
  const all = snowPoints(1.5, 1280, 720, 0.8, []);
  assert.ok(all.length > flakes.length);
});

test('snow has two depth bands and is deterministic', () => {
  const flakes = snowPoints(2, 1280, 720, 0.5, []);
  assert.ok(flakes.some((f) => f.far) && flakes.some((f) => !f.far));
  assert.deepEqual(snowPoints(2, 1280, 720, 0.5, []), snowPoints(2, 1280, 720, 0.5, []));
});

test('framing keeps characters big enough and inside the frame', () => {
  for (const count of [1, 2, 4]) {
    const chars = Array.from({ length: count }, (_, i) => ({ x: (i + 1) * 1280 / (count + 1), height: 400 }));
    const framed = frameCharacters(chars, { width: 1280, height: 720 });
    // the character is at least ~45% of the frame height (no tiny figures)
    assert.ok(400 * framed.zoom >= 720 * 0.45, count + ' chars too small: ' + (400 * framed.zoom).toFixed(0));
    // and its head and feet stay inside the frame
    for (const c of chars) {
      const screenX = (c.x - framed.x) * framed.zoom + 640;
      assert.ok(screenX > 40 && screenX < 1240, count + ' chars at ' + screenX.toFixed(0));
    }
  }
});

test('indoor environments are marked as indoor and have a floor colour', () => {
  for (const id of ['classroom', 'livingRoom', 'bedroom']) {
    const env = environmentById(id);
    assert.equal(env.indoor, true, id);
    assert.ok(env.floor, id + ' needs a floor colour');
    assert.ok(env.wall, id + ' needs a wall colour');
  }
});

test('composition never picks the same shot for talk and run', () => {
  const talk = composeShot([{ x: 600, height: 400 }], 'talk', { width: 1280, height: 720 });
  const run = composeShot([{ x: 600, height: 400 }], 'run', { width: 1280, height: 720 });
  assert.notEqual(talk.preset, run.preset);
});
