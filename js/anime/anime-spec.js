// anime-spec.js - the pasted "anime code" that ChatGPT can produce.
// It is data only: JSON is parsed, never executed, and every field is checked.

export const SPEC_VERSION = 1;

export const SPEC_DOC = {
  version: 1,
  title: 'The village road',
  style: 'classic TV anime',
  characters: [
    { id: 'CHAR_001', name: 'Ravi', hair: 'short black', eyes: 'dark brown', clothing: 'blue shirt' },
  ],
  scenes: [
    {
      title: 'The argument',
      location: 'village', timeOfDay: 'evening', weather: 'clear',
      duration: 5, transition: 'cut',
      characters: ['CHAR_001'],
      expression: 'angry', pose: 'leaning_forward', camera: 'closeUp', background: 'village_sunset',
      dialogue: [{ character: 'CHAR_001', text: 'You never listen.', start: 0.5 }],
    },
  ],
};

const SCENE_FIELDS = ['title', 'location', 'timeOfDay', 'weather', 'duration', 'transition',
  'characters', 'expression', 'pose', 'camera', 'background', 'dialogue', 'description'];

// Reads pasted text: either the whole specification or just its JSON body.
export function parseSpecText(text) {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, errors: ['The anime code is empty.'], spec: null };

  // Allow a fenced code block, which is how ChatGPT usually answers.
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1].trim() : raw;

  let data;
  try {
    data = JSON.parse(body);
  } catch (err) {
    return {
      ok: false,
      errors: ['That is not valid JSON. Paste the code exactly as it was given to you.'],
      spec: null,
    };
  }
  return validateSpec(data);
}

export function validateSpec(data) {
  const errors = [];
  const warnings = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['The anime code must be one JSON object.'], warnings, spec: null };
  }
  if (data.version !== undefined && Number(data.version) > SPEC_VERSION) {
    warnings.push('This code was made for a newer version, so some parts may be ignored.');
  }
  if (!Array.isArray(data.scenes) || !data.scenes.length) {
    errors.push('There are no scenes in the anime code.');
  }
  if (data.characters !== undefined && !Array.isArray(data.characters)) {
    errors.push('characters must be a list.');
  }

  const characters = [];
  const ids = new Set();
  for (const entry of data.characters || []) {
    if (!entry || typeof entry !== 'object') {
      errors.push('A character in the code is not an object.');
      continue;
    }
    const id = String(entry.id || '').trim().toUpperCase();
    const name = String(entry.name || '').trim();
    if (!id) errors.push('A character has no id.');
    if (!name) errors.push('The character ' + (id || '(no id)') + ' has no name.');
    if (id && ids.has(id)) errors.push('The character id ' + id + ' is used twice.');
    if (id) ids.add(id);
    characters.push({
      id: id || 'CHAR_' + (characters.length + 1).toString().padStart(3, '0'),
      name,
      hairStyle: entry.hair !== undefined ? String(entry.hair) : '',
      eyeShape: entry.eyes !== undefined ? String(entry.eyes) : '',
      clothing: entry.clothing !== undefined ? String(entry.clothing) : '',
      age: entry.age !== undefined ? String(entry.age) : '',
      gender: entry.gender !== undefined ? String(entry.gender) : '',
      personality: entry.personality !== undefined ? String(entry.personality) : '',
      voice: entry.voice !== undefined ? String(entry.voice) : '',
      extras: entry.extras && typeof entry.extras === 'object' ? entry.extras : {},
    });
  }

  const scenes = [];
  (data.scenes || []).forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      errors.push('Scene ' + (index + 1) + ' is not an object.');
      return;
    }
    const scene = {
      title: String(entry.title || 'Scene ' + (index + 1)),
      description: String(entry.description || ''),
      location: String(entry.location || 'village'),
      timeOfDay: String(entry.timeOfDay || 'day'),
      weather: String(entry.weather || 'clear'),
      duration: Number(entry.duration) > 0 ? Math.min(120, Number(entry.duration)) : 4,
      transition: entry.transition === 'fade' ? 'fade' : 'cut',
      characters: Array.isArray(entry.characters) ? entry.characters.map((id) => String(id).toUpperCase()) : [],
      expression: entry.expression ? String(entry.expression).toLowerCase() : null,
      pose: entry.pose ? String(entry.pose).toLowerCase() : null,
      camera: entry.camera ? String(entry.camera) : null,
      background: entry.background ? String(entry.background) : null,
      dialogue: [],
    };

    // Anything we do not use is kept, never silently dropped.
    const extra = {};
    for (const [key, value] of Object.entries(entry)) {
      if (!SCENE_FIELDS.includes(key)) extra[key] = value;
    }
    if (Object.keys(extra).length) {
      scene.extras = extra;
      warnings.push('Scene ' + (index + 1) + ' has fields the renderer does not use, kept as notes.');
    }

    for (const id of scene.characters) {
      if (characters.length && !characters.some((character) => character.id === id)) {
        errors.push('Scene ' + (index + 1) + ' uses ' + id + ', which is not in the character list.');
      }
    }

    for (const line of Array.isArray(entry.dialogue) ? entry.dialogue : []) {
      const text = String((line && line.text) || '').trim();
      if (!text) continue;
      const speaker = line.character ? String(line.character).toUpperCase() : (scene.characters[0] || null);
      if (speaker && !scene.characters.includes(speaker)) {
        errors.push('Scene ' + (index + 1) + ' has a line from ' + speaker + ', who is not in the scene.');
      }
      scene.dialogue.push({
        character: speaker,
        text,
        start: Number(line.start) >= 0 ? Number(line.start) : 0,
        duration: Number(line.duration) > 0 ? Number(line.duration) : 2,
      });
    }

    scenes.push(scene);
  });

  const spec = {
    version: Number(data.version) || SPEC_VERSION,
    title: String(data.title || 'Untitled story'),
    style: String(data.style || 'classic TV anime'),
    characters,
    scenes,
  };

  return { ok: errors.length === 0, errors, warnings, spec };
}

// The screenplay shape the director already understands, from a spec.
export function specToScreenplay(spec) {
  return {
    version: 1,
    title: spec.title,
    original: spec.title,
    language: 'spec',
    characters: spec.characters.map((character, index) => ({
      id: 'c' + (index + 1),
      name: character.name,
      description: character.hairStyle,
      appearances: [],
    })),
    scenes: spec.scenes.map((scene, index) => ({
      id: 's' + (index + 1),
      number: index + 1,
      title: scene.title,
      sentencesText: scene.description || scene.title,
      background: scene.background || '',
      location: scene.location,
      timeOfDay: scene.timeOfDay,
      weather: scene.weather,
      duration: scene.duration,
      transition: scene.transition,
      backgroundId: scene.background || undefined,
      characters: scene.characters.slice(),
      actions: [],
      expressions: scene.expression ? [{ character: scene.characters[0] || null, emotion: scene.expression }] : [],
      dialogue: scene.dialogue.map((line) => ({ character: line.character, text: line.text })),
      camera: scene.camera || 'medium',
      lighting: 'day',
      sound: [],
      notes: [],
    })),
    stats: {
      sentences: spec.scenes.length,
      scenes: spec.scenes.length,
      characters: spec.characters.length,
      dialogueLines: spec.scenes.reduce((total, scene) => total + scene.dialogue.length, 0),
      seconds: spec.scenes.reduce((total, scene) => total + scene.duration, 0),
    },
    notes: [],
  };
}
