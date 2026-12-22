// camera-system.js - where the camera is at any time. Pure and deterministic.
// Position is in 0..1 of the frame, zoom 1 = the whole frame.

import { ease } from '../ai/easing.js';

export const CAMERA_MODES = ['static', 'panLeft', 'panRight', 'panUp', 'panDown', 'zoomIn', 'zoomOut',
  'zoomToCharacter', 'zoomToLocation', 'follow', 'shake', 'reset'];

export const SHOTS = [
  { id: 'extremeWide', name: 'Extreme wide establishing', zoom: 1, focus: 'location' },
  { id: 'wide', name: 'Wide establishing', zoom: 1, focus: 'location' },
  { id: 'full', name: 'Full body', zoom: 1.25, focus: 'character' },
  { id: 'medium', name: 'Medium', zoom: 1.6, focus: 'character' },
  { id: 'mediumCloseUp', name: 'Medium close-up', zoom: 1.9, focus: 'face' },
  { id: 'closeUp', name: 'Close-up', zoom: 2.2, focus: 'face' },
  { id: 'extremeCloseUp', name: 'Extreme close-up', zoom: 3.0, focus: 'face' },
  { id: 'overShoulder', name: 'Over the shoulder', zoom: 2.1, focus: 'shoulder', limitation: 'needs a shoulder to frame, which the renderer has no separate part for' },
  { id: 'twoCharacter', name: 'Two characters', zoom: 1.3, focus: 'pair' },
  { id: 'characterFocus', name: 'Character focused', zoom: 2.0, focus: 'character' },
  { id: 'environment', name: 'Environment focused', zoom: 1, focus: 'location' },
  { id: 'staticDialogue', name: 'Static dialogue', zoom: 1.7, focus: 'character' },
];

const SHOT_BY_ID = new Map(SHOTS.map((shot) => [shot.id, shot]));

export function shotIds() {
  return SHOTS.map((shot) => shot.id);
}

export function getShot(id) {
  return SHOT_BY_ID.get(String(id || '')) || SHOT_BY_ID.get('wide');
}

export function shotLimitations(id) {
  const shot = getShot(id);
  return shot.limitation ? [shot.limitation] : [];
}

// The camera at one moment. keys: [{ t, x, y, zoom, mode, shot, target, transition }]
export function cameraAt(keys, time, options = {}) {
  const list = (keys || [])
    .filter((key) => key && Number.isFinite(Number(key.t)))
    .map((key) => ({
      t: Math.max(0, Number(key.t)),
      x: clamp01(key.x, 0.5),
      y: clamp01(key.y, 0.5),
      zoom: clampZoom(key.zoom),
      mode: CAMERA_MODES.includes(key.mode) ? key.mode : 'static',
      shot: getShot(key.shot).id,
      target: key.target || null,
      transition: Number.isFinite(Number(key.transition)) ? Math.max(0, Number(key.transition)) : 0.5,
    }))
    .sort((a, b) => a.t - b.t);

  const at = Math.max(0, Number(time) || 0);
  if (!list.length) return { x: 0.5, y: 0.5, zoom: 1, mode: 'static', shot: 'wide', target: null, shake: 0 };
  if (at <= list[0].t) return freeze(list[0], at);
  const last = list[list.length - 1];
  if (at >= last.t) return freeze(last, at);

  for (let index = 1; index < list.length; index++) {
    const right = list[index];
    if (at <= right.t) {
      const left = list[index - 1];
      const span = right.t - left.t;
      const through = span <= 0 ? 1 : (at - left.t) / span;
      const window = span <= 0 ? 1 : Math.min(1, right.transition / span);
      const amount = window <= 0 ? 1 : ease('easeInOut', Math.min(1, through / window));
      return {
        x: left.x + (right.x - left.x) * amount,
        y: left.y + (right.y - left.y) * amount,
        zoom: left.zoom + (right.zoom - left.zoom) * amount,
        mode: right.mode,
        shot: right.shot,
        target: right.target,
        shake: right.mode === 'shake' ? shakeAt(at) : 0,
      };
    }
  }
  return freeze(last, at);
}

function freeze(key, time) {
  return {
    x: key.x,
    y: key.y,
    zoom: key.zoom,
    mode: key.mode,
    shot: key.shot,
    target: key.target,
    shake: key.mode === 'shake' ? shakeAt(time) : 0,
  };
}

// A small deterministic wobble, from the time only.
function shakeAt(time) {
  return Math.sin(time * 21.7) * 0.6 + Math.sin(time * 13.3) * 0.4;
}

function clamp01(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(0, Math.min(1, number));
}

function clampZoom(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.max(0.5, Math.min(4, number));
}

// A keyframe built from a shot, pointed at a character on the stage.
export function keyForShot(shotId, time, character) {
  const shot = getShot(shotId);
  return {
    t: Math.max(0, Number(time) || 0),
    x: character && Number.isFinite(Number(character.x)) ? Number(character.x) / 360 : 0.5,
    y: shot.focus === 'face' ? 0.35 : shot.focus === 'character' ? 0.45 : 0.5,
    zoom: shot.zoom,
    mode: 'static',
    shot: shot.id,
    target: character ? character.id : null,
    transition: 0.5,
  };
}

// The canvas transform for a camera state, as plain numbers.
export function cameraTransform(camera, width, height) {
  // Never zoom out past the frame: the background would not cover the edges.
  const zoom = Math.max(1, camera && camera.zoom ? camera.zoom : 1);
  const shakeX = camera && camera.shake ? camera.shake : 0;
  return {
    scale: zoom,
    translateX: width / 2 - (camera && camera.x !== undefined ? camera.x : 0.5) * width * zoom + shakeX,
    translateY: height / 2 - (camera && camera.y !== undefined ? camera.y : 0.5) * height * zoom,
  };
}
