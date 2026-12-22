// director.js - turn a screenplay into a finished storyboard without asking
// the user to configure anything. Pure: no DOM, no randomness.
//
// It makes plain creative choices: an emotion picks an expression, an action
// picks a pose, a place and time pick a background, the emotion picks a camera
// shot. Everything it cannot know is left at a sensible default and reported.

import { blankStoryboard, blankScene, renumber } from './storyboard-system.js';
import { presetFor, isPreset, getPreset } from './background-system.js';
import { isPose } from './pose-system.js';
import { EXPRESSIONS } from './expression-system.js';
import { getShot } from './camera-system.js';

// The feelings the story parser can find, and the face for each.
const EMOTION_TO_EXPRESSION = {
  angry: 'angry', sad: 'sad', happy: 'happy', scared: 'afraid', tense: 'worried',
  surprised: 'surprised', thinking: 'thinking', crying: 'crying', laughing: 'laughing',
  shy: 'shy', disgusted: 'disgusted', determined: 'determined',
};

// A story word for a feeling, straight to an expression.
const WORD_TO_EXPRESSION = {
  gussa: 'angry', angry: 'angry', naraz: 'angry',
  dukh: 'sad', sad: 'sad', udaas: 'sad', crying: 'crying', rona: 'crying',
  khushi: 'happy', happy: 'happy', smile: 'smiling', muskurana: 'smiling',
  dar: 'afraid', scared: 'afraid', fear: 'afraid',
  tension: 'worried', tense: 'worried', worried: 'worried', pareshan: 'worried',
  hairan: 'surprised', surprised: 'surprised', shocked: 'shocked',
  soch: 'thinking', thinking: 'thinking',
  hansi: 'laughing', laughing: 'laughing',
  sharm: 'shy', shy: 'shy', romance: 'shy', pyaar: 'shy',
  disgust: 'disgusted', determined: 'determined',
};

const ACTION_TO_POSE = {
  standing: 'standing_neutral', sitting: 'sitting', walking: 'walking',
  running: 'running', looking: 'looking_right', talking: 'standing_neutral',
  listening: 'standing_neutral',
};

// The camera for a feeling: quiet scenes wide, strong feelings close.
const EMOTION_TO_SHOT = {
  angry: 'closeUp', sad: 'closeUp', crying: 'closeUp', happy: 'medium',
  scared: 'medium', tense: 'closeUp', surprised: 'medium', thinking: 'medium',
  laughing: 'medium', shy: 'closeUp', disgusted: 'closeUp', determined: 'medium',
};

export function expressionFor(scene) {
  const found = (scene && scene.expressions ? scene.expressions : [])
    .map((entry) => EMOTION_TO_EXPRESSION[entry.emotion])
    .filter(Boolean);
  if (found.length) return found[0];

  // Fall back to a feeling word anywhere in the scene text.
  const text = String((scene && scene.sentencesText) || '').toLowerCase();
  for (const [word, expression] of Object.entries(WORD_TO_EXPRESSION)) {
    if (text.includes(word)) return expression;
  }
  return 'neutral';
}

export function poseFor(scene) {
  const actions = (scene && scene.actions) || [];
  for (const action of actions) {
    const pose = ACTION_TO_POSE[action];
    if (pose && isPose(pose)) return pose;
  }
  return 'standing_neutral';
}

export function shotFor(scene, index, total) {
  if (index === 0) return 'wide';
  const expression = expressionFor(scene);
  return EMOTION_TO_SHOT[expression] || (index === total - 1 ? 'medium' : 'medium');
}

export function backgroundFor(scene) {
  if (scene && isPreset(scene.backgroundId)) return scene.backgroundId;
  return presetFor(scene && scene.location, scene && scene.timeOfDay);
}

// Dialogue timing: lines are spread across the scene, one after another.
export function timeDialogue(lines, duration) {
  const list = (lines || []).filter((line) => String(line.text || '').trim());
  if (!list.length) return [];
  const words = list.reduce((total, line) => total + String(line.text).split(/\s+/).length, 0);
  const gap = Math.max(0.4, (duration - 0.6) / Math.max(1, words));
  let cursor = 0.3;
  return list.map((line) => {
    const spoken = String(line.text).split(/\s+/).length * gap;
    const entry = {
      character: line.character || null,
      text: String(line.text),
      start: Math.round(cursor * 10) / 10,
      duration: Math.round(Math.max(0.8, spoken) * 10) / 10,
    };
    cursor += entry.duration + 0.2;
    return entry;
  });
}

// One scene description can contain several beats: an entrance, a line, a
// reaction, a camera change. Each beat gets its own time, face and pose.
export function beatsFor(scene) {
  const duration = Math.max(2, Math.min(40, Number(scene && scene.duration) || 4));
  const cast = (scene && scene.characters) || [];
  const base = expressionFor(scene);
  const pose = poseFor(scene);
  const beats = [];

  // The opening beat: whoever is on stage, in the scene's own pose.
  beats.push({ t: 0, characterId: cast[0] || '', expression: base, pose, camera: 'wide', kind: 'open' });

  // One beat per line of dialogue, at the moment it is spoken.
  const lines = (scene && scene.dialogue) || [];
  lines.forEach((line, index) => {
    const start = Math.max(0, Math.min(duration - 0.4, Number(line.start) || 0));
    const speaker = line.character || cast[0] || '';
    if (!speaker) return;
    beats.push({
      t: Math.round(start * 10) / 10,
      characterId: speaker,
      expression: base === 'neutral' ? 'neutral' : base,
      pose: 'standing_neutral',
      camera: index === lines.length - 1 ? 'closeUp' : 'medium',
      kind: 'line',
    });
  });

  // A closing beat, so the scene does not end on a frozen frame.
  const last = beats[beats.length - 1];
  if (duration - last.t > 1) {
    beats.push({
      t: Math.round((duration - 0.5) * 10) / 10,
      characterId: last.characterId,
      expression: base,
      pose,
      camera: 'medium',
      kind: 'close',
    });
  }

  // One beat per person, in order, with no duplicates at the same moment.
  const seen = new Set();
  return beats
    .filter((beat) => {
      const key = beat.t + ':' + beat.characterId;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.t - b.t);
}

// The whole storyboard, directed.
export function direct(screenplay, registry, options = {}) {
  const scenes = (screenplay && screenplay.scenes ? screenplay.scenes : []);
  const warnings = [];
  const directed = [];

  scenes.forEach((scene, index) => {
    const total = scenes.length;
    const expression = expressionFor(scene);
    const pose = poseFor(scene);
    const backgroundId = backgroundFor(scene);
    const shot = shotFor(scene, index, total);
    // Keep the length the story asked for: a single scene may run to 40 s.
    const duration = Math.max(2, Math.min(40, Number(scene.duration) || 4));

    const cast = (scene.characters || []).filter((id) => !registry || !registry.list || registry.has(id));
    if ((scene.characters || []).length !== cast.length) {
      warnings.push('Scene ' + (index + 1) + ' mentions a character with no design, who was left out.');
    }
    if (!cast.length) warnings.push('Scene ' + (index + 1) + ' has nobody in it.');

    // The keyframes and camera keys are built from the scene's beats, below,
    // once the dialogue has been timed.
    const keyframes = [];
    const cameraKeys = [];

    // A line's speaker may still be the screenplay's own id; map it to the
    // design if the bridge gave us a mapping, otherwise the first person in
    // the scene speaks it.
    const mappings = options.mappings || {};
    const spoken = (scene.dialogue || []).map((line) => {
      const wanted = line.character ? (mappings[line.character] || line.character) : null;
      if (wanted && cast.includes(wanted)) return { ...line, character: wanted };
      if (wanted && !cast.includes(wanted)) {
        warnings.push('A line in scene ' + (index + 1) + ' was given to someone not in the scene, so it is spoken by ' + (cast[0] || 'nobody') + '.');
      }
      return { ...line, character: cast[0] || null };
    });
    const dialogue = timeDialogue(spoken, duration);

    // The beats are the timeline: an opening beat, one per line, a close-up on
    // the last line and a closing beat. Every beat becomes a character key and
    // a camera key, so a scene with several lines is never one frozen pose.
    const beats = beatsFor({
      characters: cast,
      duration,
      dialogue,
      expressions: scene.expressions || [],
      sentencesText: scene.sentencesText || '',
      actions: scene.actions || [],
    });

    const seenKeys = new Set();
    for (const beat of beats) {
      const time = Math.max(0, Math.min(duration, Number(beat.t) || 0));
      for (const id of cast) {
        const stamp = id + ':' + time;
        if (seenKeys.has(stamp)) continue;
        seenKeys.add(stamp);
        keyframes.push({
          t: time,
          characterId: id,
          expression: beat.characterId === id ? beat.expression : expression,
          pose: beat.characterId === id ? beat.pose : pose,
          transition: 0.4,
        });
      }
    }
    if (!keyframes.length) {
      keyframes.push({ t: 0, characterId: cast[0] || '', expression, pose, transition: 0.4 });
    }

    const seenCamera = new Set();
    for (const beat of beats) {
      const time = Math.max(0, Math.min(duration, Number(beat.t) || 0));
      if (seenCamera.has(time)) continue;
      seenCamera.add(time);
      cameraKeys.push({
        t: time,
        x: 0.5,
        y: 0.45,
        zoom: getShot(beat.camera || shot).zoom,
        mode: 'static',
        shot: beat.camera || shot,
        target: beat.characterId || cast[0] || null,
        transition: 0.6,
      });
    }
    // A scene with nobody in it keeps a single camera key, as it always had.
    if (!cast.length) cameraKeys.length = 0;
    if (!cameraKeys.length) {
      cameraKeys.push({
        t: 0, x: 0.5, y: 0.45, zoom: getShot(shot).zoom, mode: 'static',
        shot, target: cast[0] || null, transition: 0.5,
      });
    }

    directed.push(blankScene({
      number: index + 1,
      title: scene.title || (scene.location ? scene.location.charAt(0).toUpperCase() + scene.location.slice(1) : 'Scene ' + (index + 1)),
      description: scene.sentencesText || scene.background || '',
      dialogue,
      characters: cast,
      location: scene.location || 'village',
      timeOfDay: scene.timeOfDay || 'day',
      weather: scene.weather || 'clear',
      backgroundId,
      backgroundDescription: scene.background || getPreset(backgroundId).name,
      keyframes,
      cameraKeys,
      cameraShot: shot,
      duration,
      transition: index === 0 ? 'fade' : (index === total - 1 ? 'fade' : 'cut'),
      assumptions: [],
    }));
  });

  const board = renumber(blankStoryboard({
    title: (screenplay && screenplay.title) || (options.title || 'Untitled story'),
    description: (screenplay && screenplay.original) || '',
    scenes: directed,
    characterIds: registry && registry.list ? registry.list().map((character) => character.id) : [],
    mappings: options.mappings || {},
  }));

  if (!directed.length) warnings.push('There were no scenes to direct.');

  return { ok: true, warnings, storyboard: board };
}

// What the director decided, in plain words, for the page to show.
export function describeDirection(storyboard) {
  const lines = [];
  for (const scene of storyboard.scenes) {
    const face = (scene.keyframes[0] || {}).expression || 'neutral';
    const pose = (scene.keyframes[0] || {}).pose || 'standing_neutral';
    lines.push('Scene ' + scene.number + ': ' + getPreset(scene.backgroundId).name
      + ', ' + face + ', ' + pose.replace(/_/g, ' ') + ', ' + getShot(scene.cameraShot).name.toLowerCase()
      + ', ' + scene.duration + ' s' + (scene.dialogue.length ? ', ' + scene.dialogue.length + ' line(s)' : ''));
  }
  return lines;
}
