// production-bridge.js - turns a validated production plan into the exact state
// the existing renderer needs at a given time. Pure: no drawing, no DOM.

import { validateProduction, SUPPORTED_ACTIONS } from './production-format.js';
import { composition } from './composition.js';

// Which renderer pose an action uses. An action the renderer cannot draw is an
// error, never a silent substitution.
const ACTION_POSE = {
  idle: 'standing_neutral',
  walk: 'walking',
  run: 'running',
  sit: 'sitting',
  stand_up: 'standing_up',
  turn: 'turning',
  look_left: 'looking_left',
  look_right: 'looking_right',
  look_up: 'looking_up',
  look_down: 'looking_down',
  talk: 'standing_neutral',
  gesture: 'fists',
};

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

export function poseForAction(action) {
  return ACTION_POSE[action] || null;
}

function shotAt(plan, time) {
  let clock = 0;
  for (const scene of plan.scenes) {
    for (const shot of scene.shots) {
      const start = clock;
      const end = clock + shot.duration;
      if (time >= start && time < end) {
        return { scene, shot, start, end, local: time - start };
      }
      clock = end;
    }
  }
  return null;
}

// The full renderer state for one frame: which shot, which characters, what each
// is doing. Returns an error instead of guessing.
export function frameAt(plan, time) {
  const check = validateProduction(plan);
  if (!check.ok) return { ok: false, errors: check.errors };
  const seconds = Number(time) || 0;
  if (seconds < 0) return { ok: false, errors: ['Time cannot be negative.'] };
  const found = shotAt(plan, seconds);
  if (!found) return { ok: false, errors: ['Time ' + seconds + 's is past the end of the plan (' + check.duration + 's).'] };

  const characters = [];
  for (const track of found.shot.characters) {
    const action = track.action || 'idle';
    const pose = poseForAction(action);
    if (!pose) return { ok: false, errors: ['No renderer pose for action "' + action + '".'] };
    const active = seconds >= found.start + track.start && seconds < found.start + track.start + track.duration;
    characters.push({
      characterId: track.characterId,
      pose: active ? pose : 'standing_neutral',
      expression: track.expression || 'neutral',
      dialogue: active && track.dialogue ? track.dialogue : '',
      // Walking and running are locomotion, so the character moves across the shot.
      progress: active && track.duration > 0 ? Math.min(1, (seconds - found.start - track.start) / track.duration) : 0,
      // Travel across the scene, not just legs moving in place.
      travel: isNumber(track.from) && isNumber(track.to)
        ? track.from + (track.to - track.from) * (active && track.duration > 0
          ? Math.min(1, (seconds - found.start - track.start) / track.duration) : 0)
        : null,
      moving: active && (action === 'walk' || action === 'run'),
      action: active ? action : 'idle',
    });
  }

  return {
    ok: true,
    time: seconds,
    sceneId: found.scene.id,
    shotId: found.shot.id,
    shot: found.shot.shot || 'medium',
    transition: found.shot.transition || 'cut',
    background: found.scene.background || 'village',
    characters,
  };
}

// Every distinct frame the plan asks for, in order. Used by tests and the exporter.
export function sampleFrames(plan, step = 0.5) {
  const check = validateProduction(plan);
  if (!check.ok) return { ok: false, errors: check.errors };
  const frames = [];
  for (let time = 0; time < check.duration; time += step) {
    const frame = frameAt(plan, Math.round(time * 1000) / 1000);
    if (!frame.ok) return frame;
    frames.push(frame);
  }
  return { ok: true, frames, duration: check.duration };
}

// A plan the user can try with no AI provider. Clearly a demo, same DSL.
export function demoPlan() {
  return {
    version: 1,
    demo: true,
    characters: [
      { id: 'CHAR_GABBAR', name: 'Jai', hair: 'black', outfit: 'blue kurta', skin: 'tan', eye: 'brown' },
      { id: 'CHAR_002', name: 'Veeru', hair: 'red', outfit: 'green kurta', skin: 'fair', eye: 'green' },
    ],
    scenes: [
      { id: 'S1', start: 0, background: 'village', shots: [
        { id: 'S1A', shot: 'medium', duration: 3, characters: [
          { characterId: 'CHAR_GABBAR', action: 'idle', expression: 'worried', start: 0, duration: 3, dialogue: 'Gaon mein kuch theek nahi hai.' },
          { characterId: 'CHAR_002', action: 'idle', expression: 'neutral', start: 0, duration: 3 },
        ] },
      ] },
      { id: 'S2', start: 3, background: 'road', shots: [
        { id: 'S2A', shot: 'wide', duration: 3, characters: [
          { characterId: 'CHAR_GABBAR', action: 'walk', expression: 'worried', start: 0, duration: 3, from: 220, to: 560 },
          { characterId: 'CHAR_002', action: 'walk', expression: 'neutral', start: 0, duration: 3, from: 1060, to: 720 },
        ] },
        { id: 'S2B', shot: 'medium', duration: 2, characters: [
          { characterId: 'CHAR_GABBAR', action: 'turn', expression: 'angry', start: 0, duration: 2 },
          { characterId: 'CHAR_002', action: 'look_left', expression: 'surprised', start: 0, duration: 2 },
        ] },
      ] },
      { id: 'S3', start: 8, background: 'house', shots: [
        { id: 'S3A', shot: 'close', duration: 3, transition: 'fade', characters: [
          { characterId: 'CHAR_GABBAR', action: 'talk', expression: 'angry', start: 0, duration: 3, dialogue: 'Hum rukenge nahi.' },
          { characterId: 'CHAR_002', action: 'talk', expression: 'happy', start: 1, duration: 2, dialogue: 'Main saath hoon.' },
        ] },
      ] },
    ],
  };
}

// Turns one plan frame into the scene object the existing renderer already takes.
// Positions come from the existing composition module, so nothing is duplicated.
export function planToScene(plan, time, frame = { width: 1280, height: 720 }) {
  const state = frameAt(plan, time);
  if (!state.ok) return state;
  const places = composition(state.characters.length, state.shot, frame);
  // The local time inside the current shot drives the walk/run cycle.
  const localTime = Math.max(0, Math.round((time - (state.localStart || 0)) * 1000) / 1000);
  const characters = state.characters.map((character, index) => {
    const place = places[index] || { x: frame.width / 2, y: frame.height - 120, scale: 1 };
    const x = character.travel === null ? place.x : Math.round(character.travel);
    return {
      id: character.characterId,
      pose: character.pose,
      expression: character.expression,
      x,
      y: place.y,
      scale: place.scale,
      mouth: character.dialogue ? 1 : 0,
      dialogue: character.dialogue,
    };
  });
  // stateAt() reads scene.characters as a list of ids and takes pose, expression
  // and position from keyframes, so the plan has to be expressed that way.
  return {
    ok: true,
    state,
    localTime,
    scene: {
      id: state.sceneId + '-' + state.shotId,
      background: state.background,
      // resolveBackground() reads backgroundId; without this the chosen
      // background was lost and every scene drew the default village.
      backgroundId: state.background,
      characters: characters.map((character) => character.id),
      keyframes: characters.map((character) => ({
        characterId: character.id,
        t: localTime,
        pose: character.pose,
        expression: character.expression,
        x: character.x,
        y: character.y,
        scale: character.scale,
        mouth: character.mouth,
      })),
      cameraKeys: [],
      // A plan may describe each character, so both look different.
      designs: (plan.characters || []).map((character) => ({
        id: character.id,
        name: character.name || character.id,
        hairColour: character.hair || '',
        // The design system reads hairStyle for the length; without this the
        // word "short" was dropped and every character got long hair.
        hairStyle: character.hair || '',
        clothing: character.outfit || '',
        skinTone: character.skin || '',
        eyeColour: character.eye || '',
      })),
    },
  };
}

// Which position a character is drawn at. A position from the scene state wins;
// a missing or non-finite value falls back to the composition default.
export function placeFor(entry, base) {
  const fallback = base || { x: 0, y: 0, scale: 1 };
  const pick = (value, other) => (Number.isFinite(value) ? value : other);
  return {
    x: pick(entry && entry.x, fallback.x),
    y: pick(entry && entry.y, fallback.y),
    scale: pick(entry && entry.scale, fallback.scale),
  };
}
