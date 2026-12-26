// story-render.js - draws a story plan: the scene's environment, its
// characters in their poses, the camera shot and the dialogue text.
import { drawEnvironment } from '../art/environment.js';
import { drawDetailedCharacter } from '../character-art.js';
import { applyExpression } from '../expression-system.js';
import { SHOT_ZOOM } from '../art/camera.js';
import { sceneAt } from './story-director.js';
import { activeLineAt, mouthOpenAt, visemeAt } from '../dialogue/dialogue-engine.js';
import { mouthFromEnvelope } from '../dialogue/mespeak-provider.js';

// One frame of the plan at `time`.
// The story poses use short names; the detailed anime rig has its own list.
const STORY_POSE = {
  run: 'running', walk: 'walking', sitChair: 'sitting', sit: 'sitting', jump: 'leaning_forward',
  bow: 'leaning_forward', wave: 'waving', point: 'pointing', talk: 'standing_neutral',
  listen: 'standing_relaxed', think: 'hands_on_hips', fear: 'leaning_backward',
  laugh: 'laughing_posture', cry: 'crying_posture', surprised: 'surprised_reaction',
  turn: 'turning', gesture: 'waving', idle: 'standing_neutral',
};

// The detailed character is drawn around (180, 400) with the feet near 570 and
// the top of the head near 82; this places it so the feet land on the ground.
const ART_HEIGHT = 488;
const ART_CENTRE_X = 180;
const ART_FEET_Y = 570;

function lookFromProfile(profile) {
  const hair = profile.hair || {};
  const face = profile.face || {};
  const clothing = profile.clothing || {};
  return {
    hairStyle: hair.style || 'long',
    hairColour: hair.color || '#2b2320',
    skinTone: face.skin || '#f7d9c4',
    eyeColour: face.iris || '#3fb8c8',
    clothing: clothing.shirt || '#6b5540',
    clothingTrim: clothing.shirtDark || '#3a2a1c',
    collar: 'open',
  };
}

// A story character drawn by the layered anime art, not a flat vector figure.
export function drawStoryCharacter(ctx, profile, options = {}) {
  const height = Number(options.height) || 320;
  const scale = height / ART_HEIGHT;
  const poseId = STORY_POSE[options.pose] || 'standing_neutral';
  ctx.save();
  ctx.translate(options.x - ART_CENTRE_X * scale, options.y - ART_FEET_Y * scale);
  ctx.scale(scale, scale);
  // The story's own word for a face ("scared", "laugh") is not the art
  // system's word ("afraid", "laughing"), and the face numbers must be applied.
  const EXPRESSION = { scared: 'afraid', fear: 'afraid', laugh: 'laughing', cry: 'crying', calm: 'neutral' };
  const expression = EXPRESSION[options.expression] || options.expression || 'neutral';
  const drawn = applyExpression({ poseId, time: options.time || 0, mouth: options.mouth || 0 }, expression);
  drawDetailedCharacter(ctx, drawn, {
    look: lookFromProfile(profile),
    poseId,
    time: options.time || 0,
  });
  ctx.restore();
}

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
    drawStoryCharacter(ctx, profile, {
      x, y: H * 0.88, height,
      pose, time: local,
      expression: scene.expression,
      mouth: name === speaking ? mouth : 0,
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
