// tests/anime-composition.test.mjs - where characters stand in a wide frame.
// Run with: node tests/anime-composition.test.mjs

import assert from 'node:assert/strict';
import { composition, stageFor, describeComposition } from '../js/anime/composition.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

const FRAME = { width: 1280, height: 720 };

test('one character stands in the middle', () => {
  const places = composition(1, 'medium', FRAME);
  assert.equal(places.length, 1);
  assert.equal(places[0].x, 640);
});

test('two characters stand either side with room between them', () => {
  const places = composition(2, 'medium', FRAME);
  assert.ok(places[0].x < 640 && places[1].x > 640);
  assert.ok(places[1].x - places[0].x > 200, String(places[1].x - places[0].x));
});

test('three characters are evenly spaced', () => {
  const places = composition(3, 'medium', FRAME);
  const gapOne = places[1].x - places[0].x;
  const gapTwo = places[2].x - places[1].x;
  assert.ok(Math.abs(gapOne - gapTwo) < 2, gapOne + ' vs ' + gapTwo);
});

test('four characters stay inside the frame', () => {
  const places = composition(4, 'medium', FRAME);
  assert.equal(places.length, 4);
  for (const place of places) {
    assert.ok(place.x > 0 && place.x < FRAME.width, String(place.x));
    assert.ok(place.inside, JSON.stringify(place));
  }
});

test('nobody is clipped at any shot, for one to four people', () => {
  for (const shot of ['extremeWide', 'wide', 'full', 'medium', 'mediumCloseUp', 'closeUp', 'extremeCloseUp']) {
    for (let people = 1; people <= 4; people++) {
      for (const place of composition(people, shot, FRAME)) {
        assert.ok(place.x > 40 && place.x < FRAME.width - 40, shot + '/' + people + ': ' + place.x);
        assert.ok(place.y > 0 && place.y < FRAME.height, shot + '/' + people + ': ' + place.y);
      }
    }
  }
});

test('a closer shot draws a bigger character', () => {
  const wide = composition(1, 'wide', FRAME)[0].scale;
  const medium = composition(1, 'medium', FRAME)[0].scale;
  const close = composition(1, 'closeUp', FRAME)[0].scale;
  assert.ok(wide < medium && medium < close, [wide, medium, close].join(','));
});

test('the feet sit lower in a closer shot', () => {
  const wide = composition(1, 'wide', FRAME)[0];
  const close = composition(1, 'closeUp', FRAME)[0];
  const wideFeet = wide.y + 150 * wide.scale;
  const closeFeet = close.y + 150 * close.scale;
  assert.ok(closeFeet > wideFeet, wideFeet + ' vs ' + closeFeet);
});

test('an unknown shot falls back to a medium stage', () => {
  assert.deepEqual(stageFor('moonShot'), stageFor('medium'));
});

test('an empty cast has no positions', () => {
  assert.deepEqual(composition(0, 'medium', FRAME), []);
});

test('the same cast and shot always give the same staging', () => {
  assert.deepEqual(composition(3, 'closeUp', FRAME), composition(3, 'closeUp', FRAME));
});

test('a portrait frame is also handled', () => {
  const places = composition(2, 'medium', { width: 720, height: 1280 });
  for (const place of places) assert.ok(place.x > 0 && place.x < 720);
});

test('the staging can be described in words', () => {
  assert.ok(/2 characters in a medium shot/.test(describeComposition(2, 'medium')));
});


// --- cast sizes up to six ----------------------------------------------

test('six characters get six separate places', () => {
  const places = composition(6, 'medium', { width: 1280, height: 720 });
  assert.equal(places.length, 6);
});

test('every cast size from one to six is fully placed', () => {
  for (const count of [1, 2, 3, 4, 5, 6]) {
    assert.equal(composition(count, 'medium', { width: 1280, height: 720 }).length, count, String(count));
  }
});

test('six characters stay inside the frame', () => {
  for (const place of composition(6, 'medium', { width: 1280, height: 720 })) {
    assert.ok(place.x > 0 && place.x < 1280, 'x ' + place.x);
    assert.ok(place.scale > 0.2, 'scale ' + place.scale);
  }
});

test('six characters keep their own x position', () => {
  const xs = composition(6, 'medium', { width: 1280, height: 720 }).map((p) => Math.round(p.x));
  assert.equal(new Set(xs).size, 6);
});

test('six characters are evenly spaced, not bunched', () => {
  const xs = composition(6, 'medium', { width: 1280, height: 720 }).map((p) => p.x);
  const gaps = [];
  for (let i = 1; i < xs.length; i++) gaps.push(xs[i] - xs[i - 1]);
  for (const gap of gaps) assert.ok(Math.abs(gap - gaps[0]) < 1.5, gaps.join(','));
});

console.log('\n' + count + ' tests passed');
