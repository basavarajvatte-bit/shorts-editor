// character-registry.js - the single source of truth for who is in the story.
// Pure: no DOM, no storage. The page decides where it is saved.

export const CHARACTER_FIELDS = [
  'id', 'name', 'age', 'gender', 'face', 'eyeShape', 'eyeColour', 'browShape',
  'hairStyle', 'hairColour', 'skinTone', 'bodyProportions', 'heightCategory',
  'clothing', 'footwear', 'accessories', 'defaultPose', 'personality', 'voice', 'reference', 'look',
  'aliases',
];

// What the prompt may say. Anything else is kept in extras, never thrown away.
export const PROMPT_KEYS = {
  CHARACTER_ID: 'id',
  NAME: 'name',
  AGE: 'age',
  GENDER: 'gender',
  APPEARANCE: 'face',
  FACE: 'face',
  EYES: 'eyeShape',
  HAIR: 'hairStyle',
  BODY: 'bodyProportions',
  CLOTHING: 'clothing',
  FOOTWEAR: 'footwear',
  ACCESSORIES: 'accessories',
  PERSONALITY: 'personality',
  DEFAULT_EXPRESSION: 'defaultExpression',
  DEFAULT_POSE: 'defaultPose',
  VOICE: 'voice',
  REFERENCE: 'reference',
};

function blank(id) {
  return {
    id,
    name: '',
    age: '',
    gender: '',
    face: '',
    eyeShape: '',
    eyeColour: '',
    browShape: '',
    hairStyle: '',
    hairColour: '',
    skinTone: '',
    bodyProportions: '',
    heightCategory: '',
    clothing: '',
    footwear: '',
    accessories: '',
    defaultPose: 'standing',
    defaultExpression: 'neutral',
    personality: '',
    voice: '',
    reference: '',
    // The drawing parts, when the character was designed rather than described.
    look: null,
    // Other spellings of the same person, for example "गब्बर सिंह".
    aliases: [],
    // Which fields were filled in by us rather than by the prompt.
    assumptions: [],
    extras: {},
  };
}

export function createRegistry() {
  const characters = new Map();

  function nextId() {
    let number = characters.size + 1;
    while (characters.has('CHAR_' + String(number).padStart(3, '0'))) number++;
    return 'CHAR_' + String(number).padStart(3, '0');
  }

  // Adds a character. A prompt may give an id; it must be unique.
  function add(spec = {}) {
    const errors = [];
    const wanted = String(spec.id || '').trim().toUpperCase();
    let id = wanted || nextId();

    if (wanted && characters.has(wanted)) {
      errors.push('The id ' + wanted + ' is already used by another character.');
    }
    if (!String(spec.name || '').trim()) {
      errors.push('A character needs a name.');
    }
    if (errors.length) return { ok: false, errors, character: null };

    const character = blank(id);
    for (const key of CHARACTER_FIELDS) {
      if (key === 'id' || key === 'look') continue;
      if (spec[key] !== undefined && spec[key] !== null && String(spec[key]).trim()) {
        character[key] = String(spec[key]).trim();
      }
    }
    if (spec.look && typeof spec.look === 'object') character.look = { ...spec.look };
    if (Array.isArray(spec.aliases)) character.aliases = spec.aliases.map(String);
    if (spec.extras && typeof spec.extras === 'object') character.extras = { ...spec.extras };
    if (Array.isArray(spec.assumptions)) character.assumptions = spec.assumptions.slice();

    // Anything the prompt left out is an assumption, and is marked as one.
    for (const key of ['hairStyle', 'hairColour', 'eyeColour', 'skinTone', 'clothing', 'defaultPose', 'defaultExpression']) {
      if (!character[key]) {
        character.assumptions.push(key + ' was not given, so a default is used.');
      }
    }
    if (!character.defaultPose) character.defaultPose = 'standing';
    if (!character.defaultExpression) character.defaultExpression = 'neutral';

    characters.set(id, character);
    return { ok: true, errors: [], character: { ...character } };
  }

  function update(id, changes = {}) {
    const character = characters.get(id);
    if (!character) return { ok: false, errors: ['There is no character ' + id + '.'] };
    for (const [key, value] of Object.entries(changes)) {
      if (key === 'id') continue;
      if (key === 'look' && value && typeof value === 'object') character.look = { ...value };
      else if (key === 'aliases' && Array.isArray(value)) character.aliases = value.map(String);
      else if (key === 'extras' && value && typeof value === 'object') character.extras = { ...value };
      else if (key === 'assumptions') continue;
      else if (value !== undefined) character[key] = String(value);
    }
    // A field that was an assumption and is now filled is no longer one.
    character.assumptions = character.assumptions.filter((note) => {
      const field = note.split(' ')[0];
      return !character[field];
    });
    return { ok: true, errors: [], character: { ...character } };
  }

  function remove(id) {
    return characters.delete(id);
  }

  function get(id) {
    const found = characters.get(id);
    return found ? { ...found } : null;
  }

  function has(id) {
    return characters.has(id);
  }

  function list() {
    return [...characters.values()].map((character) => ({ ...character }));
  }

  function validate() {
    const errors = [];
    const seen = new Set();
    for (const character of characters.values()) {
      if (seen.has(character.id)) errors.push('Two characters share the id ' + character.id + '.');
      seen.add(character.id);
      if (!character.name) errors.push('The character ' + character.id + ' has no name.');
    }
    if (!characters.size) errors.push('There are no characters yet.');
    return { ok: errors.length === 0, errors };
  }

  function toJSON() {
    return { version: 1, characters: list() };
  }

  function fromJSON(data) {
    characters.clear();
    const list2 = data && Array.isArray(data.characters) ? data.characters : [];
    for (const character of list2) {
      if (!character || !character.id || !character.name) continue;
      characters.set(character.id, { ...blank(character.id), ...character });
    }
    return { ok: true, count: characters.size };
  }

  return { add, update, remove, get, has, list, validate, toJSON, fromJSON, get size() { return characters.size; } };
}
