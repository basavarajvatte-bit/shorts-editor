// story-to-shots.js - the story to shot pipeline of the director page:
//
//   story text -> story interpretation (rule-based) -> scene breakdown
//              -> shot proposal (a shot-spec proposal) -> validation
//              -> approved shot specification
//
// The story interpretation is RULE-BASED (story-understanding.js); no language
// model is running. A proposal is always validated first and is never written
// over approved data: the approved spec is returned separately.
//
// Pure JavaScript: no DOM, no storage.

import { createStoryPlan } from './story-director.js';
import { blankSpec, validateShotSpec, proposeSpec, acceptProposal, specToPlan } from '../shot-spec.js';

export const STORY_TO_SHOTS_VERSION = 1;

// The director's camera names mapped to the shot types the renderer supports.
export const CAMERA_TO_SHOT = {
  wide: 'wide',
  medium: 'medium',
  closeup: 'close',
  extremeCloseup: 'close',
  overShoulder: 'medium',
  twoCharacter: 'medium',
  lowAngle: 'medium',
  highAngle: 'wide',
  tracking: 'medium',
  reveal: 'wide',
};

// The director's transitions mapped to the two the renderer supports.
export const TRANSITION_TO_SPEC = { none: 'cut', cut: 'cut', fade: 'fade', wipe: 'fade' };

// Rig poses mapped to the actions the production plan supports.
export const POSE_TO_ACTION = {
  idle: 'idle', relaxed: 'idle', attention: 'idle', handsOnHips: 'idle', armsCrossed: 'idle',
  listen: 'idle', think: 'idle', kneel: 'sit', sitFloor: 'sit', sitChair: 'sit',
  walk: 'walk', run: 'run', jump: 'gesture', land: 'gesture', wave: 'gesture', point: 'gesture',
  bow: 'gesture', reach: 'gesture', pickUp: 'gesture', push: 'gesture', pull: 'gesture',
  defend: 'gesture', talk: 'talk', standUp: 'stand_up',
  turnLeft: 'turn', turnRight: 'turn',
  lookUp: 'look_up', lookDown: 'look_down', lookLeft: 'look_left', lookRight: 'look_right',
  surprised: 'idle', fear: 'idle', angry: 'idle', sad: 'idle', laugh: 'idle',
};

// Face expressions mapped to the expressions the production plan supports.
export const EXPRESSION_TO_SPEC = {
  neutral: 'neutral', happy: 'happy', smile: 'happy', closedsmile: 'happy',
  sad: 'sad', crying: 'sad', disappointed: 'sad',
  angry: 'angry', strongangry: 'angry', determined: 'angry',
  surprised: 'surprised', shocked: 'surprised',
  scared: 'worried', nervous: 'worried',
  laugh: 'laugh', calm: 'neutral',
};

// Lighting names mapped to the lighting the shot spec accepts.
export const LIGHTING_TO_SPEC = {
  day: 'day', sunset: 'sunset', goldenHour: 'sunset', night: 'night', morning: 'dawn', dawn: 'dawn',
  warmIndoor: 'indoor', coolIndoor: 'indoor', indoor: 'indoor', rainy: 'rainy',
};

// Builds a shot specification from a story plan (createStoryPlan output).
// Returns { ok, spec, errors, warnings }. Nothing is accepted here.
export function specFromStoryPlan(plan, options = {}) {
  const warnings = [];
  const errors = [];
  if (!plan || !plan.ok || !Array.isArray(plan.scenes)) {
    return { ok: false, spec: null, errors: ['There is no story plan to turn into shots.'], warnings };
  }
  const byName = new Map();
  for (const character of plan.characters || []) byName.set(String(character.name), character);

  const scenes = plan.scenes.map((scene) => {
    const shotType = CAMERA_TO_SHOT[scene.camera] || 'medium';
    if (!CAMERA_TO_SHOT[scene.camera]) warnings.push('Scene ' + scene.id + ': camera "' + scene.camera + '" has no shot type, using medium.');
    if (scene.camera && CAMERA_TO_SHOT[scene.camera] !== scene.camera) {
      warnings.push('Scene ' + scene.id + ': camera "' + scene.camera + '" is drawn as a "' + shotType + '" shot.');
    }
    const transition = TRANSITION_TO_SPEC[scene.transition] || 'cut';
    if (scene.transition === 'wipe') warnings.push('Scene ' + scene.id + ': the renderer has no wipe, using a fade.');
    const lighting = LIGHTING_TO_SPEC[scene.lighting] || 'day';
    if (!LIGHTING_TO_SPEC[scene.lighting]) warnings.push('Scene ' + scene.id + ': lighting "' + scene.lighting + '" is not supported, using day.');

    const pose = (scene.actions && scene.actions[0]) || 'idle';
    const action = POSE_TO_ACTION[pose] || 'idle';
    if (!POSE_TO_ACTION[pose]) warnings.push('Scene ' + scene.id + ': pose "' + pose + '" has no action, using idle.');
    const expression = EXPRESSION_TO_SPEC[scene.expression] || 'neutral';
    if (!EXPRESSION_TO_SPEC[scene.expression]) warnings.push('Scene ' + scene.id + ': expression "' + scene.expression + '" is not supported, using neutral.');

    const duration = Number(scene.duration) || 0;
    const characters = [];
    for (const name of scene.characters || []) {
      const character = byName.get(String(name));
      if (!character) { warnings.push('Scene ' + scene.id + ': "' + name + '" is not one of the story characters, skipped.'); continue; }
      characters.push({
        characterId: character.id,
        action,
        expression,
        dialogue: '',
        start: 0,
        duration,
      });
    }
    if (!characters.length) warnings.push('Scene ' + scene.id + ': no character in this scene, the renderer needs at least one.');

    const audio = [];
    for (const line of scene.dialogue || []) {
      const start = Math.max(0, Number((line.start - scene.start).toFixed(2)));
      const lineDuration = Number((line.duration !== undefined ? line.duration : (line.end - line.start)).toFixed(2));
      if (!(lineDuration > 0)) continue;
      const track = characters.find((item) => byName.get(String(line.speaker)) && item.characterId === byName.get(String(line.speaker)).id);
      if (track) track.dialogue = track.dialogue ? track.dialogue + ' ' + line.text : line.text;
      audio.push({ kind: 'dialogue', start, duration: lineDuration });
    }

    return {
      id: scene.id,
      description: (scene.location || '') + (scene.weather && scene.weather !== 'none' ? ' · ' + scene.weather : ''),
      shots: [{
        id: scene.id,
        description: (scene.actions || []).join(', '),
        duration,
        shot: shotType,
        transition,
        characters,
        camera: { move: 'static', zoom: 1 },
        background: { environment: scene.environment || '', lighting },
        audio,
      }],
    };
  });

  const spec = blankSpec({ title: options.title || plan.title || 'Untitled', scenes });
  const check = validateShotSpec(spec);
  if (!check.ok) return { ok: false, spec: null, errors: check.errors, warnings: warnings.concat(check.warnings || []) };
  return { ok: true, spec, errors, warnings: warnings.concat(check.warnings || []) };
}

// The whole pipeline for a story plan: proposal -> validation -> approved spec.
export function shotsFromStoryPlan(plan, options = {}) {
  const built = specFromStoryPlan(plan, options);
  if (!built.ok) return { ok: false, proposal: null, spec: null, errors: built.errors, warnings: built.warnings };
  const proposal = proposeSpec(null, built.spec);
  const accepted = acceptProposal(null, proposal);
  if (!accepted.ok) return { ok: false, proposal, spec: null, errors: accepted.errors, warnings: built.warnings };
  return { ok: true, proposal, spec: accepted.spec, errors: [], warnings: built.warnings };
}

// The whole pipeline from a story text.
export function storyToShots(text, options = {}) {
  const plan = createStoryPlan(text, options);
  if (!plan.ok) return { ok: false, plan: null, proposal: null, spec: null, errors: plan.errors || [plan.error], warnings: [] };
  const shots = shotsFromStoryPlan(plan, { title: plan.title, ...options });
  if (!shots.ok) return { ok: false, plan, proposal: shots.proposal, spec: null, errors: shots.errors, warnings: shots.warnings };
  return { ok: true, plan, proposal: shots.proposal, spec: shots.spec, errors: [], warnings: shots.warnings };
}

// The production plan the existing renderer accepts, from an approved spec.
export function planFromShots(spec) {
  return specToPlan(spec);
}
