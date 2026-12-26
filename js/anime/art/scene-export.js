// scene-export.js - renders a full cinematic frame (environment + characters +
// transition) and exports it to a real MP4 (VP9 in MP4, WebCodecs + mp4-muxer).
import { Muxer, ArrayBufferTarget } from '../../../vendor/mux/mp4-muxer.mjs';
import { drawEnvironment } from './environment.js';
import { drawTransitionScene } from './transitions.js';
import { drawRigCharacter } from './rig-draw.js';
import { CAST } from './character-store.js';

// One cinematic frame at `time`.
export function drawCinematicFrame(ctx, options = {}) {
  const W = Number(options.width) || ctx.canvas.width;
  const H = Number(options.height) || ctx.canvas.height;
  const time = Number(options.time) || 0;
  const duration = Number(options.duration) || 6;
  const camX = (Number(options.camSpeed) || 120) * time;
  const chars = Array.isArray(options.characters) ? options.characters : [];
  const height = H * 0.42;

  const paint = (envId, lighting, weather, localTime) => {
    drawEnvironment(ctx, {
      width: W, height: H, environment: envId, lighting, weather,
      intensity: 0.6, time: localTime, cameraX: camX, zoom: 1,
      protect: chars.map((c) => ({ x: c.x - height * 0.16, y: H * 0.86 - height * 0.92, w: height * 0.32, h: height * 0.36 })),
    });
    for (const c of chars) {
      drawRigCharacter(ctx, c.profile, {
        x: c.x, y: H * 0.86, height, pose: c.pose || 'idle', time: localTime, view: 'front',
      });
    }
  };

  const transitionAt = Number(options.transitionAt);
  const transitionSpan = Number(options.transitionSpan) || 1.2;
  const type = options.transition || 'none';
  const k = (time - transitionAt) / transitionSpan;

  if (type !== 'none' && k >= 0 && k <= 1) {
    drawTransitionScene(ctx, {
      width: W, height: H, type, k,
      drawA: () => paint(options.envA, options.lightA || 'day', options.weatherA || 'none', time),
      drawB: () => paint(options.envB, options.lightB || 'day', options.weatherB || 'none', time),
    });
  } else {
    const after = type !== 'none' && k > 1;
    paint(after ? options.envB : options.envA, after ? (options.lightB || 'day') : (options.lightA || 'day'), after ? (options.weatherB || 'none') : (options.weatherA || 'none'), time);
  }
}

// Records the canvas into a real MP4 (no audio track: this scene has no sound).
export async function exportMp4({ canvas, duration, fps, drawFrame, onProgress }) {
  if (typeof VideoEncoder === 'undefined') throw new Error('This browser has no video encoder (WebCodecs).');
  const total = Math.max(1, Math.round(duration * fps));
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'vp9', width: canvas.width, height: canvas.height },
    fastStart: 'in-memory',
  });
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
  encoder.configure({ codec: 'vp09.00.10.08', width: canvas.width, height: canvas.height, bitrate: 3000000, framerate: fps });

  for (let i = 0; i < total; i += 1) {
    if (encoderError) throw encoderError;
    drawFrame(i / fps);
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i / fps) * 1e6) });
    encoder.encode(frame, { keyFrame: i % Math.round(fps) === 0 });
    frame.close();
    if (onProgress) onProgress((i + 1) / total);
    if (encoder.encodeQueueSize > 4) await new Promise((resolve) => setTimeout(resolve, 10));
  }
  await encoder.flush();
  encoder.close();
  if (encoderError) throw encoderError;
  muxer.finalize();
  return new Blob([target.buffer], { type: 'video/mp4' });
}

// The default demo scene used by the studio export button.
export function demoCharacters() {
  return [
    { profile: CAST[0], x: 0.34, pose: 'talk' },
    { profile: CAST[1], x: 0.66, pose: 'listen' },
  ];
}
