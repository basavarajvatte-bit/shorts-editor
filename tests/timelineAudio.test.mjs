// tests/timelineAudio.test.mjs - tests for js/timelineAudio.js.
// Run with: node tests/timelineAudio.test.mjs

import assert from 'node:assert/strict';
import { buildTimelineSamples, SAMPLE_RATE } from '../js/timelineAudio.js';

let count = 0;

function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// A source of `seconds` length filled with its own marker value.
function source(seconds, marker, rate = 10) {
  const data = new Float32Array(Math.round(seconds * rate));
  data.fill(marker);
  return data;
}

const RATE = 10; // 10 samples per second keeps the numbers easy to read

// Float32Array keeps 32-bit floats, so compare with a small rounding.
function round(n) {
  return Math.round(Number(n) * 1000) / 1000;
}

test('one full clip is copied in order', () => {
  const segments = [{ sourceId: 'a', inPoint: 0, outPoint: 3 }];
  const out = buildTimelineSamples(segments, { a: source(3, 0.5, RATE) }, RATE);
  assert.equal(out.length, 30);
  assert.equal(round(out[0]), 0.5);
  assert.equal(round(out[29]), 0.5);
});

test('clips are laid end to end in timeline order', () => {
  const segments = [
    { sourceId: 'a', inPoint: 0, outPoint: 2 },
    { sourceId: 'b', inPoint: 0, outPoint: 2 },
  ];
  const out = buildTimelineSamples(segments, { a: source(2, 0.1, RATE), b: source(2, 0.9, RATE) }, RATE);
  assert.equal(out.length, 40);
  assert.equal(round(out[0]), 0.1);
  assert.equal(round(out[19]), 0.1);
  assert.equal(round(out[20]), 0.9);
  assert.equal(round(out[39]), 0.9);
});

test('trims are respected', () => {
  // Clip a is trimmed from 1 s to 3 s of a 4 s source.
  const segments = [{ sourceId: 'a', inPoint: 1, outPoint: 3 }];
  const src = new Float32Array(40);
  for (let i = 0; i < 40; i++) src[i] = i / 10; // 0, 0.1, 0.2 ...
  const out = buildTimelineSamples(segments, { a: src }, RATE);
  assert.equal(out.length, 20);
  assert.equal(round(out[0]), 1);      // starts at 1 s of the source
  assert.equal(round(out[19]), 2.9);
});

test('two pieces of one clip after a split keep the order', () => {
  const src = new Float32Array(40);
  for (let i = 0; i < 40; i++) src[i] = i;
  const segments = [
    { sourceId: 'a', inPoint: 0, outPoint: 2 },   // samples 0..19
    { sourceId: 'a', inPoint: 2, outPoint: 4 },   // samples 20..39
  ];
  const out = buildTimelineSamples(segments, { a: src }, RATE);
  assert.equal(out.length, 40);
  assert.equal(round(out[0]), 0);
  assert.equal(round(out[19]), 19);
  assert.equal(round(out[20]), 20);
  assert.equal(round(out[39]), 39);
});

test('a clip with no audio becomes silence of the right length', () => {
  const segments = [
    { sourceId: 'a', inPoint: 0, outPoint: 1 },
    { sourceId: 'b', inPoint: 0, outPoint: 1 },
  ];
  const out = buildTimelineSamples(segments, { a: source(1, 0.7, RATE) }, RATE);
  assert.equal(out.length, 20);
  assert.equal(round(out[0]), 0.7);
  assert.equal(round(out[19]), 0);
});

test('an empty timeline gives an empty array', () => {
  assert.equal(buildTimelineSamples([], {}, RATE).length, 0);
});

test('the real sample rate is used by default', () => {
  const segments = [{ sourceId: 'a', inPoint: 0, outPoint: 0.5 }];
  const out = buildTimelineSamples(segments, { a: new Float32Array(SAMPLE_RATE) });
  assert.equal(out.length, SAMPLE_RATE / 2);
});

test('a source shorter than the segment is padded with silence', () => {
  const segments = [{ sourceId: 'a', inPoint: 0, outPoint: 2 }];
  const out = buildTimelineSamples(segments, { a: source(1, 0.3, RATE) }, RATE);
  assert.equal(out.length, 20);
  assert.equal(round(out[9]), 0.3);
  assert.equal(round(out[15]), 0);
});

console.log('\n' + count + ' tests passed');
