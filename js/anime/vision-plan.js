// vision-plan.js - the contract between a vision provider and the anime renderer.
// Pure: no DOM, no network. A vision plan describes what a provider saw in the
// uploaded video; it is NOT a production plan and it never invents dialogue.

export const VISION_PLAN_VERSION = 1;

export const ACTIONS = ['idle', 'walk', 'run', 'sit', 'stand_up', 'turn', 'look_left', 'look_right', 'look_up', 'look_down', 'talk', 'gesture'];
export const EXPRESSIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'worried', 'laugh'];

function isTime(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

// Returns { ok, errors }. Nothing here repairs a bad plan.
export function validateVisionPlan(plan) {
  const errors = [];
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return { ok: false, errors: ['The vision plan is not an object.'] };
  if (plan.version !== VISION_PLAN_VERSION) errors.push('Unsupported vision plan version: ' + plan.version + '.');
  const source = plan.source || {};
  if (!isTime(source.duration) || !source.duration) errors.push('The vision plan has no source duration.');
  const scenes = Array.isArray(plan.scenes) ? plan.scenes : [];
  if (!scenes.length) errors.push('The vision plan has no scenes.');

  let lastEnd = 0;
  const seenCharacters = new Map();
  scenes.forEach((scene, index) => {
    const where = 'scene ' + (index + 1);
    if (!scene || typeof scene !== 'object') { errors.push(where + ' is not an object.'); return; }
    if (!isTime(scene.start) || !isTime(scene.end)) errors.push(where + ': start and end must be times.');
    else {
      if (scene.end <= scene.start) errors.push(where + ': end must be after start.');
      if (scene.start < lastEnd - 0.001) errors.push(where + ': scenes must be in order and must not overlap.');
      lastEnd = Math.max(lastEnd, scene.end);
    }
    if (!Array.isArray(scene.frames) || !scene.frames.length) errors.push(where + ': no sampled frames.');
    else if (scene.frames.some((t) => !isTime(t))) errors.push(where + ': frame timestamps must be times.');
    else if (scene.frames.some((t, i) => i > 0 && t < scene.frames[i - 1])) errors.push(where + ': frame timestamps must be in order.');

    const characters = Array.isArray(scene.characters) ? scene.characters : [];
    if (!characters.length) errors.push(where + ': no characters.');
    characters.forEach((character, position) => {
      const at = where + ', character ' + (position + 1);
      if (!character || typeof character !== 'object') { errors.push(at + ' is not an object.'); return; }
      if (!character.id) errors.push(at + ': missing id.');
      if (!character.description) errors.push(at + ': missing description.');
      if (character.action && !ACTIONS.includes(character.action)) errors.push(at + ': unsupported action "' + character.action + '".');
      if (character.expression && !EXPRESSIONS.includes(character.expression)) errors.push(at + ': unsupported expression "' + character.expression + '".');
      const confidence = character.confidence;
      if (confidence !== undefined && !(typeof confidence === 'number' && confidence >= 0 && confidence <= 1)) {
        errors.push(at + ': confidence must be a number from 0 to 1.');
      }
      if (character.id) {
        // The same id must keep the same description across scenes.
        if (seenCharacters.has(character.id) && seenCharacters.get(character.id) !== character.description) {
          errors.push(at + ': character "' + character.id + '" changed description between scenes.');
        }
        seenCharacters.set(character.id, character.description);
      }
    });
  });
  if (isTime(source.duration) && lastEnd > source.duration + 0.05) errors.push('A scene ends after the source video does.');
  return { ok: errors.length === 0, errors };
}

// The plan a provider returns for one frame. Kept tiny so a provider cannot
// smuggle anything else in.
export function checkFrameReading(reading) {
  const errors = [];
  if (!reading || typeof reading !== 'object') return { ok: false, errors: ['The provider returned nothing usable.'] };
  if (!isTime(reading.time)) errors.push('The reading has no timestamp.');
  if (!Array.isArray(reading.characters)) errors.push('The reading has no character list.');
  else {
    reading.characters.forEach((character, index) => {
      if (!character || !character.id) errors.push('Character ' + (index + 1) + ' has no id.');
      if (character && !character.description) errors.push('Character ' + (index + 1) + ' has no description.');
    });
  }
  return { ok: errors.length === 0, errors };
}

// Group frame readings into scenes of equal character set. Deterministic.
export function groupReadings(readings) {
  const scenes = [];
  for (const reading of readings) {
    const ids = (reading.characters || []).map((character) => character.id).sort().join(',');
    const last = scenes[scenes.length - 1];
    if (last && last.key === ids) {
      last.end = reading.time;
      last.frames.push(reading.time);
      last.characters = reading.characters;
    } else {
      scenes.push({ key: ids, start: reading.time, end: reading.time, frames: [reading.time], characters: reading.characters });
    }
  }
  return scenes.map((scene, index) => ({
    id: 'VS' + (index + 1),
    start: scene.start,
    end: Math.max(scene.end, scene.start + 0.1),
    frames: scene.frames,
    characters: scene.characters.map((character) => ({
      id: character.id,
      description: character.description,
      action: character.action || 'idle',
      expression: character.expression || 'neutral',
      confidence: character.confidence,
    })),
  }));
}

export function buildVisionPlan(readings, source) {
  return { version: VISION_PLAN_VERSION, source: source || {}, scenes: groupReadings(readings || []) };
}
