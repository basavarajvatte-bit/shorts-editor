// audio-copy.js - put the source video's own AAC audio into the new MP4.
// The audio packets are copied as they are: nothing is decoded, re-encoded,
// filtered or resampled. Video is encoded fresh with WebCodecs (VP9).

import { Muxer, ArrayBufferTarget } from '../../vendor/mux/mp4-muxer.mjs';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from '../../vendor/mux/webm-muxer.mjs';
import { demuxOpusFromWebm } from './webm-opus.js';

// Reads the AAC samples out of an MP4 file with mp4box.js (loaded as a script).
export function demuxAac(arrayBuffer) {
  const MP4Box = globalThis.MP4Box;
  if (!MP4Box) return Promise.reject(new Error('The MP4 reader is not loaded.'));
  return new Promise((resolve, reject) => {
    const file = MP4Box.createFile();
    let track = null;
    const samples = [];
    let done = false;
    // A file that is not MP4 never calls onReady or onError, so give up and let
    // the caller fall back instead of hanging on "Reading the original audio".
    const timer = setTimeout(() => {
      if (!done) { done = true; reject(new Error('This file is not an MP4 with AAC audio.')); }
    }, 4000);
    file.onError = (error) => { if (!done) { done = true; clearTimeout(timer); reject(new Error('This file could not be read as MP4: ' + error)); } };
    file.onReady = (info) => {
      track = info.tracks.find((t) => t.type === 'audio' && String(t.codec).startsWith('mp4a'));
      if (!track) { done = true; clearTimeout(timer); reject(new Error('This video has no AAC audio track to copy.')); return; }
      file.setExtractionOptions(track.id, null, { nbSamples: 4000 });
      file.start();
    };
    file.onSamples = (id, user, list) => {
      for (const sample of list) {
        samples.push({ data: sample.data, cts: sample.cts, duration: sample.duration, timescale: sample.timescale });
      }
      if (track && samples.length >= track.nb_samples && !done) {
        done = true;
        clearTimeout(timer);
        file.stop();
        resolve({ track, samples });
      }
    };
    try {
      arrayBuffer.fileStart = 0;
      file.appendBuffer(arrayBuffer);
      file.flush();
    } catch (error) {
      if (!done) { done = true; reject(error); }
    }
  });
}

// True when this browser can do the whole copied-audio path.
export async function canCopyAudio() {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return false;
  if (!globalThis.MP4Box) return false;
  try {
    const support = await VideoEncoder.isConfigSupported({ codec: 'vp09.00.10.08', width: 720, height: 1280, bitrate: 2000000 });
    return !!support.supported;
  } catch (error) {
    return false;
  }
}

// Encodes the filtered canvas as VP9 and muxes it with the copied AAC packets.
export async function muxWithCopiedAudio({ audio, canvas, drawFrame, duration, fps, onProgress }) {
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'vp9', width: canvas.width, height: canvas.height },
    audio: { codec: 'aac', numberOfChannels: audio.track.audio.channel_count, sampleRate: audio.track.audio.sample_rate },
    fastStart: 'in-memory',
  });

  // 1. The original audio packets, untouched.
  for (const sample of audio.samples) {
    const micros = (value) => Math.round((value / sample.timescale) * 1e6);
    muxer.addAudioChunkRaw(new Uint8Array(sample.data), 'key', micros(sample.cts), micros(sample.duration));
  }

  // 2. Fresh VP9 video from the filtered frames.
  let encoderError = null;
  const frameMicros = Math.round(1e6 / fps);
  const encoder = new VideoEncoder({
    // The encoder leaves duration empty, so it is filled in here.
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      muxer.addVideoChunk(new EncodedVideoChunk({
        type: chunk.type,
        timestamp: chunk.timestamp,
        duration: chunk.duration || frameMicros,
        data,
      }), meta);
    },
    error: (error) => { encoderError = error; },
  });
  encoder.configure({ codec: 'vp09.00.10.08', width: canvas.width, height: canvas.height, bitrate: 2500000, framerate: fps });

  const step = 1000 / fps;
  const total = Math.max(1, Math.round(duration * fps));
  for (let index = 0; index < total; index += 1) {
    if (encoderError) throw encoderError;
    drawFrame(index / fps);
    const frame = new VideoFrame(canvas, { timestamp: Math.round((index / fps) * 1e6) });
    encoder.encode(frame, { keyFrame: index % Math.round(fps) === 0 });
    frame.close();
    if (onProgress) onProgress(index / total);
    // Let the encoder catch up so memory stays bounded.
    if (encoder.encodeQueueSize > 4) await new Promise((resolve) => setTimeout(resolve, step));
    else await new Promise((resolve) => setTimeout(resolve, 0));
  }
  await encoder.flush();
  encoder.close();
  if (encoderError) throw encoderError;
  muxer.finalize();
  return new Blob([target.buffer], { type: 'video/mp4' });
}


// Which container is this file: 'mp4', 'webm' or '' (unknown).
export async function sniffContainer(file) {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const hex = Array.from(head.slice(0, 4)).map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hex === '1a45dfa3') return 'webm';
  if (String.fromCharCode(...head.slice(4, 8)) === 'ftyp') return 'mp4';
  return '';
}

// WebM input with Opus: copy the Opus packets into a new WebM next to fresh VP9.
export async function muxWebmWithCopiedOpus({ opus, canvas, duration, fps, drawFrame, onProgress }) {
  const target = new WebmTarget();
  const muxer = new WebmMuxer({
    target,
    video: { codec: 'V_VP9', width: canvas.width, height: canvas.height, frameRate: fps },
    audio: { codec: 'A_OPUS', numberOfChannels: opus.channels, sampleRate: opus.sampleRate, bitDepth: 16, codecPrivate: opus.codecPrivate || undefined },
  });

  for (const packet of opus.packets) {
    muxer.addAudioChunkRaw(packet.data, 'key', Math.round(packet.timestampMs * 1000));
  }

  const frameMicros = Math.round(1e6 / fps);
  let encoderError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      muxer.addVideoChunk(new EncodedVideoChunk({
        type: chunk.type, timestamp: chunk.timestamp, duration: chunk.duration || frameMicros, data,
      }), meta);
    },
    error: (error) => { encoderError = error; },
  });
  encoder.configure({ codec: 'vp09.00.10.08', width: canvas.width, height: canvas.height, bitrate: 2500000, framerate: fps });

  const total = Math.max(1, Math.round(duration * fps));
  for (let index = 0; index < total; index += 1) {
    if (encoderError) throw encoderError;
    await drawFrame(index / fps);
    const frame = new VideoFrame(canvas, { timestamp: Math.round((index / fps) * 1e6) });
    encoder.encode(frame, { keyFrame: index % Math.round(fps) === 0 });
    frame.close();
    if (onProgress) onProgress((index + 1) / total);
    if (encoder.encodeQueueSize > 4) await new Promise((resolve) => setTimeout(resolve, 1000 / fps));
    else await new Promise((resolve) => setTimeout(resolve, 0));
  }
  await encoder.flush();
  encoder.close();
  if (encoderError) throw encoderError;
  muxer.finalize();
  return new Blob([target.buffer], { type: 'video/webm' });
}
