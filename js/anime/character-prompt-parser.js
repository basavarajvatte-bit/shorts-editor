// character-prompt-parser.js - read the character specification a user pastes.
// The format is a list of CAPITAL field names, one per line, like:
//
//   CHARACTER_ID: CHAR_001
//   NAME: Ravi
//   HAIR: short black, side part
//
// Several characters are separated by a line of three or more dashes, or by a
// new CHARACTER_ID. Works offline. Anything it does not recognise is kept.

import { PROMPT_KEYS } from './character-registry.js';

const FIELD_LINE = /^([A-Z][A-Z_ ]{1,30})\s*:\s*(.*)$/;

export function splitBlocks(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const blocks = [];
  let current = [];

  for (const line of lines) {
    if (/^\s*-{3,}\s*$/.test(line)) {
      if (current.length) blocks.push(current);
      current = [];
      continue;
    }
    // A second CHARACTER_ID starts a new block, even without a separator.
    if (/^\s*CHARACTER_ID\s*:/i.test(line) && current.some((entry) => /^\s*CHARACTER_ID\s*:/i.test(entry))) {
      blocks.push(current);
      current = [];
    }
    current.push(line);
  }
  if (current.length) blocks.push(current);
  return blocks.filter((block) => block.some((line) => line.trim()));
}

export function parseCharacterPrompt(text) {
  const errors = [];
  const characters = [];
  const warnings = [];

  if (!String(text || '').trim()) {
    return { ok: false, errors: ['The character text is empty.'], warnings, characters };
  }

  const blocks = splitBlocks(text);
  const usedIds = new Set();

  blocks.forEach((block, blockIndex) => {
    const spec = { extras: {} };
    let lastKey = null;

    for (const rawLine of block) {
      const line = rawLine.trim();
      if (!line) continue;

      const match = line.match(FIELD_LINE);
      if (match) {
        const field = match[1].trim().toUpperCase();
        const value = match[2].trim();
        const mapped = PROMPT_KEYS[field];
        lastKey = null;
        if (mapped) {
          // Two fields can map to one (APPEARANCE and FACE): join them.
          spec[mapped] = spec[mapped] ? spec[mapped] + ' · ' + value : value;
          lastKey = mapped;
        } else {
          // Not one of ours: keep it.
          spec.extras[field] = value;
          warnings.push('The field ' + field + ' is not used by the renderer, so it is kept as a note.');
        }
      } else if (lastKey) {
        // A wrapped line belongs to the field above it.
        spec[lastKey] = spec[lastKey] + ' ' + line;
      } else {
        spec.extras.note = spec.extras.note ? spec.extras.note + ' ' + line : line;
      }
    }

    if (spec.id) {
      spec.id = spec.id.toUpperCase();
      if (usedIds.has(spec.id)) {
        errors.push('Character ' + (blockIndex + 1) + ' repeats the id ' + spec.id + '.');
        return;
      }
      usedIds.add(spec.id);
    }
    if (!spec.name) {
      errors.push('Character ' + (blockIndex + 1) + ' has no NAME.');
      return;
    }
    characters.push(spec);
  });

  if (!characters.length && !errors.length) {
    errors.push('No character was found. Each one needs a NAME line.');
  }

  return { ok: errors.length === 0, errors, warnings, characters };
}
