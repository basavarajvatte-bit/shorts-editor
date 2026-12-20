// parse.js - turn pasted text into a script object, safely.
// Pure: no DOM. Returns { ok, value, errors, warnings, infos }.

import { FORMAT, LIMITS } from './schema.js';

const BAD_KEYS = ['__proto__', 'constructor', 'prototype'];

function message(severity, code, text, hint, extra = {}) {
  return { severity, code, message: text, hint: hint || '', path: extra.path || '', value: extra.value };
}

// How deeply are { and [ nested outside strings?
function maxDepth(text) {
  let depth = 0;
  let deepest = 0;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === '{' || ch === '[') {
      depth++;
      if (depth > deepest) deepest = depth;
    } else if (ch === '}' || ch === ']') {
      depth = Math.max(0, depth - 1);
    }
  }
  return deepest;
}

// The repairs the brief allows, each one counted and reported.
function repair(text, infos) {
  let out = text;
  let count = 0;

  if (out.charCodeAt(0) === 0xFEFF) {
    out = out.slice(1);
    infos.push(message('info', 'repaired-bom', 'Removed a hidden character at the start.', ''));
  }

  // Curly quotes outside strings become straight quotes.
  {
    let inString = false;
    let escaped = false;
    let changed = 0;
    let result = '';
    for (let i = 0; i < out.length; i++) {
      const ch = out[i];
      if (inString) {
        result += ch;
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') { inString = true; result += ch; continue; }
      if (ch === '\u201C' || ch === '\u201D') { result += '"'; changed++; continue; }
      if (ch === '\u2018' || ch === '\u2019') { result += "'"; changed++; continue; }
      result += ch;
    }
    if (changed) {
      out = result;
      count += changed;
      infos.push(message('info', 'repaired-quotes', 'Fixed ' + changed + ' curly quote' + (changed === 1 ? '' : 's') + '.', ''));
    }
  }

  // // and /* */ comments outside strings.
  {
    let inString = false;
    let escaped = false;
    let changed = 0;
    let result = '';
    for (let i = 0; i < out.length; i++) {
      const ch = out[i];
      const next = out[i + 1];
      if (inString) {
        result += ch;
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') { inString = true; result += ch; continue; }
      if (ch === '/' && next === '/') {
        while (i < out.length && out[i] !== '\n') i++;
        result += '\n';
        changed++;
        continue;
      }
      if (ch === '/' && next === '*') {
        i += 2;
        while (i < out.length && !(out[i] === '*' && out[i + 1] === '/')) i++;
        i++;
        changed++;
        continue;
      }
      result += ch;
    }
    if (changed) {
      out = result;
      count += changed;
      infos.push(message('info', 'repaired-comments', 'Removed ' + changed + ' comment' + (changed === 1 ? '' : 's') + '.', ''));
    }
  }

  // Trailing commas before } or ].
  {
    let inString = false;
    let escaped = false;
    let changed = 0;
    let result = '';
    for (let i = 0; i < out.length; i++) {
      const ch = out[i];
      if (inString) {
        result += ch;
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') { inString = true; result += ch; continue; }
      if (ch === ',') {
        let j = i + 1;
        while (j < out.length && /\s/.test(out[j])) j++;
        if (out[j] === '}' || out[j] === ']') { changed++; continue; }
      }
      result += ch;
    }
    if (changed) {
      out = result;
      count += changed;
      infos.push(message('info', 'repaired-commas', 'Fixed ' + changed + ' trailing comma' + (changed === 1 ? '' : 's') + '.', ''));
    }
  }

  return out;
}

// Every balanced {...} that parses as JSON, in the order they appear.
function findObjects(text) {
  const found = [];
  let inString = false;
  let escaped = false;
  let start = -1;
  let depth = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && start >= 0) {
        const slice = text.slice(start, i + 1);
        try {
          const value = JSON.parse(slice);
          if (value && typeof value === 'object' && !Array.isArray(value)) {
            found.push({ text: slice, value });
          }
        } catch (err) {
          // not JSON on its own; keep looking
        }
        start = -1;
      }
      if (depth < 0) depth = 0;
    }
  }
  return found;
}

// Reject objects that try to pollute prototypes.
function findBadKeys(value, path, found) {
  if (!value || typeof value !== 'object') return found;
  if (Array.isArray(value)) {
    value.forEach((item, index) => findBadKeys(item, path + '[' + index + ']', found));
    return found;
  }
  for (const key of Object.keys(value)) {
    const childPath = path ? path + '.' + key : key;
    if (BAD_KEYS.includes(key)) found.push(childPath);
    else findBadKeys(value[key], childPath, found);
  }
  return found;
}

export function parseScriptText(text) {
  const errors = [];
  const warnings = [];
  const infos = [];

  if (typeof text !== 'string' || !text.trim()) {
    errors.push(message('error', 'empty', 'There is no script to read.', 'Paste the script Claude sent you.'));
    return { ok: false, value: null, errors, warnings, infos };
  }

  if (text.length > LIMITS.scriptBytes) {
    errors.push(message('error', 'too-big', 'This script is too big (' + Math.round(text.length / 1024) + ' KB). The limit is 300 KB.', 'Ask Claude for a shorter script.'));
    return { ok: false, value: null, errors, warnings, infos };
  }

  const depth = maxDepth(text);
  if (depth > LIMITS.depth) {
    errors.push(message('error', 'too-deep', 'This script is nested too deeply.', 'Ask Claude to send a simpler script.'));
    return { ok: false, value: null, errors, warnings, infos };
  }

  let cleaned = text;
  try {
    cleaned = repair(text, infos);
  } catch (err) {
    cleaned = text;
  }

  let candidates = findObjects(cleaned);
  if (!candidates.length) {
    // The whole text may be one object without braces being found by the scan
    // (for example a JSON array); try it directly.
    try {
      const value = JSON.parse(cleaned.trim());
      if (value && typeof value === 'object') candidates = [{ text: cleaned.trim(), value }];
    } catch (err) {
      errors.push(message('error', 'not-json', 'This does not look like a script. It is not JSON.', 'Copy the whole code block Claude sent, including the { at the start and the } at the end.'));
      return { ok: false, value: null, errors, warnings, infos };
    }
  }

  const scripts = candidates.filter((c) => c.value && c.value.format === FORMAT);
  let chosen;
  if (scripts.length) {
    chosen = scripts[scripts.length - 1];
    if (scripts.length > 1) {
      warnings.push(message('warning', 'several-scripts', 'There were ' + scripts.length + ' scripts in the text. I used the last one.', 'Send only one script next time.'));
    }
  } else {
    chosen = candidates.reduce((best, c) => (c.text.length > best.text.length ? c : best), candidates[0]);
    if (candidates.length > 1) {
      warnings.push(message('warning', 'several-objects', 'There were ' + candidates.length + ' JSON objects. I used the biggest one.', 'Send only the script.'));
    }
  }

  const badKeys = findBadKeys(chosen.value, '', []);
  if (badKeys.length) {
    errors.push(message('error', 'bad-key', 'The script contains a field name that is not allowed: ' + badKeys[0] + '.', 'Ask Claude to remove it.', { path: badKeys[0] }));
    return { ok: false, value: null, errors, warnings, infos };
  }

  return { ok: true, value: chosen.value, errors, warnings, infos, source: chosen.text };
}
