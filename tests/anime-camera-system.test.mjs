// tests/anime-camera-system.test.mjs - the camera.
// Run with: node tests/anime-camera-system.test.mjs

import assert from 'node:assert/strict';
import {
  CAMERA_MODES, SHOTS, shotIds, getShot, shotLimitations, cameraAt, keyForShot, cameraTransform,
} from '../js/anime/camera-system.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

const KEYS = [
  { t: 0, x: 0.5, y: 0.5, zoom: 1, mode: 'static', shot: 'wide', transition: 1 },
  { t: 3, x: 0.4, y: 0.4, zoom: 2, mode: 'zoomIn', shot: 'closeUp', transition: 1 },
  { t: 6, x: 0.6, y: 0.45, zoom: 1.5, mode: 'panRight', shot: 'medium', transition: 1 },
];

test('there are at least ten shot presets, including the widescreen ones', () => {
  assert.ok(SHOTS.length >= 10, String(SHOTS.length));
  for (const id of ['extremeWide', 'mediumCloseUp']) {
    assert.equal(getShot(id).id, id);
  }
  for (const id of ['wide', 'full', 'medium', 'closeUp', 'extremeCloseUp', 'overShoulder',
    'twoCharacter', 'characterFocus', 'environment', 'staticDialogue']) {
    assert.equal(getShot(id).id, id);
  }
});

test('the camera modes from the brief exist', () => {
  for (const mode of ['static', 'panLeft', 'panRight', 'panUp', 'panDown', 'zoomIn', 'zoomOut',
    'zoomToCharacter', 'zoomToLocation', 'follow', 'shake', 'reset']) {
    assert.ok(CAMERA_MODES.includes(mode), mode);
  }
});

test('a shot that cannot be framed says so', () => {
  assert.ok(shotLimitations('overShoulder').length === 1);
  assert.deepEqual(shotLimitations('wide'), []);
});

test('no keys means a centred camera', () => {
  const camera = cameraAt([], 2);
  assert.deepEqual({ x: camera.x, y: camera.y, zoom: camera.zoom }, { x: 0.5, y: 0.5, zoom: 1 });
});

test('before the first key the first key holds', () => {
  assert.equal(cameraAt(KEYS, -2).zoom, 1);
});

test('after the last key the last key holds', () => {
  assert.equal(cameraAt(KEYS, 99).zoom, 1.5);
});

test('the camera interpolates inside the transition', () => {
  // The first transition lasts 1 s, so half way through it the camera is part
  // way to the second key.
  const middle = cameraAt(KEYS, 0.5);
  assert.ok(middle.zoom > 1 && middle.zoom < 2, String(middle.zoom));
  // After the transition it holds the key.
  assert.equal(cameraAt(KEYS, 2.5).zoom, 2);
});

test('a transition finishes inside its duration and then holds', () => {
  const keys = [
    { t: 0, zoom: 1, transition: 0.5 },
    { t: 4, zoom: 2, transition: 0.5 },
  ];
  const arrived = cameraAt(keys, 1);
  assert.equal(Math.round(arrived.zoom * 100) / 100, 2);
});

test('seeking backwards gives the same camera', () => {
  const forward = [0, 1, 2, 3, 4, 5, 6].map((t) => cameraAt(KEYS, t));
  const backward = [6, 5, 4, 3, 2, 1, 0].map((t) => cameraAt(KEYS, t)).reverse();
  assert.deepEqual(forward, backward);
});

test('the same time always gives the same camera', () => {
  for (let attempt = 0; attempt < 4; attempt++) {
    assert.deepEqual(cameraAt(KEYS, 2.3), cameraAt(KEYS, 2.3));
  }
});

test('keys out of order are sorted', () => {
  const messy = [{ t: 6, zoom: 1.5 }, { t: 0, zoom: 1 }, { t: 3, zoom: 2 }];
  assert.equal(cameraAt(messy, 0).zoom, 1);
  assert.equal(cameraAt(messy, 3).zoom, 2);
});

test('silly values are clamped, not trusted', () => {
  const camera = cameraAt([{ t: 0, x: -5, y: 9, zoom: 99 }], 0);
  assert.equal(camera.x, 0);
  assert.equal(camera.y, 1);
  assert.equal(camera.zoom, 4);
});

test('a rubbish time becomes zero', () => {
  assert.equal(cameraAt(KEYS, 'later').zoom, 1);
});

test('shake wobbles, deterministically', () => {
  const keys = [{ t: 0, mode: 'shake', transition: 0 }];
  const first = cameraAt(keys, 1.3).shake;
  const again = cameraAt(keys, 1.3).shake;
  assert.equal(first, again);
  assert.notEqual(cameraAt(keys, 1.3).shake, cameraAt(keys, 1.9).shake);
});

test('a still camera does not shake', () => {
  assert.equal(cameraAt([{ t: 0, mode: 'static' }], 1).shake, 0);
});

test('the shots are ordered from widest to closest', () => {
  const zooms = ['extremeWide', 'wide', 'full', 'medium', 'mediumCloseUp', 'closeUp', 'extremeCloseUp']
    .map((id) => getShot(id).zoom);
  // The two widest are both the whole frame; from there it only gets closer.
  for (let index = 1; index < zooms.length; index++) {
    assert.ok(zooms[index] >= zooms[index - 1], zooms.join(','));
  }
  assert.ok(zooms[zooms.length - 1] > zooms[0], zooms.join(','));
});

test('a shot key follows the character it points at', () => {
  const key = keyForShot('closeUp', 2, { id: 'CHAR_001', x: 100, y: 400 });
  assert.equal(key.target, 'CHAR_001');
  assert.ok(Math.abs(key.x - 100 / 360) < 1e-9);
  assert.ok(key.zoom > 2);
});

test('a shot key with no character stays centred', () => {
  const key = keyForShot('wide', 0, null);
  assert.equal(key.x, 0.5);
  assert.equal(key.target, null);
});

test('the canvas transform zooms and follows', () => {
  // A centred camera at zoom 1 needs no shift at all.
  const flat = cameraTransform({ x: 0.5, y: 0.5, zoom: 1 }, 360, 640);
  assert.deepEqual({ scale: flat.scale, x: Math.round(flat.translateX), y: Math.round(flat.translateY) }, { scale: 1, x: 0, y: 0 });

  const zoomed = cameraTransform({ x: 0.5, y: 0.5, zoom: 2 }, 360, 640);
  assert.equal(zoomed.scale, 2);
});

test('every shot id is unique', () => {
  assert.equal(new Set(shotIds()).size, shotIds().length);
});

console.log('\n' + count + ' tests passed');
