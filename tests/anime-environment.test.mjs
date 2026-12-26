import test from 'node:test';
import assert from 'node:assert';
import { ENVIRONMENTS, WEATHERS, LIGHTINGS, environmentById } from '../js/anime/art/environment.js';
import { CAMERA_PRESETS, SHOT_ZOOM, createCamera, clampCamera, lerpCamera, frameCharacters, composeShot, createFollowCamera, createCameraTimeline } from '../js/anime/art/camera.js';

test('the environment list covers every category with real presets', () => {
  assert.ok(ENVIRONMENTS.length >= 20);
  const categories = new Set(ENVIRONMENTS.map((e) => e.category));
  for (const c of ['nature', 'urban', 'indoor', 'fantasy', 'india']) assert.ok(categories.has(c), c);
  assert.equal(new Set(ENVIRONMENTS.map((e) => e.id)).size, ENVIRONMENTS.length);
  for (const env of ENVIRONMENTS) {
    assert.ok(env.name && env.id, 'preset needs id and name');
    if (!env.indoor) assert.ok(Array.isArray(env.sky) && env.sky.length >= 2, env.id + ' sky');
  }
});

test('environmentById finds a preset and is safe on nonsense', () => {
  assert.equal(environmentById('classroom').id, 'classroom');
  assert.equal(environmentById('nope'), null);
});

test('weather and lighting lists exist', () => {
  for (const w of ['rain', 'heavyRain', 'snow', 'fog', 'wind', 'leaves', 'petals', 'dust', 'sunRays', 'sparkles']) {
    assert.ok(WEATHERS.includes(w), w);
  }
  for (const l of ['morning', 'noon', 'goldenHour', 'sunset', 'night', 'moonlight', 'warmIndoor', 'coolIndoor', 'backlight']) {
    assert.ok(LIGHTINGS.includes(l), l);
  }
});

test('every camera preset has a zoom and a real name', () => {
  for (const name of ['wide', 'medium', 'closeup', 'extremeCloseup', 'overShoulder', 'twoCharacter', 'lowAngle', 'highAngle', 'tracking', 'reveal']) {
    assert.ok(CAMERA_PRESETS.includes(name), name);
    assert.ok(SHOT_ZOOM[name] > 0, name);
  }
  assert.ok(SHOT_ZOOM.closeup > SHOT_ZOOM.medium);
  assert.ok(SHOT_ZOOM.extremeCloseup > SHOT_ZOOM.closeup);
});

test('the camera clamps to its boundaries', () => {
  const c = clampCamera({ x: 9999, y: -9999, zoom: 9, rotation: 0 }, { minX: 0, maxX: 1000, minY: -500, maxY: 0, minZoom: 1, maxZoom: 3 });
  assert.equal(c.x, 1000);
  assert.equal(c.y, -500);
  assert.equal(c.zoom, 3);
});

test('camera interpolation is smooth and clamped', () => {
  const a = createCamera({ x: 0, zoom: 1 });
  const b = createCamera({ x: 100, zoom: 2 });
  const mid = lerpCamera(a, b, 0.5);
  assert.equal(mid.x, 50);
  assert.equal(mid.zoom, 1.5);
  assert.deepEqual(lerpCamera(a, b, 0), a);
  assert.deepEqual(lerpCamera(a, b, 2), b);
  assert.deepEqual(lerpCamera(a, b, -1), a);
});

test('framing keeps one character inside the safe area', () => {
  const framed = frameCharacters([{ x: 600, height: 400 }], { width: 1280, height: 720 });
  assert.equal(framed.x, 600);
  assert.ok(framed.zoom > 0.6 && framed.zoom <= 3.5);
  // the character (400 tall) must fit inside the frame at that zoom
  assert.ok(400 * framed.zoom <= 720 * 0.8);
});

test('framing two characters pulls back and centres between them', () => {
  const one = frameCharacters([{ x: 600, height: 400 }], { width: 1280, height: 720 });
  const two = frameCharacters([{ x: 300, height: 400 }, { x: 900, height: 400 }], { width: 1280, height: 720 });
  assert.ok(two.zoom <= one.zoom);
  assert.ok(two.x > 300 && two.x < 900);
  assert.ok(Math.abs(two.x - 600) < 1);
});

test('framing a group keeps every character inside the frame', () => {
  const chars = [{ x: 200, height: 380 }, { x: 500, height: 380 }, { x: 800, height: 380 }, { x: 1100, height: 380 }];
  const framed = frameCharacters(chars, { width: 1280, height: 720 });
  for (const c of chars) {
    const screenX = (c.x - framed.x) * framed.zoom + 640;
    assert.ok(screenX > 0 && screenX < 1280, 'character at ' + screenX.toFixed(0));
  }
});

test('framing with no characters is safe', () => {
  const framed = frameCharacters([], { width: 1280, height: 720 });
  assert.deepEqual(framed, { x: 0, y: 0, zoom: 1, rotation: 0 });
});

test('composition picks a different shot for talk than for running', () => {
  const talk = composeShot([{ x: 600, height: 400 }], 'talk', { width: 1280, height: 720 });
  const run = composeShot([{ x: 600, height: 400 }], 'run', { width: 1280, height: 720 });
  assert.equal(talk.preset, 'closeup');
  assert.equal(run.preset, 'tracking');
  assert.ok(talk.camera.zoom > run.camera.zoom);
  const two = composeShot([{ x: 400, height: 400 }, { x: 900, height: 400 }], 'talk', { width: 1280, height: 720 });
  assert.equal(two.preset, 'twoCharacter');
});

test('the follow camera has a dead zone and never jumps', () => {
  const follow = createFollowCamera({ deadZone: 40, start: { x: 0, y: 0, zoom: 1 } });
  // a small move stays inside the dead zone
  follow.update({ x: 20, y: 0 }, 0.016);
  assert.equal(follow.camera.x, 0);
  // a big move is followed smoothly, not in one jump
  for (let i = 0; i < 60; i += 1) follow.update({ x: 400, y: 0 }, 0.016);
  assert.ok(follow.camera.x > 0 && follow.camera.x <= 400);
  assert.ok(follow.camera.x > 300);
});

test('the follow camera respects its bounds', () => {
  const follow = createFollowCamera({ deadZone: 0, bounds: { minX: -100, maxX: 100 }, start: { x: 0, y: 0, zoom: 1 } });
  for (let i = 0; i < 200; i += 1) follow.update({ x: 5000, y: 0 }, 0.05);
  assert.ok(follow.camera.x <= 100);
});

test('the camera timeline blends between shots', () => {
  const timeline = createCameraTimeline([
    { at: 0, camera: { x: 0, zoom: 1 }, blend: 0.5 },
    { at: 2, camera: { x: 200, zoom: 2 }, blend: 0.5 },
    { at: 4, camera: { x: 400, zoom: 1.5 }, blend: 0.5 },
  ]);
  assert.equal(timeline.cameraAt(0).x, 0);
  assert.equal(timeline.cameraAt(2.5).x, 200);
  // the blend happens in the 0.5 s before the next shot starts (at 2 s)
  const mid = timeline.cameraAt(1.75);
  assert.ok(mid.x > 0 && mid.x < 200, 'should be blending: ' + mid.x);
  assert.deepEqual(timeline.cameraAt(1.75), timeline.cameraAt(1.75));
  assert.ok(createCameraTimeline([]).cameraAt(1));
});
