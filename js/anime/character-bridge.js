// character-bridge.js - join the screenplay's characters (A2.1) to the
// character registry (A2.2), so one person keeps one design in every scene.
// Pure: no DOM, no storage.

// A name as it should be compared: lower case, no punctuation, no extra
// spaces. Devanagari is left exactly as written.
export function normaliseName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\p{L}\p{N}\u0900-\u097F]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// "Man 2" and "man" are the same role word; the number is only a counter.
export function roleKey(name) {
  return normaliseName(name).replace(/\s*\d+$/, '');
}

function editDistance(a, b) {
  const left = [...a];
  const right = [...b];
  const rows = left.length + 1;
  const cols = right.length + 1;
  let previous = new Array(cols).fill(0).map((_, index) => index);
  for (let row = 1; row < rows; row++) {
    const current = [row];
    for (let col = 1; col < cols; col++) {
      const cost = left[row - 1] === right[col - 1] ? 0 : 1;
      current[col] = Math.min(previous[col] + 1, current[col - 1] + 1, previous[col - 1] + cost);
    }
    previous = current;
  }
  return previous[cols - 1];
}

// How sure we are that these two names are the same person.
// An explicit alias list on a saved character is a reliable identity link.
export function aliasMatch(screenplayName, character) {
  const wanted = normaliseName(screenplayName);
  const aliases = (character && Array.isArray(character.aliases)) ? character.aliases : [];
  for (const alias of aliases) {
    if (normaliseName(alias) === wanted) return true;
  }
  return false;
}

export function nameMatch(screenplayName, registryName) {
  const a = normaliseName(screenplayName);
  const b = normaliseName(registryName);
  if (!a || !b) return { score: 0, how: 'none' };
  if (a === b) return { score: 1, how: 'exact' };
  if (roleKey(a) === roleKey(b) && roleKey(a).length > 2) return { score: 0.9, how: 'role' };

  // A short name with one letter different is probably the same person.
  const distance = editDistance(a, b);
  const longest = Math.max(a.length, b.length);
  if (longest >= 4 && distance <= 1) return { score: 0.7, how: 'spelling' };
  if (a.length >= 4 && b.includes(a)) return { score: 0.6, how: 'part of the name' };
  if (b.length >= 4 && a.includes(b)) return { score: 0.6, how: 'part of the name' };
  return { score: 0, how: 'none' };
}

// Works out, for each screenplay character, the best registry match.
// It never decides on its own when it is not sure: those are marked
// "needsConfirmation" so the page can ask.
export function planMappings(screenplay, registry) {
  const cast = screenplay && Array.isArray(screenplay.characters) ? screenplay.characters : [];
  const registered = registry && registry.list ? registry.list() : [];
  const errors = [];
  const warnings = [];
  const mappings = [];

  // Two screenplay characters with the same normalised name are suspicious.
  const seen = new Map();
  for (const character of cast) {
    const key = normaliseName(character.name);
    if (!key) continue;
    if (seen.has(key)) {
      warnings.push('Two characters in the story are both called "' + character.name + '". Please say which is which.');
    }
    seen.set(key, true);
  }

  for (const character of cast) {
    let best = { score: 0, how: 'none', registryId: null, registryName: '' };
    for (const candidate of registered) {
      const match = nameMatch(character.name, candidate.name);
      if (match.score > best.score) {
        best = { ...match, registryId: candidate.id, registryName: candidate.name };
      }
    }

    const mapping = {
      screenplayId: character.id,
      screenplayName: character.name,
      registryId: best.registryId,
      registryName: best.registryName,
      how: best.how,
      // Below 1 the page must ask before using it.
      needsConfirmation: best.score > 0 && best.score < 1,
      matched: best.score === 1,
    };
    if (!best.registryId) {
      mapping.needsConfirmation = false;
      warnings.push('"' + character.name + '" has no character design yet.');
    }
    mappings.push(mapping);
  }

  return { ok: errors.length === 0, errors, warnings, mappings };
}

// Applies the decisions ({ screenplayId: registryId | null }) and returns a new
// screenplay whose scenes use registry ids. The original is not changed.
export function applyMappings(screenplay, registry, decisions = {}) {
  const errors = [];
  const plan = planMappings(screenplay, registry);
  const map = new Map();

  for (const mapping of plan.mappings) {
    const decided = decisions[mapping.screenplayId] !== undefined
      ? decisions[mapping.screenplayId]
      : mapping.registryId;
    if (decided && !registry.has(decided)) {
      errors.push('The design ' + decided + ' does not exist.');
      continue;
    }
    map.set(mapping.screenplayId, decided || null);
  }

  const scenes = (screenplay.scenes || []).map((scene) => {
    const ids = [];
    for (const id of scene.characters || []) {
      const mapped = map.get(id);
      if (mapped && !ids.includes(mapped)) ids.push(mapped);
    }
    return { ...scene, characters: ids, screenplayCharacters: scene.characters || [] };
  });

  return { ok: errors.length === 0, errors, warnings: plan.warnings, screenplay: { ...screenplay, scenes, mappings: plan.mappings } };
}

// Which named characters in a story have a saved design, and which do not.
// Nothing is created here: a missing name stays missing and is reported.
export function resolveCharacters(screenplay, registry) {
  const cast = screenplay && Array.isArray(screenplay.characters) ? screenplay.characters : [];
  const registered = registry && registry.list ? registry.list() : [];
  const available = [];
  const missing = [];
  const matches = {};

  for (const character of cast) {
    let best = null;
    let bestScore = 0;
    for (const candidate of registered) {
      // A saved alias is a sure match; a similar-sounding name is not.
      if (aliasMatch(character.name, candidate)) {
        bestScore = 1;
        best = candidate;
        break;
      }
      const match = nameMatch(character.name, candidate.name);
      if (match.score > bestScore) {
        bestScore = match.score;
        best = candidate;
      }
    }
    if (best && bestScore === 1) {
      available.push({ screenplayId: character.id, name: character.name, registryId: best.id, registryName: best.name });
      matches[character.id] = best.id;
    } else if (best && bestScore >= 0.7) {
      // Close enough to be the same person, but the page should say so.
      available.push({ screenplayId: character.id, name: character.name, registryId: best.id, registryName: best.name, uncertain: true });
      matches[character.id] = best.id;
    } else {
      missing.push({ screenplayId: character.id, name: character.name });
    }
  }

  return { available, missing, matches, ok: missing.length === 0 };
}

// The story without the characters that have no design: their lines and their
// presence are removed, everything else is kept.
export function withoutMissing(screenplay, missing) {
  const gone = new Set((missing || []).map((entry) => entry.screenplayId));
  const goneNames = new Set((missing || []).map((entry) => entry.name.toLowerCase()));
  return {
    ...screenplay,
    characters: (screenplay.characters || []).filter((character) => !gone.has(character.id)),
    scenes: (screenplay.scenes || []).map((scene) => ({
      ...scene,
      characters: (scene.characters || []).filter((id) => !gone.has(id)),
      dialogue: (scene.dialogue || []).filter((line) => !gone.has(line.character)),
      expressions: (scene.expressions || []).filter((entry) => !gone.has(entry.character)),
    })),
    missingNames: [...goneNames],
  };
}

// Checks that every scene only uses designs that exist.
export function validateSceneReferences(screenplay, registry) {
  const errors = [];
  const warnings = [];
  const known = new Set(registry.list().map((character) => character.id));

  (screenplay.scenes || []).forEach((scene) => {
    for (const id of scene.characters || []) {
      if (!known.has(id)) errors.push('Scene ' + scene.number + ' uses ' + id + ', which has no design.');
    }
    if (!(scene.characters || []).length) warnings.push('Scene ' + scene.number + ' has no character in it.');
  });

  return { ok: errors.length === 0, errors, warnings };
}

// The mapping is saved with the project, so it survives a refresh.
export function serialiseMappings(decisions) {
  return JSON.parse(JSON.stringify(decisions || {}));
}
