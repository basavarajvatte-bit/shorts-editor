// Tests for the audio-copy path: the packet readers and the container sniffer.
// These use the real fixture files in tests/fixtures (ffmpeg-made, 1 second).
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
globalThis.MP4Box = require('../vendor/mux/mp4box.all.min.js');

const { demuxOpusFromWebm } = await import('../js/anime/webm-opus.js');
const { demuxAac, sniffContainer } = await import('../js/anime/audio-copy.js');

const OPUS_MD5 = 'c63b7d63fea4d74372f7a3101b881e1a';
const AAC_MD5 = '5eab0414021b317dc2fde86b0e39fcb1';

const readFixture = (name) => new Uint8Array(fs.readFileSync(path.join(here, 'fixtures', name)));
const md5 = (parts) => {
  const hash = crypto.createHash('md5');
  for (const part of parts) hash.update(part);
  return hash.digest('hex');
};

test('Opus: the packets come out of the WebM unchanged', () => {
  const result = demuxOpusFromWebm(readFixture('opus-1s.webm'));
  assert.equal(result.sampleRate, 48000);
  assert.equal(result.channels, 1);
  assert.equal(result.packets.length, 51);
  assert.equal(md5(result.packets.map((packet) => packet.data)), OPUS_MD5);
});

test('Opus: the OpusHead codec private is kept', () => {
  const result = demuxOpusFromWebm(readFixture('opus-1s.webm'));
  assert.ok(result.codecPrivate && result.codecPrivate.length > 0);
  assert.equal(new TextDecoder().decode(result.codecPrivate.slice(0, 8)), 'OpusHead');
});

test('Opus: packet timestamps start at zero and only go forward', () => {
  const result = demuxOpusFromWebm(readFixture('opus-1s.webm'));
  assert.equal(result.packets[0].timestampMs, 0);
  for (let i = 1; i < result.packets.length; i += 1) {
    assert.ok(result.packets[i].timestampMs >= result.packets[i - 1].timestampMs, 'timestamp went backwards at ' + i);
  }
  assert.ok(result.packets[result.packets.length - 1].timestampMs < 1100);
});

test('AAC: the samples come out of the MP4 unchanged', async () => {
  const bytes = readFixture('aac-1s.mp4');
  const result = await demuxAac(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.equal(result.track.audio.sample_rate, 44100);
  assert.equal(result.track.audio.channel_count, 1);
  assert.equal(result.samples.length, 45);
  assert.equal(md5(result.samples.map((sample) => new Uint8Array(sample.data))), AAC_MD5);
});

test('AAC: sample timestamps start at zero and have a time scale', async () => {
  const bytes = readFixture('aac-1s.mp4');
  const result = await demuxAac(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.equal(result.samples[0].cts, 0);
  assert.equal(result.samples[0].timescale, 44100);
  assert.ok(result.samples.every((sample) => sample.duration > 0));
});

test('the container sniffer knows MP4 and WebM', async () => {
  const asFile = (bytes) => ({ slice: () => ({ arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }) });
  assert.equal(await sniffContainer(asFile(readFixture('aac-1s.mp4'))), 'mp4');
  assert.equal(await sniffContainer(asFile(readFixture('opus-1s.webm'))), 'webm');
  const other = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(await sniffContainer(asFile(other)), '');
});

test('a WebM file is not read as an MP4 with AAC', async () => {
  const bytes = readFixture('opus-1s.webm');
  await assert.rejects(
    demuxAac(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
    /MP4|AAC/,
  );
});
