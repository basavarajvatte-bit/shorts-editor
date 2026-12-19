// tests/audioMix.test.mjs - tests for the music helpers in js/audioMix.js.
// Run with: node tests/audioMix.test.mjs

import assert from 'node:assert/strict';
import { musicGainAt, musicPositionAt, originalGain } from '../js/audioMix.js';

let count = 0;

function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}

// --- musicGainAt -------------------------------------------------------

test('musicGainAt is the full volume before the fade', () => {
  assert.equal(musicGainAt(0, 10, 0.6, 2), 0.6);
  assert.equal(musicGainAt(4, 10, 0.6, 2), 0.6);
  assert.equal(musicGainAt(8, 10, 0.6, 2), 0.6); // fade starts exactly here
});

test('musicGainAt falls linearly during the fade', () => {
  assert.equal(round(musicGainAt(9, 10, 1, 2)), 0.5);   // halfway through
  assert.equal(round(musicGainAt(9.5, 10, 1, 2)), 0.25);
  assert.equal(round(musicGainAt(10, 10, 1, 2)), 0);
});

test('musicGainAt is 0 outside the timeline', () => {
  assert.equal(musicGainAt(-1, 10, 1, 1), 0);
  assert.equal(musicGainAt(10.5, 10, 1, 1), 0);
});

test('musicGainAt with fadeOut 0 never fades', () => {
  assert.equal(musicGainAt(0, 10, 0.8, 0), 0.8);
  assert.equal(musicGainAt(9.99, 10, 0.8, 0), 0.8);
});

test('musicGainAt handles a fade longer than the timeline', () => {
  // The whole timeline is inside the fade: it ramps down from the start.
  assert.equal(round(musicGainAt(0, 2, 1, 5)), 0.4);   // 2/5 left
  assert.equal(round(musicGainAt(1, 2, 1, 5)), 0.2);
  assert.equal(round(musicGainAt(2, 2, 1, 5)), 0);
});

test('musicGainAt copes with an empty timeline and bad numbers', () => {
  assert.equal(musicGainAt(0, 0, 1, 1), 0);
  assert.equal(musicGainAt(NaN, 10, 1, 1), 0);
  assert.equal(musicGainAt(5, 10, 5, 1), 1);    // volume clamped
  assert.equal(musicGainAt(5, 10, -2, 1), 0);   // volume clamped
});

// --- musicPositionAt ---------------------------------------------------

test('musicPositionAt is inactive before startAt', () => {
  const before = musicPositionAt(1, 3, 0, 10, true);
  assert.equal(before.active, false);
  assert.equal(before.filePosition, 0);

  const atStart = musicPositionAt(3, 3, 0, 10, true);
  assert.equal(atStart.active, true);
  assert.equal(atStart.filePosition, 0);
});

test('musicPositionAt follows the timeline', () => {
  const pos = musicPositionAt(5, 3, 0, 10, true);
  assert.equal(pos.active, true);
  assert.equal(round(pos.filePosition), 2);

  const withOffset = musicPositionAt(5, 3, 4, 10, true);
  assert.equal(round(withOffset.filePosition), 6); // starts 4 s into the song
});

test('musicPositionAt loops back to fromSecond, not to 0', () => {
  // 3 s in, 2 s from the start of a 10 s song, so the playable part is 8 s.
  const wrap = musicPositionAt(3 + 8.5, 3, 2, 10, true);
  assert.equal(wrap.active, true);
  assert.equal(round(wrap.filePosition), 2.5);

  const wrapTwice = musicPositionAt(3 + 16.5, 3, 2, 10, true);
  assert.equal(round(wrapTwice.filePosition), 2.5);
});

test('musicPositionAt stops after the song without loop', () => {
  const playing = musicPositionAt(3 + 4, 3, 0, 10, false);
  assert.equal(playing.active, true);
  assert.equal(round(playing.filePosition), 4);

  const ended = musicPositionAt(3 + 10, 3, 0, 10, false);
  assert.equal(ended.active, false);
  assert.equal(ended.filePosition, 10);
});

test('musicPositionAt copes with bad input', () => {
  assert.equal(musicPositionAt(5, 0, 0, 0, true).active, false);
  assert.equal(musicPositionAt(NaN, 0, 0, 10, true).active, false);
  // fromSecond beyond the song: nothing left to play
  assert.equal(musicPositionAt(5, 0, 20, 10, true).active, false);
});

// --- originalGain ------------------------------------------------------

test('originalGain follows the volume', () => {
  assert.equal(originalGain(1, false), 1);
  assert.equal(originalGain(0.5, false), 0.5);
  assert.equal(originalGain(0, false), 0);
});

test('originalGain is 0 when muted', () => {
  assert.equal(originalGain(1, true), 0);
  assert.equal(originalGain(0.5, true), 0);
});

test('originalGain clamps silly values', () => {
  assert.equal(originalGain(4, false), 1);
  assert.equal(originalGain(-1, false), 0);
  assert.equal(originalGain(undefined, false), 0);
});

console.log('\n' + count + ' tests passed');
