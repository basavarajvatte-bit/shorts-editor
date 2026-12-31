// production-runner.js - runs a production shot by shot and encodes it with
// WebCodecs into a WebM file (the same container the executor always produced).
//
// Shot by shot means the work can stop and resume: after every finished shot
// the encoded chunks and the checkpoint are saved together, in one IndexedDB
// transaction. On the next run the saved chunks of the finished shots are put
// back into a new muxer and encoding continues from the next shot.
//
// Browser only (uses VideoEncoder, VideoFrame and the canvas). The decisions
// (what is done, what is next) stay in production.js.

import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from '../../vendor/mux/webm-muxer.mjs';
import { markShot, interruptProduction, shotTimes } from './production.js';

export const CODEC = 'vp09.00.10.08';

export function encoderAvailable() {
  return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined' && typeof EncodedVideoChunk !== 'undefined';
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One encoded chunk, as plain data that IndexedDB can store.
function chunkRecord(chunk, meta) {
  const data = new Uint8Array(chunk.byteLength);
  chunk.copyTo(data);
  const record = { type: chunk.type, timestamp: chunk.timestamp, duration: chunk.duration || 0, data };
  if (meta && meta.decoderConfig) {
    const config = { ...meta.decoderConfig };
    if (config.description && config.description.byteLength !== undefined) {
      const view = config.description;
      config.description = new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
    }
    record.decoderConfig = config;
  }
  return record;
}

function addRecord(muxer, record) {
  const data = record.data instanceof Uint8Array ? record.data : new Uint8Array(record.data);
  const chunk = new EncodedVideoChunk({
    type: record.type,
    timestamp: record.timestamp,
    duration: record.duration || undefined,
    data,
  });
  if (record.decoderConfig) muxer.addVideoChunk(chunk, { decoderConfig: record.decoderConfig });
  else muxer.addVideoChunk(chunk, undefined);
}

// Runs the production. Returns { ok, blob, production, error }.
//   options: { canvas, production, drawFrame(time), fps, store, projectId,
//              savedChunks, shouldStop(), onStatus(text), onShotDone(shotId) }
export async function runProduction(options) {
  const {
    canvas, drawFrame, fps = 24, store, projectId, savedChunks = {},
    shouldStop, onStatus, onShotDone, onState,
  } = options;
  let production = options.production;
  const say = (text) => { if (onStatus) onStatus(text); };
  const fpsValue = Number(fps) || 24;

  if (!encoderAvailable()) return { ok: false, blob: null, production, error: 'This browser cannot encode video with WebCodecs.', restored: { shots: [], chunks: 0 } };
  if (!production || !production.execution) return { ok: false, blob: null, production, error: 'There is no production to run.', restored: { shots: [], chunks: 0 } };

  const shots = production.execution.order || [];
  const times = shotTimes(production.manifest);
  const target = new WebmTarget();
  const muxer = new WebmMuxer({
    target,
    video: { codec: 'V_VP9', width: canvas.width, height: canvas.height, frameRate: fpsValue },
  });

  // Put back the chunks of every shot that was already finished.
  const restored = { shots: [], chunks: 0 };
  for (const shotId of shots) {
    const run = production.execution.shots[shotId];
    if (!run || run.status !== 'done') continue;
    const records = savedChunks[shotId] || [];
    for (const record of records) addRecord(muxer, record);
    if (records.length) { restored.shots.push(shotId); restored.chunks += records.length; }
  }

  let shotChunks = [];
  let encoderError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const record = chunkRecord(chunk, meta);
      shotChunks.push(record);
      addRecord(muxer, record);
    },
    error: (error) => { encoderError = error; },
  });
  encoder.configure({ codec: CODEC, width: canvas.width, height: canvas.height, bitrate: 2500000, framerate: fpsValue });

  const frameMicros = 1e6 / fpsValue;

  try {
    for (const shotId of shots) {
      const run = production.execution.shots[shotId];
      if (run && run.status === 'done') continue;
      const range = times[shotId];
      if (!range) throw new Error('Shot ' + shotId + ' is not on the timeline.');
      const firstFrame = Math.round(range.start * fpsValue);
      const count = Math.max(1, Math.round((range.end - range.start) * fpsValue));

      production = markShot(production, shotId, 'running').production;
      if (onState) onState(production);
      if (store && store.available) await store.saveCheckpoint(projectId, production.execution);
      shotChunks = [];
      say('Rendering shot ' + shotId + ' (' + (shots.indexOf(shotId) + 1) + ' of ' + shots.length + ') ...');

      let stopped = false;
      for (let i = 0; i < count; i += 1) {
        if (encoderError) throw encoderError;
        if (shouldStop && shouldStop()) { stopped = true; break; }
        const time = (firstFrame + i) / fpsValue;
        drawFrame(time);
        const frame = new VideoFrame(canvas, { timestamp: Math.round((firstFrame + i) * frameMicros) });
        encoder.encode(frame, { keyFrame: i === 0 });
        frame.close();
        if (encoder.encodeQueueSize > 4) await sleep(4);
      }
      await encoder.flush();
      if (encoderError) throw encoderError;

      if (stopped) {
        // The shot is not finished: its chunks are thrown away and it stays
        // not-done, so the next run renders it again from its first frame.
        production = markShot(production, shotId, 'failed', { error: 'Stopped before this shot finished.' }).production;
        production = interruptProduction(production, 'stopped by the user');
        if (store && store.available) await store.saveCheckpoint(projectId, production.execution);
        encoder.close();
        return { ok: false, blob: null, production, error: 'Stopped at shot ' + shotId + '. Tap RUN to resume.', restored };
      }

      production = markShot(production, shotId, 'done').production;
      // Chunks + checkpoint together, or neither.
      if (store && store.available) {
        const saved = await store.saveShotChunks(projectId, shotId, shotChunks, production.execution);
        if (!saved.ok) throw new Error(saved.errors[0]);
      }
      if (onState) onState(production);
      if (onShotDone) onShotDone(shotId);
    }

    muxer.finalize();
    encoder.close();
    const blob = new Blob([target.buffer], { type: 'video/webm' });
    if (store && store.available) {
      await store.saveCheckpoint(projectId, production.execution);
      await store.clearShotChunks(projectId);
    }
    if (onState) onState(production);
    return { ok: true, blob, production, error: '', restored };
  } catch (error) {
    try { encoder.close(); } catch (err) { /* already closed */ }
    const message = (error && error.message) ? error.message : String(error);
    // The shot that failed is marked failed; nothing else is marked done.
    const failedShot = shots.find((id) => production.execution.shots[id] && production.execution.shots[id].status === 'running');
    if (failedShot) production = markShot(production, failedShot, 'failed', { error: message }).production;
    if (store && store.available) await store.saveCheckpoint(projectId, production.execution);
    return { ok: false, blob: null, production, error: 'The render stopped: ' + message, restored };
  }
}
