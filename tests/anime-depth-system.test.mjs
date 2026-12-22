// tests/anime-depth-system.test.mjs - layers, order and parallax.
// Run with: node tests/anime-depth-system.test.mjs

import assert from 'node:assert/strict';
import { DEPTH, PARALLAX, depthOf, planLayers, layerOffset, drawLayerGroup, clearDepthCache } from '../js/anime/depth-system.js';
import { resolveBackground } from '../js/anime/background-system.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

test('kinds are sorted into the three depths', () => {
  assert.equal(depthOf('sky'), 'background');
  assert.equal(depthOf('houses'), 'middle');
  assert.equal(depthOf('frame'), 'foreground');
  assert.equal(depthOf('something new'), 'middle');
});

test('a background is split into back, middle and front', () => {
  const background = resolveBackground({ backgroundId: 'village_day' });
  const plan = planLayers(background);
  assert.ok(plan.background.length >= 2, JSON.stringify(plan.background.map((l) => l.kind)));
  assert.ok(plan.middle.length >= 2);
  assert.ok(plan.foreground.length >= 1);
  assert.equal(plan.all.length, background.layers.length);
});

test('drawing order is back, then middle, then front', () => {
  const plan = planLayers(resolveBackground({ backgroundId: 'village_day' }));
  const order = [...plan.background, ...plan.middle, ...plan.foreground].map((layer) => layer.depth);
  const firstMiddle = order.indexOf('middle');
  const firstFront = order.indexOf('foreground');
  assert.ok(order.slice(0, firstMiddle).every((depth) => depth === 'background'));
  assert.ok(firstFront > firstMiddle);
});

test('a layer can be hidden', () => {
  const background = resolveBackground({ backgroundId: 'village_day' });
  const plan = planLayers(background, { hidden: ['frame'] });
  assert.ok(!plan.foreground.some((layer) => layer.kind === 'frame'));
});

test('parallax is stronger nearer the front', () => {
  assert.ok(PARALLAX.foreground > PARALLAX.middle);
  assert.ok(PARALLAX.middle > PARALLAX.background);
});

test('parallax can be turned off', () => {
  const plan = planLayers(resolveBackground({ backgroundId: 'park' }), { parallax: false });
  assert.ok(plan.all.every((layer) => layer.parallax === 0));
});

test('a moving camera moves the layers by their parallax factor', () => {
  const plan = planLayers(resolveBackground({ backgroundId: 'park' }));
  const camera = { x: 0.7, y: 0.5, zoom: 1 };
  const back = layerOffset(plan.background[0], camera, 360, 640);
  const front = layerOffset(plan.foreground[0], camera, 360, 640);
  assert.ok(Math.abs(front.x) > Math.abs(back.x), JSON.stringify({ back, front }));
});

test('a centred camera moves nothing', () => {
  const plan = planLayers(resolveBackground({ backgroundId: 'park' }));
  const offset = layerOffset(plan.middle[0], { x: 0.5, y: 0.5, zoom: 1 }, 360, 640);
  assert.ok(Math.abs(offset.x) < 0.5, String(offset.x));
  assert.ok(Math.abs(offset.y) < 0.5, String(offset.y));
});

test('a missing camera is treated as centred', () => {
  const plan = planLayers(resolveBackground({ backgroundId: 'park' }));
  const offset = layerOffset(plan.middle[0], null, 360, 640);
  assert.ok(Math.abs(offset.x) < 0.5, String(offset.x));
});

test('zooming pushes the layers apart', () => {
  const plan = planLayers(resolveBackground({ backgroundId: 'park' }));
  const flat = layerOffset(plan.middle[0], { x: 0.5, y: 0.5, zoom: 1 }, 360, 640);
  const zoomed = layerOffset(plan.middle[0], { x: 0.5, y: 0.5, zoom: 1.5 }, 360, 640);
  assert.notEqual(Math.round(flat.y), Math.round(zoomed.y));
});

test('every preset produces a drawable plan', () => {
  for (const id of ['village_day', 'village_night', 'school_classroom', 'station', 'city_night',
    'forest', 'mountain', 'river', 'beach', 'hospital_room', 'restaurant', 'empty_room']) {
    const plan = planLayers(resolveBackground({ backgroundId: id }));
    assert.ok(plan.all.length >= 3, id);
  }
});

test('drawing into a fake canvas does not throw for any preset', () => {
  // A tiny stand-in for a 2D context, so the drawing code is really run.
  const calls = { count: 0 };
  const fake = new Proxy({}, {
    get(target, key) {
      if (key === 'createLinearGradient') {
        return () => ({ addColorStop: () => {} });
      }
      if (key === 'measureText') return () => ({ width: 10 });
      return (...args) => { calls.count++; return undefined; };
    },
    set() { return true; },
  });

  for (const id of ['village_day', 'village_sunset', 'village_night', 'school_classroom',
    'house_traditional_inside', 'city_night', 'forest', 'mountain', 'beach', 'restaurant']) {
    const background = resolveBackground({ backgroundId: id });
    const plan = planLayers(background);
    for (const group of [plan.background, plan.middle, plan.foreground]) {
      drawLayerGroup(fake, group, background.palette, 360, 640, { x: 0.5, y: 0.5, zoom: 1 }, 1);
    }
  }
  assert.ok(calls.count > 100, String(calls.count));
  clearDepthCache();
});

console.log('\n' + count + ' tests passed');
