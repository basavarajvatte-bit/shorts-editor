// storyboard-system.js - the whole story as ordered scenes, and the clock that
// maps project time to a scene and a scene-local time. Pure: no DOM, no storage.

import { getPreset, presetFor, isPreset } from './background-system.js';
import { getShot } from './camera-system.js';
import { EXPRESSIONS } from './expression-system.js';
import { isPose } from './pose-system.js';

export const STORYBOARD_VERSION = 1;
export const TRANSITIONS = ['cut', 'fade'];
export const DEFAULT_DURATION = 4;

let counter = 0;

// A stable, readable id. It never changes when scenes move.
export function newSceneId(existing = []) {
  let id;
  do {
    counter++;
    id = 'SC_' + String(counter).padStart(3, '0') + '_' + (Date.now() % 100000);
  } while (existing.includes(id));
  return id;
}

export function blankScene(overrides = {}) {
  return {
    id: overrides.id || newSceneId(),
    number: overrides.number || 1,
    title: overrides.title || 'Scene',
    description: overrides.description || '',
    dialogue: overrides.dialogue || [],
    characters: overrides.characters || [],
    location: overrides.location || 'village',
    timeOfDay: overrides.timeOfDay || 'day',
    weather: overrides.weather || 'clear',
    backgroundId: overrides.backgroundId || 'village_day',
    backgroundDescription: overrides.backgroundDescription || '',
    hiddenLayers: overrides.hiddenLayers || [],
    cameraKeys: overrides.cameraKeys || [],
    cameraShot: overrides.cameraShot || 'wide',
    keyframes: overrides.keyframes || [],
    duration: Number(overrides.duration) > 0 ? Number(overrides.duration) : DEFAULT_DURATION,
    transition: TRANSITIONS.includes(overrides.transition) ? overrides.transition : 'cut',
    audio: overrides.audio || null,
    assumptions: overrides.assumptions || [],
  };
}

export function blankStoryboard(overrides = {}) {
  return {
    version: STORYBOARD_VERSION,
    id: overrides.id || 'P_' + (Date.now() % 1000000),
    title: overrides.title || 'Untitled story',
    description: overrides.description || '',
    createdAt: overrides.createdAt || Date.now(),
    updatedAt: overrides.updatedAt || Date.now(),
    scenes: overrides.scenes || [],
    characterIds: overrides.characterIds || [],
    mappings: overrides.mappings || {},
    settings: overrides.settings || { fps: 30, aspect: '9:16' },
  };
}

// --- story to storyboard ------------------------------------------------

export function fromScreenplay(screenplay, options = {}) {
  const scenes = [];
  const warnings = [];

  (screenplay && screenplay.scenes ? screenplay.scenes : []).forEach((scene, index) => {
    const backgroundId = isPreset(scene.backgroundId)
      ? scene.backgroundId
      : presetFor(scene.location, scene.timeOfDay);
    const assumptions = [];
    if (!scene.title) assumptions.push('no title, so the place is used');
    if (!(scene.characters || []).length) assumptions.push('nobody is in this scene');

    scenes.push(blankScene({
      number: index + 1,
      title: scene.title || (scene.location ? scene.location.charAt(0).toUpperCase() + scene.location.slice(1) : 'Scene ' + (index + 1)),
      description: scene.sentencesText || scene.background || '',
      dialogue: (scene.dialogue || []).map((line) => ({
        character: line.character || null,
        text: line.text || '',
        start: 0,
        duration: Math.max(1, Math.round((String(line.text || '').split(/\s+/).length / 2.5) * 10) / 10),
      })),
      characters: (scene.characters || []).slice(),
      location: scene.location || 'village',
      timeOfDay: scene.timeOfDay || 'day',
      weather: scene.weather || 'clear',
      backgroundId,
      backgroundDescription: scene.background || '',
      keyframes: (scene.keyframes || []).slice(),
      cameraKeys: (scene.cameraKeys || []).slice(),
      duration: Number(scene.duration) > 0 ? Number(scene.duration) : DEFAULT_DURATION,
      transition: index === 0 ? 'fade' : (scene.transition === 'fade' ? 'fade' : 'cut'),
      assumptions,
    }));
  });

  if (!scenes.length) warnings.push('The story had no scenes, so an empty storyboard was made.');
  return {
    ok: true,
    warnings,
    storyboard: blankStoryboard({
      title: (screenplay && screenplay.title) || 'Untitled story',
      description: (screenplay && screenplay.original) || '',
      scenes,
      characterIds: ((screenplay && screenplay.characters) || []).map((character) => character.id),
    }),
  };
}

// --- scene management ---------------------------------------------------

export function renumber(storyboard) {
  return {
    ...storyboard,
    scenes: storyboard.scenes.map((scene, index) => ({ ...scene, number: index + 1 })),
    updatedAt: Date.now(),
  };
}

export function addScene(storyboard, scene = {}) {
  const ids = storyboard.scenes.map((entry) => entry.id);
  const added = blankScene({ ...scene, id: scene.id && !ids.includes(scene.id) ? scene.id : newSceneId(ids) });
  return renumber({ ...storyboard, scenes: [...storyboard.scenes, added] });
}

export function deleteScene(storyboard, id) {
  const scenes = storyboard.scenes.filter((scene) => scene.id !== id);
  return renumber({ ...storyboard, scenes });
}

export function duplicateScene(storyboard, id) {
  const index = storyboard.scenes.findIndex((scene) => scene.id === id);
  if (index < 0) return storyboard;
  const ids = storyboard.scenes.map((scene) => scene.id);
  const copy = {
    ...JSON.parse(JSON.stringify(storyboard.scenes[index])),
    id: newSceneId(ids),
    title: storyboard.scenes[index].title + ' (copy)',
    number: index + 2,
  };
  const scenes = [...storyboard.scenes];
  scenes.splice(index + 1, 0, copy);
  return renumber({ ...storyboard, scenes });
}

export function moveScene(storyboard, id, direction) {
  const index = storyboard.scenes.findIndex((scene) => scene.id === id);
  const target = index + (direction === 'up' ? -1 : 1);
  if (index < 0 || target < 0 || target >= storyboard.scenes.length) return storyboard;
  const scenes = [...storyboard.scenes];
  const [moved] = scenes.splice(index, 1);
  scenes.splice(target, 0, moved);
  return renumber({ ...storyboard, scenes });
}

export function updateScene(storyboard, id, changes) {
  const scenes = storyboard.scenes.map((scene) => (scene.id === id ? { ...scene, ...changes } : scene));
  return renumber({ ...storyboard, scenes });
}

export function renameScene(storyboard, id, title) {
  return updateScene(storyboard, id, { title: String(title || 'Scene') });
}

// Changing the duration never deletes animation data; it reports what no longer
// fits so the user can fix it.
export function setDuration(storyboard, id, seconds) {
  const raw = Number(seconds);
  // Zero is a real answer from a slider, so it becomes the shortest scene
  // rather than the default; rubbish becomes the default.
  const duration = Number.isFinite(raw) ? Math.max(0.5, Math.min(120, raw)) : DEFAULT_DURATION;
  const scene = storyboard.scenes.find((entry) => entry.id === id);
  const warnings = [];
  if (scene) {
    const lateKeys = (scene.keyframes || []).filter((key) => Number(key.t) > duration);
    const lateCamera = (scene.cameraKeys || []).filter((key) => Number(key.t) > duration);
    if (lateKeys.length) warnings.push(lateKeys.length + ' animation keyframe(s) are after the new end of the scene.');
    if (lateCamera.length) warnings.push(lateCamera.length + ' camera keyframe(s) are after the new end of the scene.');
  }
  return { ok: true, warnings, storyboard: updateScene(storyboard, id, { duration }) };
}

export function setTransition(storyboard, id, transition) {
  const value = TRANSITIONS.includes(transition) ? transition : 'cut';
  return updateScene(storyboard, id, { transition: value });
}

// --- dialogue -----------------------------------------------------------

export function addDialogue(storyboard, sceneId, line = {}) {
  const scene = storyboard.scenes.find((entry) => entry.id === sceneId);
  if (!scene) return { ok: false, errors: ['There is no scene ' + sceneId + '.'], storyboard };
  const speaker = line.character || scene.characters[0] || null;
  if (speaker && !scene.characters.includes(speaker)) {
    return { ok: false, errors: ['The speaker ' + speaker + ' is not in this scene.'], storyboard };
  }
  const added = {
    character: speaker,
    text: String(line.text || ''),
    start: Number(line.start) || 0,
    duration: Number(line.duration) > 0 ? Number(line.duration) : 2,
  };
  return {
    ok: true,
    errors: [],
    storyboard: updateScene(storyboard, sceneId, { dialogue: [...scene.dialogue, added] }),
  };
}

export function removeDialogue(storyboard, sceneId, index) {
  const scene = storyboard.scenes.find((entry) => entry.id === sceneId);
  if (!scene) return storyboard;
  return updateScene(storyboard, sceneId, { dialogue: scene.dialogue.filter((_, position) => position !== index) });
}

export function updateDialogue(storyboard, sceneId, index, changes) {
  const scene = storyboard.scenes.find((entry) => entry.id === sceneId);
  if (!scene) return { ok: false, errors: ['There is no scene ' + sceneId + '.'], storyboard };
  const line = scene.dialogue[index];
  if (!line) return { ok: false, errors: ['There is no line ' + index + '.'], storyboard };
  if (changes.character && !scene.characters.includes(changes.character)) {
    return { ok: false, errors: ['The speaker ' + changes.character + ' is not in this scene.'], storyboard };
  }
  const dialogue = scene.dialogue.map((entry, position) => (position === index ? { ...entry, ...changes } : entry));
  return { ok: true, errors: [], storyboard: updateScene(storyboard, sceneId, { dialogue }) };
}

// --- timing -------------------------------------------------------------

// When each scene starts, in seconds from the beginning of the story.
export function sceneStarts(storyboard) {
  const starts = [];
  let total = 0;
  for (const scene of storyboard.scenes) {
    starts.push(total);
    total += Math.max(0.5, Number(scene.duration) || DEFAULT_DURATION);
  }
  return starts;
}

export function totalDuration(storyboard) {
  return sceneStarts(storyboard).reduce((sum, start, index) => {
    const scene = storyboard.scenes[index];
    return Math.max(sum, start + Math.max(0.5, Number(scene.duration) || DEFAULT_DURATION));
  }, 0);
}

// Project time to a scene and a time inside it. Works forwards and backwards.
export function sceneAt(storyboard, globalTime) {
  const scenes = storyboard.scenes || [];
  if (!scenes.length) return null;
  const starts = sceneStarts(storyboard);
  const total = totalDuration(storyboard);
  const at = Math.max(0, Math.min(total - 1e-6, Number(globalTime) || 0));

  for (let index = scenes.length - 1; index >= 0; index--) {
    if (at >= starts[index]) {
      return {
        index,
        scene: scenes[index],
        local: at - starts[index],
        start: starts[index],
        total,
      };
    }
  }
  return { index: 0, scene: scenes[0], local: 0, start: 0, total };
}

// How dark the picture is at a moment, 0..1, for the fade transitions.
export function fadeAt(storyboard, globalTime) {
  const found = sceneAt(storyboard, globalTime);
  if (!found) return 0;
  const { scene, local } = found;
  const length = Math.max(0.5, Number(scene.duration) || DEFAULT_DURATION);
  const fade = Math.min(0.5, length * 0.25);
  if (scene.transition === 'fade') {
    if (local < fade) return 1 - local / fade;
    if (local > length - fade) return (local - (length - fade)) / fade;
  }
  return 0;
}

// --- validation ---------------------------------------------------------

export function validateStoryboard(storyboard, registry = null) {
  const errors = [];
  const warnings = [];
  if (!storyboard || typeof storyboard !== 'object') {
    return { ok: false, errors: ['There is no storyboard.'], warnings };
  }
  if (!Array.isArray(storyboard.scenes) || !storyboard.scenes.length) {
    errors.push('The storyboard has no scenes.');
  }

  const ids = new Set();
  const known = registry && registry.list ? new Set(registry.list().map((character) => character.id)) : null;

  (storyboard.scenes || []).forEach((scene, index) => {
    if (!scene.id) errors.push('Scene ' + (index + 1) + ' has no id.');
    if (ids.has(scene.id)) errors.push('Two scenes share the id ' + scene.id + '.');
    ids.add(scene.id);
    if (scene.number !== index + 1) warnings.push('Scene ' + scene.id + ' is out of order.');
    if (!(Number(scene.duration) >= 0.5)) errors.push('Scene ' + (index + 1) + ' has an invalid duration.');
    if (!isPreset(scene.backgroundId)) errors.push('Scene ' + (index + 1) + ' uses an unknown background.');
    if (!TRANSITIONS.includes(scene.transition)) errors.push('Scene ' + (index + 1) + ' has an unknown transition.');

    for (const id of scene.characters || []) {
      if (known && !known.has(id)) errors.push('Scene ' + (index + 1) + ' uses ' + id + ', which has no design.');
    }
    for (const line of scene.dialogue || []) {
      if (line.character && !(scene.characters || []).includes(line.character)) {
        errors.push('Scene ' + (index + 1) + ' has a line from ' + line.character + ', who is not in the scene.');
      }
      if (!String(line.text || '').trim()) warnings.push('Scene ' + (index + 1) + ' has an empty line of dialogue.');
    }
    for (const key of scene.keyframes || []) {
      if (!(Number(key.t) >= 0)) errors.push('Scene ' + (index + 1) + ' has a keyframe with a bad time.');
      if (Number(key.t) > Number(scene.duration)) warnings.push('Scene ' + (index + 1) + ' has a keyframe after its end.');
      if (key.expression && !EXPRESSIONS.includes(key.expression)) errors.push('Scene ' + (index + 1) + ' has an unknown expression.');
      if (key.pose && !isPose(key.pose)) errors.push('Scene ' + (index + 1) + ' has an unknown pose.');
    }
    for (const key of scene.cameraKeys || []) {
      if (!(Number(key.t) >= 0)) errors.push('Scene ' + (index + 1) + ' has a camera key with a bad time.');
      if (key.shot && !getShot(key.shot)) errors.push('Scene ' + (index + 1) + ' has an unknown camera shot.');
    }
  });

  return { ok: errors.length === 0, errors, warnings };
}

// What this storyboard cannot do yet, in plain words.
export function storyboardLimitations(storyboard) {
  const lines = [];
  const total = totalDuration(storyboard);
  if (total > 120) lines.push('the story is ' + Math.round(total) + ' s long, so exporting will take at least that long');
  if ((storyboard.scenes || []).some((scene) => scene.transition === 'fade')) {
    lines.push('fades are drawn as black at the scene edges; a true crossfade between two scenes is not drawn');
  }
  return lines;
}
