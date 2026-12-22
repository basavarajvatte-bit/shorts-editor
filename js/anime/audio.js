// audio.js - loading, decoding and recording sound. Browser only.
// The maths (envelope, mouth) lives in lipsync.js and is already tested.

import { envelopeFromChannels, mouthAt } from './lipsync.js';

const FPS = 30;

export function createAudio() {
  let context = null;
  let buffer = null;
  let envelope = null;
  let source = null;
  let name = '';
  let samples = null;       // a small mono copy, for the waveform
  let recorder = null;
  let chunks = [];
  let stream = null;

  function ctx() {
    if (!context) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      context = new Ctor();
    }
    return context;
  }

  // How far behind the clock the sound actually comes out.
  function latency() {
    if (!context) return 0;
    const value = Number(context.outputLatency);
    if (Number.isFinite(value) && value > 0) return value;
    const base = Number(context.baseLatency);
    return Number.isFinite(base) && base > 0 ? base : 0;
  }

  function audioTime() {
    return context ? context.currentTime : 0;
  }

  // The waveform strip: 120 columns of peak values, 0..1.
  function waveform(columns = 120) {
    if (!samples || !samples.length) return [];
    const size = Math.max(1, Math.floor(samples.length / columns));
    const out = [];
    for (let column = 0; column < columns; column++) {
      let peak = 0;
      const from = column * size;
      for (let index = from; index < from + size && index < samples.length; index++) {
        const value = Math.abs(samples[index]);
        if (value > peak) peak = value;
      }
      out.push(Math.min(1, peak * 2.2));
    }
    return out;
  }

  async function decode(arrayBuffer) {
    const decoded = await ctx().decodeAudioData(arrayBuffer);
    buffer = decoded;

    const channels = [];
    for (let index = 0; index < decoded.numberOfChannels; index++) channels.push(decoded.getChannelData(index));
    envelope = envelopeFromChannels(channels, decoded.sampleRate, FPS);

    // A small mono copy for the strip, never the whole file.
    samples = channels[0].slice(0, Math.min(channels[0].length, decoded.sampleRate * 30));

    return { duration: decoded.duration, frames: envelope.length };
  }

  // A file from the phone.
  async function loadFile(file) {
    if (!file) throw new Error('No file was chosen.');
    const arrayBuffer = await file.arrayBuffer();
    const info = await decode(arrayBuffer);
    name = file.name || 'sound';
    return { ...info, name };
  }

  // The microphone.
  async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('This browser cannot use the microphone.');
    }
    if (!window.isSecureContext) {
      throw new Error('The microphone only works on a secure (https) page.');
    }
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    chunks = [];
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => {
      try {
        return window.MediaRecorder && MediaRecorder.isTypeSupported(type);
      } catch (err) {
        return false;
      }
    }) || '';
    recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size) chunks.push(event.data);
    };
    recorder.start();
  }

  function stopRecording() {
    return new Promise((resolve, reject) => {
      if (!recorder || recorder.state === 'inactive') {
        reject(new Error('There was no recording to stop.'));
        return;
      }
      recorder.onstop = async () => {
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          releaseStream();
          const arrayBuffer = await blob.arrayBuffer();
          const info = await decode(arrayBuffer);
          name = 'your voice';
          resolve({ ...info, name, blob });
        } catch (err) {
          reject(new Error('The recording could not be read.'));
        }
      };
      recorder.stop();
    });
  }

  function cancelRecording() {
    try {
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null;
        recorder.stop();
      }
    } catch (err) {
      // nothing to clean up
    }
    releaseStream();
    chunks = [];
    recorder = null;
  }

  function releaseStream() {
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
  }

  // Playback. A buffer source can only start once, so a new one each time.
  function play(position, onEnded) {
    stopSource();
    if (!buffer) return false;
    const node = ctx().createBufferSource();
    node.buffer = buffer;
    node.connect(ctx().destination);
    node.onended = () => {
      if (onEnded) onEnded();
    };
    node.start(0, Math.max(0, Math.min(buffer.duration - 0.01, position)));
    source = node;
    if (context.state === 'suspended') context.resume();
    return true;
  }

  function stopSource() {
    if (!source) return;
    try {
      source.onended = null;
      source.stop();
    } catch (err) {
      // it had already finished
    }
    source = null;
  }

  function pause() {
    stopSource();
  }

  function mouthAtTime(t) {
    return mouthAt(envelope, t, FPS);
  }

  function info() {
    return {
      loaded: !!buffer,
      name,
      duration: buffer ? buffer.duration : 0,
      frames: envelope ? envelope.length : 0,
    };
  }

  return {
    loadFile,
    startRecording,
    stopRecording,
    cancelRecording,
    play,
    pause,
    stopSource,
    audioTime,
    latency,
    mouthAtTime,
    waveform,
    info,
    // For the tests and the status line.
    envelope: () => envelope,
    bufferForExport: () => buffer,
    hasAudio: () => !!buffer,
  };
}
