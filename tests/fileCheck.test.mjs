// tests/fileCheck.test.mjs - tests for the import checks in js/fileCheck.js.
// Run with: node tests/fileCheck.test.mjs

import assert from 'node:assert/strict';
import {
  checkClipFile,
  checkMusicFile,
  formatLimit,
  openFailureMessage,
  MAX_CLIP_BYTES,
} from '../js/fileCheck.js';

let count = 0;

function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

function file(name, type, size = 1000) {
  return { name, type, size };
}

test('a normal video is accepted', () => {
  assert.equal(checkClipFile(file('holiday.mp4', 'video/mp4', 5e6)), null);
  assert.equal(checkClipFile(file('clip.webm', 'video/webm')), null);
  assert.equal(checkClipFile(file('phone.MOV', 'video/quicktime')), null);
});

test('a text file renamed to .mp4 is refused', () => {
  const message = checkClipFile(file('notes.mp4', 'text/plain'));
  assert.equal(message, 'That is not a video file. Choose a video from your phone.');
});

test('a file with no type but a video ending is accepted', () => {
  assert.equal(checkClipFile(file('holiday.mp4', '')), null);
  assert.equal(checkClipFile(file('holiday.MOV', '')), null);
});

test('a file with no type and no video ending is refused', () => {
  const message = checkClipFile(file('notes.txt', ''));
  assert.equal(message, 'That is not a video file. Choose a video from your phone.');
});

test('an audio file chosen as a clip is refused', () => {
  const message = checkClipFile(file('song.mp3', 'audio/mpeg'));
  assert.equal(message, 'That is not a video file. Choose a video from your phone.');
});

test('a file over the limit is refused and says the limit', () => {
  const message = checkClipFile(file('huge.mp4', 'video/mp4', MAX_CLIP_BYTES + 1));
  assert.equal(message, 'This video is too big for this phone. The limit is 1 GB.');
});

test('a file exactly at the limit is allowed', () => {
  assert.equal(checkClipFile(file('big.mp4', 'video/mp4', MAX_CLIP_BYTES)), null);
});

test('a custom limit is used in the message', () => {
  const message = checkClipFile(file('big.mp4', 'video/mp4', 400 * 1024 * 1024), 300 * 1024 * 1024);
  assert.equal(message, 'This video is too big for this phone. The limit is 300 MB.');
});

test('no file at all is refused politely', () => {
  assert.equal(checkClipFile(null), 'No video was chosen.');
  assert.equal(checkMusicFile(undefined), 'No song was chosen.');
});

test('music checks mirror the video checks', () => {
  assert.equal(checkMusicFile(file('song.mp3', 'audio/mpeg')), null);
  assert.equal(checkMusicFile(file('song.wav', '')), null);
  assert.equal(checkMusicFile(file('clip.mp4', 'video/mp4')), 'That is not a music file. Choose a song from your phone.');
  assert.equal(checkMusicFile(file('thing.txt', '')), 'That is not a music file. Choose a song from your phone.');
});

test('a very big song is refused', () => {
  const message = checkMusicFile(file('song.wav', 'audio/wav', MAX_CLIP_BYTES + 5));
  assert.equal(message, 'This song is too big for this phone. The limit is 1 GB.');
});

test('formatLimit reads well', () => {
  assert.equal(formatLimit(1024 * 1024 * 1024), '1 GB');
  assert.equal(formatLimit(1.5 * 1024 * 1024 * 1024), '1.5 GB');
  assert.equal(formatLimit(300 * 1024 * 1024), '300 MB');
  assert.equal(formatLimit(0), '0 MB');
});

test('the failure messages avoid technical words', () => {
  const video = openFailureMessage('video');
  const music = openFailureMessage('music');
  assert.ok(/could not be opened/.test(video));
  assert.ok(/MP4/.test(video));
  assert.ok(/could not be opened/.test(music));
  assert.ok(/MP3/.test(music));
  for (const text of [video, music]) {
    assert.ok(!/codec|mime|h\.264 error|null/i.test(text.replace('H.264', '')), text);
  }
});

console.log('\n' + count + ' tests passed');
