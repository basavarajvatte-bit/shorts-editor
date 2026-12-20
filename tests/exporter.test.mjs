// tests/exporter.test.mjs - tests for the pure helpers in js/exporter.js.
// Run with: node tests/exporter.test.mjs

import assert from 'node:assert/strict';
import {
  pickMimeType,
  extensionFor,
  makeFileName,
  progressPercent,
  formatBytes,
  formatDurationText,
  formatLabel,
  estimateBytes,
  secondsLeft,
  exportProgressText,
} from '../js/exporter.js';

let count = 0;

function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// A fake MediaRecorder.isTypeSupported that only likes the listed types.
function supporter(list) {
  return (type) => list.indexOf(type) !== -1;
}

// --- pickMimeType ------------------------------------------------------

test('pickMimeType prefers MP4 with AAC audio', () => {
  const all = supporter([
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ]);
  assert.equal(pickMimeType(all), 'video/mp4;codecs=avc1.42E01E,mp4a.40.2');
});

test('pickMimeType falls back to plain MP4', () => {
  const onlyPlainMp4 = supporter(['video/mp4']);
  assert.equal(pickMimeType(onlyPlainMp4), 'video/mp4');
});

test('pickMimeType falls back to WebM when MP4 is missing', () => {
  const noMp4 = supporter(['video/webm;codecs=vp8,opus', 'video/webm']);
  assert.equal(pickMimeType(noMp4), 'video/webm;codecs=vp8,opus');
});

test('pickMimeType returns null when nothing is supported', () => {
  assert.equal(pickMimeType(() => false), null);
});

test('pickMimeType survives a throwing isTypeSupported', () => {
  const throws = (type) => {
    if (type.indexOf('mp4') !== -1) throw new Error('nope');
    return type === 'video/webm';
  };
  assert.equal(pickMimeType(throws), 'video/webm');
});

test('pickMimeType tolerates a missing argument', () => {
  assert.equal(pickMimeType(undefined), null);
});

// --- file names and extensions -----------------------------------------

test('extensionFor follows the type', () => {
  assert.equal(extensionFor('video/mp4;codecs=avc1'), 'mp4');
  assert.equal(extensionFor('video/mp4'), 'mp4');
  assert.equal(extensionFor('video/webm;codecs=vp9,opus'), 'webm');
  assert.equal(extensionFor(null), 'webm');
});

test('formatLabel says MP4 or WebM in simple words', () => {
  assert.equal(formatLabel('video/mp4;codecs=avc1'), 'MP4');
  assert.equal(formatLabel('video/webm;codecs=vp8,opus'), 'WebM');
});

test('makeFileName builds shorts-YYYYMMDD-HHMMSS.ext', () => {
  const date = new Date(2026, 11, 19, 9, 5, 7); // 19 Dec 2026, 09:05:07 local
  assert.equal(makeFileName(date, 'mp4'), 'shorts-20261219-090507.mp4');
  assert.equal(makeFileName(date, 'webm'), 'shorts-20261219-090507.webm');
});

test('makeFileName pads single digits', () => {
  const date = new Date(2027, 0, 2, 3, 4, 5);
  assert.equal(makeFileName(date, 'mp4'), 'shorts-20270102-030405.mp4');
});

// --- progress ----------------------------------------------------------

test('progressPercent maps time to 0..100', () => {
  assert.equal(progressPercent(0, 10), 0);
  assert.equal(progressPercent(5, 10), 50);
  assert.equal(progressPercent(10, 10), 100);
});

test('progressPercent clamps outside the range', () => {
  assert.equal(progressPercent(-3, 10), 0);
  assert.equal(progressPercent(30, 10), 100);
});

test('progressPercent handles a zero or broken total', () => {
  assert.equal(progressPercent(5, 0), 0);
  assert.equal(progressPercent(5, -1), 0);
  assert.equal(progressPercent(NaN, 10), 0);
  assert.equal(progressPercent(5, NaN), 0);
});

// --- display helpers ---------------------------------------------------

test('formatBytes reads well', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(12.4 * 1024 * 1024), '12.4 MB');
});

test('formatDurationText is m:ss', () => {
  assert.equal(formatDurationText(0), '0:00');
  assert.equal(formatDurationText(5.4), '0:05');
  assert.equal(formatDurationText(65), '1:05');
  assert.equal(formatDurationText(600), '10:00');
});

// --- size estimate and time left ---------------------------------------

test('estimateBytes adds video and sound', () => {
  // 10 Mbit/s video + 128 kbit/s sound for 30 s
  const bytes = estimateBytes(10000000, 30);
  assert.equal(bytes, Math.round(((10000000 + 128000) * 30) / 8));
  // about 38 MB, as the setup line says
  assert.ok(Math.abs(bytes / (1024 * 1024) - 36.2) < 1, bytes / (1024 * 1024));
});

test('estimateBytes doubles when the bitrate doubles', () => {
  const high = estimateBytes(10000000, 20);
  const light = estimateBytes(5000000, 20);
  assert.ok(high > light);
  assert.ok(Math.abs(high / light - 1.96) < 0.05, high / light);
});

test('estimateBytes copes with silly input', () => {
  assert.equal(estimateBytes(0, 0), 0);
  assert.equal(estimateBytes(-5, 10), estimateBytes(0, 10));
  assert.equal(estimateBytes(NaN, 10), estimateBytes(0, 10));
  assert.equal(estimateBytes(1000000, -3), 0);
});

test('secondsLeft counts down and never goes negative', () => {
  assert.equal(secondsLeft(0, 30), 30);
  assert.equal(secondsLeft(12, 30), 18);
  assert.equal(secondsLeft(29.5, 30), 1);
  assert.equal(secondsLeft(30, 30), 0);
  assert.equal(secondsLeft(40, 30), 0);
});

test('exportProgressText reads like the brief', () => {
  assert.equal(exportProgressText(12, 30), 'Exporting 12 s of 30 s, about 18 s left');
  assert.equal(exportProgressText(0, 30), 'Exporting 0 s of 30 s, about 30 s left');
  assert.equal(exportProgressText(30, 30), 'Exporting 30 s of 30 s, finishing up');
  assert.equal(exportProgressText(11.7, 30), 'Exporting 11 s of 30 s, about 19 s left');
});

console.log('\n' + count + ' tests passed');
