// shot-spec.js - the shared story and shot specification that a future AI
// Director proposes, and that this app validates before anything in the
// production changes.
//
// Pure JavaScript: no DOM, no storage.
//
// Rule: an AI proposal is data. It is never applied to production directly.
//   proposeSpec(current, changes) -> a proposal object (not saved, not applied)
//   acceptProposal(current, proposal) -> { ok, spec } or { ok: false, errors }
// acceptProposal validates and returns a NEW spec; the current one is untouched.

import {
  SUPPORTED_ACTIONS, SUPPORTED_EXPRESSIONS, SUPPORTED_SHOTS, SUPPORTED_TRANSITIONS, FORMAT_VERSION,
} from './production-format.js';

export const SHOT_SPEC_VERSION = 1;

// Camera moves the spec can describe. They are stored as instructions for a
// future camera pass; the current renderer ignores them (a warning says so).
export const CAMERA_MOVES = ['static', 'pan_left', 'pan_right', 'zoom_in', 'zoom_out', 'tilt_up', 'tilt_down', 'follow'];
export const LIGHTING = ['day', 'sunset', 'night', 'dawn', 'rainy', 'indoor'];
export const AUDIO_KINDS = ['dialogue', 'music', 'sfx'];

export const SPEC_LIMITS = {
  scenes: 120,
  shotsPerScene: 40,
  charactersPerShot: 12,
  bytes: 2 * 1024 * 1024,
};

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const clone = (value) => JSON.parse(JSON.stringify(value));

// One empty shot: every field present, so a proposal only fills what it means.
export function blankShot(overrides = {}) {
  const shot = {
    id: '',
    description: '',
    duration: 3,
    shot: 'medium',
    transition: 'cut',
    characters: [],
    camera: { move: 'static', zoom: 1 },
    background: { environment: '', lighting: 'day' },
    audio: [],
  };
  return Object.assign(shot, clone(overrides));
}

// One empty spec.
export function blankSpec(overrides = {}) {
  const spec = { version: SHOT_SPEC_VERSION, title: '', language: 'hi', scenes: [] };
  const out = Object.assign(spec, clone(overrides));
  out.scenes = (out.scenes || []).map((scene) => ({
    id: scene.id || '',
    description: scene.description || '',
    shots: (scene.shots || []).map((shot) => Object.assign(blankShot(), shot)),
  }));
  return out;
}

// Total length of the spec: the sum of every shot.
export function specDuration(spec) {
  let total = 0;
  for (const scene of (spec && spec.scenes) || []) {
    for (const shot of (scene && scene.shots) || []) {
      total += isNumber(shot && shot.duration) ? shot.duration : 0;
    }
  }
  return Math.round(total * 1000) / 1000;
}

// Returns { ok, errors, warnings }. Warnings never block a spec.
export function validateShotSpec(spec) {
  const errors = [];
  const warnings = [];
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    return { ok: false, errors: ['The shot specification is not an object.'], warnings };
  }
  if (spec.version !== SHOT_SPEC_VERSION) {
    errors.push('Unsupported shot specification version: ' + spec.version + ' (this app reads version ' + SHOT_SPEC_VERSION + ').');
  }
  const scenes = Array.isArray(spec.scenes) ? spec.scenes : [];
  if (!scenes.length) errors.push('The specification has no scenes.');
  if (scenes.length > SPEC_LIMITS.scenes) {
    errors.push('Too many scenes: ' + scenes.length + ' (the limit is ' + SPEC_LIMITS.scenes + ').');
  }
  const sceneIds = new Set();
  const shotIds = new Set();
  for (const scene of scenes) {
    if (!scene || !isText(scene.id)) { errors.push('A scene has no id.'); continue; }
    if (sceneIds.has(scene.id)) errors.push('Duplicate scene id: ' + scene.id + '.');
    sceneIds.add(scene.id);
    const shots = Array.isArray(scene.shots) ? scene.shots : [];
    if (!shots.length) errors.push('Scene ' + scene.id + ' has no shots.');
    if (shots.length > SPEC_LIMITS.shotsPerScene) {
      errors.push('Scene ' + scene.id + ' has too many shots (' + shots.length + ', limit ' + SPEC_LIMITS.shotsPerScene + ').');
    }
    for (const shot of shots) {
      if (!shot || !isText(shot.id)) { errors.push('Scene ' + scene.id + ' has a shot with no id.'); continue; }
      const where = 'Shot ' + shot.id;
      if (shotIds.has(shot.id)) errors.push('Duplicate shot id: ' + shot.id + '.');
      shotIds.add(shot.id);
      if (!isNumber(shot.duration) || shot.duration <= 0) errors.push(where + ': duration must be greater than zero.');
      if (shot.shot !== undefined && !SUPPORTED_SHOTS.includes(shot.shot)) {
        errors.push(where + ': camera shot "' + shot.shot + '" is not supported.');
      }
      if (shot.transition !== undefined && !SUPPORTED_TRANSITIONS.includes(shot.transition)) {
        errors.push(where + ': transition "' + shot.transition + '" is not supported.');
      }
      const characters = Array.isArray(shot.characters) ? shot.characters : [];
      if (characters.length > SPEC_LIMITS.charactersPerShot) {
        errors.push(where + ': too many characters (' + characters.length + ', limit ' + SPEC_LIMITS.charactersPerShot + ').');
      }
      for (const track of characters) {
        if (!track || !isText(track.characterId)) { errors.push(where + ': a character track has no characterId.'); continue; }
        const action = track.action || 'idle';
        if (!SUPPORTED_ACTIONS.includes(action)) {
          errors.push(where + ': action "' + action + '" is not supported by the renderer.');
        }
        if (track.expression && !SUPPORTED_EXPRESSIONS.includes(track.expression)) {
          errors.push(where + ': expression "' + track.expression + '" is not supported.');
        }
        if (!isNumber(track.start) || track.start < 0) errors.push(where + ': ' + track.characterId + ' start time is missing or negative.');
        if (!isNumber(track.duration) || track.duration <= 0) errors.push(where + ': ' + track.characterId + ' needs a duration greater than zero.');
        if (track.dialogue !== undefined && typeof track.dialogue !== 'string') {
          errors.push(where + ': ' + track.characterId + ' dialogue must be text.');
        }
      }
      const camera = shot.camera;
      if (camera !== undefined) {
        if (!camera || typeof camera !== 'object') errors.push(where + ': camera must be an object.');
        else {
          if (camera.move !== undefined && !CAMERA_MOVES.includes(camera.move)) {
            errors.push(where + ': camera move "' + camera.move + '" is not supported.');
          }
          if (camera.zoom !== undefined && (!isNumber(camera.zoom) || camera.zoom <= 0)) {
            errors.push(where + ': camera zoom must be a positive number.');
          }
          if (camera.move && camera.move !== 'static') {
            warnings.push(where + ': camera move "' + camera.move + '" is saved as metadata; the current renderer does not move the camera for it yet.');
          }
        }
      }
      const background = shot.background;
      if (background !== undefined) {
        if (!background || typeof background !== 'object') errors.push(where + ': background must be an object.');
        else if (background.lighting !== undefined && !LIGHTING.includes(background.lighting)) {
          errors.push(where + ': lighting "' + background.lighting + '" is not supported.');
        }
      }
      for (const item of Array.isArray(shot.audio) ? shot.audio : []) {
        if (!item || typeof item !== 'object') { errors.push(where + ': an audio entry is not an object.'); continue; }
        if (!AUDIO_KINDS.includes(item.kind)) errors.push(where + ': audio kind "' + item.kind + '" is not supported.');
        if (!isNumber(item.start) || item.start < 0) errors.push(where + ': an audio entry has a bad start time.');
        if (!isNumber(item.duration) || item.duration <= 0) errors.push(where + ': an audio entry needs a duration greater than zero.');
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

// Turns a valid spec into the production plan the existing renderer already
// accepts (production-format.js, version 1). A spec the renderer cannot draw
// is refused with a reason, never quietly changed.
export function specToPlan(spec) {
  const check = validateShotSpec(spec);
  if (!check.ok) return { ok: false, plan: null, errors: check.errors };
  const characters = [];
  const seen = new Set();
  for (const scene of spec.scenes) {
    for (const shot of scene.shots) {
      for (const track of shot.characters || []) {
        if (!seen.has(track.characterId)) {
          seen.add(track.characterId);
          characters.push({ id: track.characterId, name: track.characterId });
        }
      }
    }
  }
  const errors = [];
  const scenes = spec.scenes.map((scene) => ({
    id: scene.id,
    shots: scene.shots.map((shot) => {
      const tracks = (shot.characters || []).map((track) => {
        const out = {
          characterId: track.characterId,
          action: track.action || 'idle',
          expression: track.expression || 'neutral',
          start: track.start,
          duration: track.duration,
        };
        if (track.dialogue) out.dialogue = track.dialogue;
        if (isNumber(track.from) && isNumber(track.to)) { out.from = track.from; out.to = track.to; }
        return out;
      });
      if (!tracks.length) errors.push('Shot ' + shot.id + ' has no characters; the renderer needs at least one character track.');
      return {
        id: shot.id,
        shot: shot.shot || 'medium',
        transition: shot.transition || 'cut',
        duration: shot.duration,
        characters: tracks,
      };
    }),
  }));
  if (errors.length) return { ok: false, plan: null, errors };
  const plan = { version: FORMAT_VERSION, characters, scenes };
  return { ok: true, plan, errors: [] };
}

// A proposal is a plain, versioned object. It never touches production data.
export function proposeSpec(current, changes = {}) {
  const base = current && typeof current === 'object' ? clone(current) : blankSpec();
  const spec = Object.assign(base, clone(changes));
  return {
    kind: 'shot-spec-proposal',
    version: SHOT_SPEC_VERSION,
    basedOn: current ? current.version || null : null,
    spec,
  };
}

// Accepts a proposal only after it validates. Returns a new spec; `current`
// is not changed.
export function acceptProposal(current, proposal) {
  if (!proposal || proposal.kind !== 'shot-spec-proposal' || proposal.version !== SHOT_SPEC_VERSION) {
    return { ok: false, spec: null, errors: ['This is not a shot specification proposal.'] };
  }
  const check = validateShotSpec(proposal.spec);
  if (!check.ok) return { ok: false, spec: null, errors: check.errors };
  const accepted = clone(proposal.spec);
  if (current && JSON.stringify(current) === JSON.stringify(accepted)) {
    return { ok: true, spec: accepted, errors: [], unchanged: true };
  }
  return { ok: true, spec: accepted, errors: [], unchanged: false };
}
