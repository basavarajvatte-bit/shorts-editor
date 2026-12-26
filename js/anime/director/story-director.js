// story-director.js - the orchestrator: story text -> a validated production
// plan that the existing renderer, camera and environment engines can draw.
// RULE-BASED: no language model is used anywhere here.

import { understandStory } from './story-understanding.js';
import { segmentScenes, estimateDuration } from './scene-segmenter.js';
import { directDialogue } from './dialogue-director.js';
import { ENVIRONMENTS } from '../art/environment.js';
import { POSE_NAMES } from '../art/rig.js';
import { CAMERA_PRESETS } from '../art/camera.js';
import { FACE_EXPRESSIONS } from '../art/face.js';
import { createProfile } from '../art/identity.js';
import { timeDialogue } from '../dialogue/dialogue-engine.js';

export const PLAN_VERSION = 1;
export const DEFAULT_ENVIRONMENT = 'countryside';

const ENV_IDS = new Set(ENVIRONMENTS.map((e) => e.id));
const POSE_SET = new Set(POSE_NAMES);
const CAMERA_SET = new Set(CAMERA_PRESETS);
const EXPRESSION_SET = new Set(FACE_EXPRESSIONS);

const LOCATION_ENV = {
  forest: { environment: 'forest', lighting: 'day' },
  home: { environment: 'livingRoom', lighting: 'warmIndoor' },
  outdoor: { environment: 'countryside', lighting: 'day' },
  market: { environment: 'indianCity', lighting: 'day' },
  school: { environment: 'school', lighting: 'day' },
  classroom: { environment: 'classroom', lighting: 'warmIndoor' },
  hospital: { environment: 'bedroom', lighting: 'coolIndoor' },
  village: { environment: 'indianVillage', lighting: 'goldenHour' },
  city: { environment: 'indianCity', lighting: 'day' },
  temple: { environment: 'temple', lighting: 'goldenHour' },
  station: { environment: 'railway', lighting: 'day' },
  mountains: { environment: 'mountains', lighting: 'day' },
  river: { environment: 'river', lighting: 'day' },
  lake: { environment: 'lake', lighting: 'day' },
  castle: { environment: 'castle', lighting: 'day' },
};

// Environment, lighting and weather for a scene.
export function chooseEnvironment(scene) {
  const mapped = scene.location ? LOCATION_ENV[scene.location] : null;
  const environment = mapped ? mapped.environment : DEFAULT_ENVIRONMENT;
  const lighting = scene.lighting || (mapped ? mapped.lighting : 'day');
  const weather = scene.weather || 'none';
  return { environment: ENV_IDS.has(environment) ? environment : DEFAULT_ENVIRONMENT, lighting, weather, location: scene.location || 'unspecified' };
}

// Which shot fits this scene?
export function chooseCamera(scene) {
  const count = scene.characters.length;
  const action = scene.action;
  const emotion = scene.emotion;
  if (count >= 3) return 'wide';
  if (emotion === 'sad' || emotion === 'crying') return 'closeup';
  if (action === 'surprised') return 'closeup';
  if (action === 'run') return 'tracking';
  if (count >= 2 && scene.dialogue.length) return 'twoCharacter';
  if (action === 'walk' || action === 'jump') return 'tracking';
  if (count >= 2) return 'medium';
  if (scene.dialogue.length) return 'medium';
  return 'wide';
}

const EMOTION_TO_EXPRESSION = {
  happy: 'happy', sad: 'sad', crying: 'crying', scared: 'scared', fear: 'scared',
  angry: 'angry', surprised: 'surprised', laugh: 'laugh', calm: 'calm',
};

function slug(name) {
  return 'char-' + String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// The main entry point. options: { title, duration (target seconds), savedCharacters: [profile] }
export function createStoryPlan(text, options = {}) {
  const analysis = understandStory(text);
  if (!analysis.ok) return { ok: false, error: analysis.error, errors: [analysis.error] };

  const warnings = [];
  const saved = Array.isArray(options.savedCharacters) ? options.savedCharacters : [];

  // ---- characters ----
  const characters = analysis.names.map((name) => {
    const found = saved.find((p) => String(p.name || '').toLowerCase() === name.toLowerCase() || p.id === slug(name));
    if (found) return { id: found.id, name, profile: found, source: 'saved' };
    const profile = createProfile({ id: slug(name), name });
    warnings.push('No saved design for ' + name + ': a default character was proposed (you can change it).');
    return { id: profile.id, name, profile, source: 'proposed-default' };
  });
  const byName = new Map(characters.map((c) => [c.name, c]));

  // ---- scenes ----
  const rawScenes = segmentScenes(analysis.events);
  // a scene that does not name a place or a character keeps the previous one
  let lastLocation = null;
  let lastCharacters = [];
  rawScenes.forEach((scene) => {
    if (!scene.location) scene.location = lastLocation;
    else lastLocation = scene.location;
    if (!scene.characters.length) scene.characters = lastCharacters.slice();
    else lastCharacters = scene.characters.slice();
  });
  let scenes = rawScenes.map((scene, index) => {
    const env = chooseEnvironment(scene);
    const camera = chooseCamera(scene);
    const { turns } = directDialogue(scene);
    const poses = [];
    for (const event of scene.events) {
      if (event.action && POSE_SET.has(event.action) && !poses.includes(event.action)) poses.push(event.action);
    }
    for (const turn of turns) {
      if (turn.speakerPose && !poses.includes(turn.speakerPose)) poses.push(turn.speakerPose);
      if (turn.listenerPose && !poses.includes(turn.listenerPose)) poses.push(turn.listenerPose);
    }
    if (!poses.length) poses.push('idle');
    return {
      id: scene.id,
      index,
      location: env.location,
      environment: env.environment,
      lighting: env.lighting,
      weather: env.weather,
      camera,
      characters: scene.characters.filter((n) => byName.has(n)),
      actions: poses,
      emotion: scene.emotion || 'neutral',
      expression: EMOTION_TO_EXPRESSION[scene.emotion] || 'neutral',
      dialogue: turns.map((t) => ({ speaker: t.speaker, listener: t.listener, text: t.text })),
      transition: index === 0 ? 'none' : (index % 2 === 0 ? 'fade' : 'wipe'),
      duration: estimateDuration(scene),
    };
  });

  // ---- timeline ----
  let total = scenes.reduce((sum, s) => sum + s.duration, 0);
  const target = Number(options.duration) || 0;
  if (target > 0 && total > 0) {
    const scale = target / total;
    scenes = scenes.map((s) => ({ ...s, duration: Number(Math.max(0.8, s.duration * scale).toFixed(2)) }));
    total = scenes.reduce((sum, s) => sum + s.duration, 0);
  }
  let cursor = 0;
  const timeline = scenes.map((s) => {
    const start = Number(cursor.toFixed(2));
    const end = Number((cursor + s.duration).toFixed(2));
    cursor = end;
    return { sceneId: s.id, start, end, duration: s.duration };
  });
  scenes = scenes.map((s, i) => ({ ...s, start: timeline[i].start, end: timeline[i].end }));
  // every dialogue line gets a real start/end inside its scene (never overlapping)
  scenes = timeDialogue(scenes);

  const plan = {
    ok: true,
    version: PLAN_VERSION,
    engine: 'rule-based',
    title: options.title || 'My anime story',
    duration: Number(cursor.toFixed(2)),
    characters: characters.map(({ id, name, source }) => ({ id, name, source })),
    scenes,
    timeline,
    warnings,
  };
  const check = validateStoryPlan(plan);
  return { ...plan, validation: check };
}

// Checks the plan against the real engines (poses, environments, cameras).
export function validateStoryPlan(plan) {
  const errors = [];
  const warnings = [];
  if (!plan || !Array.isArray(plan.scenes)) return { ok: false, errors: ['The plan has no scenes.'], warnings };
  const names = new Set((plan.characters || []).map((c) => c.name));
  let lastEnd = 0;
  plan.scenes.forEach((scene, i) => {
    if (!ENV_IDS.has(scene.environment)) errors.push('Scene ' + scene.id + ' uses an unknown environment: ' + scene.environment);
    if (!CAMERA_SET.has(scene.camera)) errors.push('Scene ' + scene.id + ' uses an unknown camera: ' + scene.camera);
    if (!EXPRESSION_SET.has(scene.expression)) errors.push('Scene ' + scene.id + ' uses an unknown expression: ' + scene.expression);
    for (const pose of scene.actions || []) {
      if (!POSE_SET.has(pose)) errors.push('Scene ' + scene.id + ' uses an unsupported action: ' + pose);
    }
    for (const name of scene.characters || []) {
      if (!names.has(name)) errors.push('Scene ' + scene.id + ' mentions an unknown character: ' + name);
    }
    for (const line of scene.dialogue || []) {
      if (line.speaker && !names.has(line.speaker)) errors.push('Dialogue in ' + scene.id + ' has an unknown speaker: ' + line.speaker);
    }
    if (!(scene.duration > 0)) errors.push('Scene ' + scene.id + ' has an invalid duration.');
    if (Math.abs((scene.start ?? lastEnd) - lastEnd) > 0.01) errors.push('Scene ' + scene.id + ' does not start where the last one ended.');
    lastEnd = scene.end ?? (lastEnd + (scene.duration || 0));
    if (!scene.characters || !scene.characters.length) warnings.push('Scene ' + scene.id + ' has no characters.');
  });
  if (plan.timeline && plan.timeline.length && Math.abs(plan.timeline[plan.timeline.length - 1].end - plan.duration) > 0.05) {
    errors.push('The timeline does not match the plan duration.');
  }
  return { ok: errors.length === 0, errors, warnings };
}

// The scene that is playing at a time (for preview and export).
export function sceneAt(plan, time) {
  if (!plan || !plan.scenes || !plan.scenes.length) return null;
  const t = Number(time) || 0;
  for (const scene of plan.scenes) if (t >= scene.start && t < scene.end) return scene;
  return plan.scenes[plan.scenes.length - 1];
}
