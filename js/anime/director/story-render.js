// story-render.js - draws a story plan: the scene's environment, its
// characters in their poses, the camera shot and the dialogue text.
import { drawEnvironment } from '../art/environment.js';
import { drawRigCharacter } from '../art/rig-draw.js';
import { SHOT_ZOOM } from '../art/camera.js';
import { sceneAt } from './story-director.js';
import { activeLineAt, mouthOpenAt, visemeAt } from '../dialogue/dialogue-engine.js';
import { mouthFromEnvelope } from '../dialogue/mespeak-provider.js';

// One frame of the plan at `time`.
export function drawStoryFrame(ctx, plan, time, options = {}) {
  const W = Number(options.width) || ctx.canvas.width;
  const H = Number(options.height) || ctx.canvas.height;
  const scene = sceneAt(plan, time);
  if (!scene) return null;
  const local = Math.max(0, time - scene.start);
  const zoom = (SHOT_ZOOM[scene.camera] || 1) * 0.9;

  drawEnvironment(ctx, {
    width: W, height: H,
    environment: scene.environment,
    lighting: scene.lighting,
    weather: scene.weather,
    intensity: 0.5,
    time: local,
    cameraX: scene.camera === 'tracking' ? local * 140 : local * 20,
    zoom: 1,
  });

  // lip-sync: the line being spoken at this time sets the speaker's mouth
  const active = activeLineAt(plan.scenes, time);
  // real audio envelope when the voice was generated, text-timing otherwise
  const mouth = active
    ? (active.line.envelope ? mouthFromEnvelope(active.line, time) : mouthOpenAt(active.line, time))
    : 0;
  const speaking = active ? active.line.speaker : null;

  const count = scene.characters.length;
  // never let the head leave the frame, even in a close-up
  const height = Math.min(H * 0.46 * zoom, H * 0.80);
  scene.characters.forEach((name, i) => {
    const profile = (options.profiles && options.profiles[name]) || null;
    if (!profile) return;
    const x = W * (count === 1 ? 0.5 : (i + 1) / (count + 1));
    const pose = (scene.actions && scene.actions[i % scene.actions.length]) || scene.actions[0] || 'idle';
    drawRigCharacter(ctx, profile, {
      x, y: H * 0.88, height,
      pose, time: local, view: 'front',
      expression: scene.expression,
      showGround: false,
      mouthOpen: name === speaking ? mouth : 0,
    });
  });

  // dialogue text at the bottom
  const line = (scene.dialogue && scene.dialogue.length) ? scene.dialogue[Math.min(scene.dialogue.length - 1, Math.floor((local / Math.max(0.1, scene.duration)) * scene.dialogue.length))] : null;
  if (line) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(W * 0.06, H * 0.86, W * 0.88, H * 0.11);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + Math.round(H * 0.038) + 'px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText((line.speaker ? line.speaker + ': ' : '') + line.text, W * 0.08, H * 0.915, W * 0.84);
    ctx.restore();
  }
  return scene;
}
