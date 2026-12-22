// animation-engine.js - the animation state of a scene at any time.
// Pure and deterministic: the same scene and the same time always give the
// same answer, whether you arrive by playing, scrubbing forward or backward.

import { expressionNumbers, EXPRESSIONS } from './expression-system.js';
import { getPose, isPose, blendPoses } from './pose-system.js';

// A keyframe: { t, characterId, expression, pose, x, y, transition }
export function normaliseKeyframe(key) {
  const time = Number(key && key.t);
  return {
    t: Number.isFinite(time) && time >= 0 ? time : 0,
    characterId: String((key && key.characterId) || ''),
    expression: EXPRESSIONS.includes(String(key && key.expression)) ? key.expression : null,
    pose: isPose(key && key.pose) ? key.pose : null,
    x: key && key.x !== undefined ? Number(key.x) : null,
    y: key && key.y !== undefined ? Number(key.y) : null,
    transition: Number.isFinite(Number(key && key.transition)) ? Math.max(0, Number(key.transition)) : 0.4,
  };
}

export function sortKeys(keys) {
  return (keys || [])
    .map(normaliseKeyframe)
    .filter((key) => key.characterId)
    .sort((a, b) => a.t - b.t);
}

function smoothstep(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function mix(a, b, amount) {
  return a + (b - a) * amount;
}

function mixExpressions(fromName, toName, amount) {
  const from = expressionNumbers(fromName);
  const to = expressionNumbers(toName);
  const out = {};
  for (const key of Object.keys(from)) {
    out[key] = typeof from[key] === 'number' ? mix(from[key], to[key], amount) : to[key];
  }
  return out;
}

// The state of every character in a scene at one time.
export function stateAt(scene, time) {
  const at = Math.max(0, Number(time) || 0);
  const cast = (scene && scene.characters) || [];
  const keys = sortKeys(scene && scene.keyframes);
  const out = { time: at, characters: [], warnings: [] };

  if (!cast.length) {
    out.warnings.push('This scene has no characters.');
    return out;
  }

  for (const id of cast) {
    const mine = keys.filter((key) => key.characterId === id);
    const character = {
      id,
      expression: 'neutral',
      expressionNumbers: expressionNumbers('neutral'),
      pose: 'standing_neutral',
      poseNumbers: blendPoses('standing_neutral', 'standing_neutral', 0),
      x: 180,
      y: 400,
      mouth: 0,
    };

    if (!mine.length) {
      out.characters.push(character);
      continue;
    }

    // Before the first key: hold it. After the last: hold it.
    if (at <= mine[0].t) {
      applyKey(character, mine[0], mine[0], 1);
      out.characters.push(character);
      continue;
    }
    const last = mine[mine.length - 1];
    if (at >= last.t) {
      applyKey(character, last, last, 1);
      out.characters.push(character);
      continue;
    }

    // Between two keys, with the transition easing inside the gap.
    for (let index = 1; index < mine.length; index++) {
      const right = mine[index];
      if (at <= right.t) {
        const left = mine[index - 1];
        const span = right.t - left.t;
        const span2 = span <= 0 ? 1 : (at - left.t) / span;
        // A transition shorter than the gap finishes early, then holds.
        const window = span <= 0 ? 1 : Math.min(1, right.transition / span);
        const amount = window <= 0 ? 1 : smoothstep(Math.min(1, span2 / window));
        applyKey(character, left, right, amount);
        break;
      }
    }
    out.characters.push(character);
  }

  return out;
}

function applyKey(character, left, right, amount) {
  const expressionFrom = left.expression || 'neutral';
  const expressionTo = right.expression || expressionFrom;
  const poseFrom = left.pose || 'standing_neutral';
  const poseTo = right.pose || poseFrom;

  character.expression = amount < 0.5 ? expressionFrom : expressionTo;
  character.expressionNumbers = mixExpressions(expressionFrom, expressionTo, amount);
  character.pose = amount < 0.5 ? poseFrom : poseTo;
  character.poseNumbers = blendPoses(poseFrom, poseTo, amount);
  // The renderer blends the two body states with these three values, so a
  // change of state is a movement, not a cut.
  character.fromPose = poseFrom;
  character.toPose = poseTo;
  character.mix = Math.max(0, Math.min(1, Number(amount) || 0));

  const xFrom = left.x === null ? 180 : left.x;
  const yFrom = left.y === null ? 400 : left.y;
  const xTo = right.x === null ? xFrom : right.x;
  const yTo = right.y === null ? yFrom : right.y;
  character.x = mix(xFrom, xTo, amount) + character.poseNumbers.dx;
  character.y = mix(yFrom, yTo, amount) + character.poseNumbers.dy;
}

// The pose for the renderer: the animation pose plus the expression on top.
export function drawStateAt(scene, time, options = {}) {
  const state = stateAt(scene, time);
  const mouth = options.mouth === undefined ? 0 : options.mouth;
  return {
    ...state,
    characters: state.characters.map((character) => ({
      ...character,
      draw: {
        ...character.poseNumbers,
        browTilt: character.expressionNumbers.browTilt,
        browLift: character.expressionNumbers.browLift,
        eyeOpen: character.expressionNumbers.eyeOpen,
        mouthCurve: character.expressionNumbers.mouthCurve,
        blush: character.expressionNumbers.blush,
        tears: character.expressionNumbers.tears,
        mouth: Math.max(mouth, character.expressionNumbers.mouthOpen),
        expression: character.expression,
      },
    })),
  };
}

// Adds a keyframe to a scene copy, keeping the order. Pure.
export function addKeyframe(scene, keyframe) {
  const key = normaliseKeyframe(keyframe);
  const existing = (scene && scene.keyframes ? scene.keyframes : []).filter((entry) => !(
    entry.characterId === key.characterId && Math.abs(Number(entry.t) - key.t) < 0.001));
  return { ...scene, keyframes: sortKeys([...existing, key]) };
}

export function removeKeyframe(scene, characterId, time) {
  return {
    ...scene,
    keyframes: (scene && scene.keyframes ? scene.keyframes : [])
      .filter((entry) => !(entry.characterId === characterId && Math.abs(Number(entry.t) - time) < 0.001)),
  };
}

// What a scene can show, in plain words.
export function sceneLimitations(scene) {
  const lines = [];
  const keys = sortKeys(scene && scene.keyframes);
  if (!keys.length) lines.push('no keyframes yet, so everyone holds a neutral pose');
  for (const id of (scene && scene.characters) || []) {
    if (!keys.some((key) => key.characterId === id)) lines.push(id + ' has no keyframes');
  }
  for (const key of keys) {
    if (!getPose(key.pose).limitations.length) continue;
    for (const line of getPose(key.pose).limitations) {
      if (!lines.includes(line)) lines.push(line);
    }
  }
  return lines;
}
