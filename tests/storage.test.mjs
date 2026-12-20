// tests/storage.test.mjs - tests for the pure part of js/storage.js.
// Run with: node tests/storage.test.mjs

import assert from 'node:assert/strict';
import {
  serialiseProject,
  deserialiseProject,
  isEmptyProject,
  STORAGE_VERSION,
} from '../js/storage.js';

let count = 0;

function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

function sampleProject() {
  return {
    sources: [
      { id: 'src-1', file: { name: 'a.mp4', size: 1000, type: 'video/mp4' }, duration: 5, width: 1080, height: 1920 },
      { id: 'src-2', file: { name: 'b.mp4', size: 2000, type: 'video/mp4' }, duration: 4, width: 720, height: 1280 },
    ],
    segments: [
      { id: 'seg-1', sourceId: 'src-1', inPoint: 0, outPoint: 5 },
      { id: 'seg-2', sourceId: 'src-2', inPoint: 1, outPoint: 3 },
    ],
    overlays: [{ id: 'txt-1', text: 'hi', start: 0, end: 2, x: 0.5, y: 0.5, size: 72, color: '#ffffff', family: 'sans-serif', bold: false, italic: false, outline: true, box: false }],
    captions: { cues: [{ id: 'cue-1', start: 0, end: 1, text: 'hello' }], style: { size: 90, color: '#ffd60a' }, signature: 'sig' },
    audio: {
      originalVolume: 0.5,
      originalMuted: true,
      music: { id: 'mus-1', name: 'song.mp3', duration: 20, startAt: 1, fromSecond: 2, volume: 0.4, loop: true, fadeOut: 2 },
    },
    storedFiles: ['src-1', 'mus-1'],
    savedAt: 12345,
  };
}

test('a project survives a round trip', () => {
  const data = serialiseProject(sampleProject());
  const back = deserialiseProject(JSON.parse(JSON.stringify(data)));

  assert.equal(back.sources.length, 2);
  assert.equal(back.sources[0].name, 'a.mp4');
  assert.equal(back.sources[0].hasFile, true);
  assert.equal(back.sources[1].hasFile, false); // not in storedFiles
  assert.equal(back.segments.length, 2);
  assert.equal(back.segments[1].inPoint, 1);
  assert.equal(back.overlays[0].text, 'hi');
  assert.equal(back.captions.cues[0].text, 'hello');
  assert.equal(back.captions.style.size, 90);
  assert.equal(back.captions.signature, 'sig');
  assert.equal(back.audio.originalVolume, 0.5);
  assert.equal(back.audio.originalMuted, true);
  assert.equal(back.audio.music.name, 'song.mp3');
  assert.equal(back.audio.music.hasFile, true);
  assert.equal(back.audio.music.fadeOut, 2);
});

test('the version number is written and checked', () => {
  const data = serialiseProject(sampleProject());
  assert.equal(data.version, STORAGE_VERSION);
  assert.equal(deserialiseProject({ ...data, version: 99 }), null);
  assert.equal(deserialiseProject({ ...data, version: undefined }), null);
});

test('an empty project round trips to something empty', () => {
  const data = serialiseProject({});
  const back = deserialiseProject(data);
  assert.equal(back.sources.length, 0);
  assert.equal(back.segments.length, 0);
  assert.equal(back.overlays.length, 0);
  assert.equal(back.captions.cues.length, 0);
  assert.equal(back.audio.music, null);
  assert.equal(back.audio.originalVolume, 1);
  assert.equal(isEmptyProject(back), true);
});

test('isEmptyProject knows when there is work to keep', () => {
  assert.equal(isEmptyProject(null), true);
  assert.equal(isEmptyProject(deserialiseProject(serialiseProject({}))), true);
  assert.equal(isEmptyProject(deserialiseProject(serialiseProject(sampleProject()))), false);
  assert.equal(isEmptyProject({ sources: [], segments: [], overlays: [], captions: { cues: [] }, audio: { music: { id: 'm' } } }), false);
});

test('a missing file is remembered as missing', () => {
  const input = sampleProject();
  input.storedFiles = []; // nothing was saved
  const back = deserialiseProject(serialiseProject(input));
  assert.equal(back.sources[0].hasFile, false);
  assert.equal(back.audio.music.hasFile, false);
});

test('segments with no source or no length are dropped', () => {
  const data = serialiseProject(sampleProject());
  data.segments.push({ id: 'seg-3', sourceId: 'gone', inPoint: 0, outPoint: 2 });
  data.segments.push({ id: 'seg-4', sourceId: 'src-1', inPoint: 3, outPoint: 3 });
  const back = deserialiseProject(data);
  assert.equal(back.segments.length, 2);
});

test('rubbish input is refused instead of crashing', () => {
  assert.equal(deserialiseProject(null), null);
  assert.equal(deserialiseProject('nope'), null);
  assert.equal(deserialiseProject({}), null);
  assert.equal(deserialiseProject({ version: 1 }), null);
  assert.equal(deserialiseProject({ version: 1, sources: [], segments: [] }).segments.length, 0);
});

test('sources and overlays without ids are dropped', () => {
  const data = serialiseProject(sampleProject());
  data.sources.push({ name: 'nameless' });
  data.overlays.push({ text: 'no id' });
  const back = deserialiseProject(data);
  assert.equal(back.sources.length, 2);
  assert.equal(back.overlays.length, 1);
});

console.log('\n' + count + ' tests passed');
