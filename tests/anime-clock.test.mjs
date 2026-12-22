// tests/anime-clock.test.mjs - the audio clock, driven by a fake audio clock.
// Run with: node tests/anime-clock.test.mjs

import assert from 'node:assert/strict';
import { createClock, MODES } from '../js/anime/clock.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// A fake audio clock we can move by hand.
function fakeAudio(start = 0) {
  const state = { time: start };
  const read = () => state.time;
  read.advance = (seconds) => { state.time += seconds; };
  read.now = () => state.time;
  read.set = (value) => { state.time = value; };
  return read;
}

test('with no audio it starts idle and still', () => {
  const clock = createClock({ loop: 12 });
  assert.equal(clock.mode, MODES.IDLE);
  assert.equal(clock.playing, false);
  assert.equal(clock.now(), 0);
});

test('with no audio, play runs on the frame clock', () => {
  const clock = createClock({ loop: 12 });
  clock.play();
  assert.equal(clock.mode, MODES.SILENT);
  // The frame clock moves by the real gap, up to a quarter second per frame.
  clock.tick(100);
  assert.equal(Math.round(clock.now() * 100) / 100, 0.1);
  clock.tick(200);
  assert.equal(Math.round(clock.now() * 100) / 100, 0.3);
});

test('the silent loop wraps around', () => {
  const clock = createClock({ loop: 0.5 });
  clock.play();
  clock.tick(250);
  clock.tick(250);
  clock.tick(250);
  assert.ok(clock.now() < 0.5, String(clock.now()));
});

test('a huge gap does not jump more than a quarter second', () => {
  const clock = createClock({ loop: 12 });
  clock.play();
  clock.tick(60000);
  assert.ok(clock.now() <= 0.25, String(clock.now()));
});

test('with audio loaded it uses the audio clock', () => {
  const audio = fakeAudio(100);
  const clock = createClock({ getAudioTime: audio });
  clock.setAudio({ duration: 6 });
  clock.play();
  assert.equal(clock.mode, MODES.AUDIO);

  audio.advance(1.5);
  assert.equal(Math.round(clock.now() * 100) / 100, 1.5);
  audio.advance(0.5);
  assert.equal(Math.round(clock.now() * 100) / 100, 2);
});

test('the time is read, never added up, so it cannot drift', () => {
  const audio = fakeAudio(0);
  const clock = createClock({ getAudioTime: audio });
  clock.setAudio({ duration: 60 });
  clock.play();

  // A thousand reads with a little jitter in the frame times.
  for (let step = 0; step < 1000; step++) {
    audio.advance(0.016 + (step % 3) * 0.001);
    clock.tick(16);
  }
  const expected = audio.now();
  assert.ok(Math.abs(clock.now() - expected) < 1e-9, clock.now() + ' vs ' + expected);
});

test('pause holds the time and resume carries on from it', () => {
  const audio = fakeAudio(10);
  const clock = createClock({ getAudioTime: audio });
  clock.setAudio({ duration: 6 });
  clock.play();
  audio.advance(2);
  clock.tick(16);

  const paused = clock.pause();
  assert.equal(Math.round(paused * 100) / 100, 2);
  assert.equal(clock.playing, false);

  // The audio clock keeps running while we are paused; that must not matter.
  audio.advance(5);
  assert.equal(Math.round(clock.now() * 100) / 100, 2);

  clock.play();
  audio.advance(1);
  assert.equal(Math.round(clock.now() * 100) / 100, 3);
});

test('stop goes back to the beginning', () => {
  const audio = fakeAudio(0);
  const clock = createClock({ getAudioTime: audio });
  clock.setAudio({ duration: 6 });
  clock.play();
  audio.advance(3);
  clock.tick(16);
  clock.stop();
  assert.equal(clock.now(), 0);
  assert.equal(clock.playing, false);
  assert.equal(clock.mode, MODES.IDLE);
});

test('seeking while playing keeps sound and picture together', () => {
  const audio = fakeAudio(50);
  const clock = createClock({ getAudioTime: audio });
  clock.setAudio({ duration: 6 });
  clock.play();
  audio.advance(1);
  clock.seek(4);
  assert.equal(Math.round(clock.now() * 100) / 100, 4);
  audio.advance(1);
  assert.equal(Math.round(clock.now() * 100) / 100, 5);
});

test('seeking is clamped to the sound', () => {
  const audio = fakeAudio(0);
  const clock = createClock({ getAudioTime: audio });
  clock.setAudio({ duration: 6 });
  assert.equal(clock.seek(99), 6);
  assert.equal(clock.seek(-5), 0);
});

test('the end stops playback and fires once', () => {
  const audio = fakeAudio(0);
  let ended = 0;
  const clock = createClock({ getAudioTime: audio, onEnded: () => { ended++; } });
  clock.setAudio({ duration: 2 });
  clock.play();
  audio.advance(2.5);
  clock.tick(16);
  assert.equal(ended, 1);
  assert.equal(clock.playing, false);
  assert.equal(clock.position, 2);

  // Ticking again must not fire it a second time.
  audio.advance(1);
  clock.tick(16);
  assert.equal(ended, 1);
});

test('playing again after the end starts from the beginning', () => {
  const audio = fakeAudio(0);
  const clock = createClock({ getAudioTime: audio });
  clock.setAudio({ duration: 2 });
  clock.play();
  audio.advance(3);
  clock.tick(16);
  assert.equal(clock.position, 2);
  clock.seek(0);
  clock.play();
  audio.advance(0.5);
  assert.equal(Math.round(clock.now() * 100) / 100, 0.5);
});

test('latency is taken off so the mouth matches the sound', () => {
  const audio = fakeAudio(0);
  const clock = createClock({ getAudioTime: audio, latency: 0.12 });
  clock.setAudio({ duration: 6 });
  clock.play();
  audio.advance(1);
  assert.equal(Math.round(clock.now() * 100) / 100, 0.88);
});

test('the time never goes below zero', () => {
  const audio = fakeAudio(0);
  const clock = createClock({ getAudioTime: audio, latency: 0.5 });
  clock.setAudio({ duration: 6 });
  clock.play();
  assert.equal(clock.now(), 0);
});

test('progress is a fraction of the sound', () => {
  const audio = fakeAudio(0);
  const clock = createClock({ getAudioTime: audio });
  clock.setAudio({ duration: 4 });
  clock.play();
  audio.advance(1);
  assert.equal(Math.round(clock.progress() * 100) / 100, 0.25);
});

test('clearing the audio falls back to silent animation', () => {
  const audio = fakeAudio(0);
  const clock = createClock({ getAudioTime: audio });
  clock.setAudio({ duration: 4 });
  clock.play();
  clock.clearAudio();
  assert.equal(clock.mode, MODES.IDLE);
  assert.equal(clock.playing, false);
  clock.play();
  assert.equal(clock.mode, MODES.SILENT);
});

test('a broken audio clock does not crash it', () => {
  const clock = createClock({ getAudioTime: () => NaN });
  clock.setAudio({ duration: 4 });
  clock.play();
  clock.tick(16);
  assert.ok(Number.isFinite(clock.now()));
});

test('zero length audio is treated as no audio', () => {
  const audio = fakeAudio(0);
  const clock = createClock({ getAudioTime: audio });
  clock.setAudio({ duration: 0 });
  clock.play();
  assert.equal(clock.mode, MODES.SILENT);
});

test('pausing when already paused does nothing', () => {
  const clock = createClock({ loop: 5 });
  clock.play();
  clock.tick(250);
  clock.tick(250);
  clock.tick(250);
  clock.tick(250);
  clock.pause();
  const first = clock.pause();
  assert.equal(Math.round(first * 100) / 100, 1);
});

console.log('\n' + count + ' tests passed');
