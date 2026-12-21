// validate.js - check a parsed script and normalise it. Pure, never throws.
//
// Every message is plain English with a path, so the panel can show it and the
// user can copy it back to Claude.

import { SCHEMA, LIMITS, FORMAT, SCHEMA_VERSION, isLive } from './schema.js';
import { EASING_NAMES } from './easing.js';

const NOT_YET = 'This feature is not available in this version of the app yet.';

function msg(severity, code, text, hint, path, value) {
  return { severity, code, message: text, hint: hint || '', path: path || '', value };
}

function short(value) {
  if (value === undefined) return undefined;
  let text;
  try {
    text = typeof value === 'string' ? value : JSON.stringify(value);
  } catch (err) {
    text = String(value);
  }
  if (typeof text !== 'string') text = String(text);
  return text.length > 60 ? text.slice(0, 57) + '...' : text;
}

// How close are two words? Used for "Did you mean ...?" on typos.
function distance(a, b) {
  const left = String(a).toLowerCase();
  const right = String(b).toLowerCase();
  const rows = left.length + 1;
  const cols = right.length + 1;
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let i = 0; i < rows; i++) grid[i][0] = i;
  for (let j = 0; j < cols; j++) grid[0][j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      grid[i][j] = Math.min(grid[i - 1][j] + 1, grid[i][j - 1] + 1, grid[i - 1][j - 1] + cost);
    }
  }
  return grid[rows - 1][cols - 1];
}

function closest(word, list) {
  let best = null;
  let bestScore = 99;
  for (const item of list) {
    const score = distance(word, item);
    if (score < bestScore) { bestScore = score; best = item; }
  }
  return bestScore <= Math.max(2, Math.floor(String(word).length / 3)) ? best : null;
}

// "1:05", "1:05.5", "1:02:03" or a number of seconds.
export function parseTime(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return null;
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  const parts = text.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  if (!parts.every((part) => /^\d+(\.\d+)?$/.test(part))) return null;
  const numbers = parts.map(Number);
  if (parts.length === 2) return numbers[0] * 60 + numbers[1];
  return numbers[0] * 3600 + numbers[1] * 60 + numbers[2];
}

function checkColor(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(text)) return null;
  let hex = text.slice(1).toLowerCase();
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  return '#' + hex;
}

// --- the generic walk ---------------------------------------------------

// An object written as a map of field name -> node. Array items in the schema
// are written this way, so the same code serves both.
function walkObject(fields, value, path, out, ctx) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    out.errors.push(msg('error', 'type', 'This should be an object with fields.', '', path, short(value)));
    return undefined;
  }
  const result = {};
  for (const key of Object.keys(value)) {
    const child = fields && fields[key];
    if (!child) {
      out.warnings.push(msg('warning', 'unknown-field', 'I do not know "' + key + '" here, so I ignored it.', '', path ? path + '.' + key : key, short(value[key])));
      continue;
    }
    const childPath = path ? path + '.' + key : key;
    const cleaned = walk(child, value[key], childPath, out, ctx);
    if (cleaned !== undefined) result[key] = cleaned;
  }
  return result;
}

function walk(node, value, path, out, ctx) {
  if (value === undefined) return undefined;

  // "captions": null is a real instruction: remove them.
  if (value === null && node.allowNull) return null;

  // A whole feature that does not exist yet.
  if (!isLive(node) && !node.fields && !node.item) {
    if (node.status === 'partial' && node.liveValues && Array.isArray(node.liveValues)) {
      if (typeof value === 'string' && node.liveValues.includes(value)) return value;
      // A real option that is not ready yet gets the "not available" message;
      // anything else falls through so a typo still gets a suggestion.
      if (typeof value === 'string' && Array.isArray(node.values) && node.values.includes(value)) {
        out.errors.push(msg('error', 'not-available', NOT_YET, 'Only ' + node.liveValues.join(', ') + ' work' + (node.liveValues.length === 1 ? 's' : '') + ' now.', path, short(value)));
        return undefined;
      }
    } else {
      out.errors.push(msg('error', 'not-available', NOT_YET, 'Leave this out for now.', path, short(value)));
      return undefined;
    }
  }

  if (node.type === 'object') {
    return walkObject(node.fields || {}, value, path, out, ctx);
  }

  if (node.type === 'array') {
    if (!Array.isArray(value)) {
      out.errors.push(msg('error', 'type', 'This should be a list.', '', path, short(value)));
      return undefined;
    }
    if (node.max && value.length > node.max) {
      out.errors.push(msg('error', 'too-many', 'There are too many items here (' + value.length + '). The limit is ' + node.max + '.', 'Ask Claude to use fewer.', path, value.length));
      return undefined;
    }
    const items = [];
    const itemNode = node.item || {};
    const isObjectNode = itemNode.type === 'object' && itemNode.fields;
    value.forEach((entry, index) => {
      const itemPath = path + '[' + index + ']';
      const cleaned = isObjectNode
        ? walk(itemNode, entry, itemPath, out, ctx)
        : walkObject(itemNode, entry, itemPath, out, ctx);
      if (cleaned !== undefined) items.push(cleaned);
    });
    return items;
  }

  if (node.type === 'number') {
    if (value && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value.keys)) {
      if (node.keyframes === 'planned' || !node.keyframes) {
        out.errors.push(msg('error', 'not-available', 'Moving this value over time is not available in this version yet.', 'Use one fixed number for now.', path, short(value)));
        return undefined;
      }
      const keys = value.keys;
      if (!keys.length) {
        out.errors.push(msg('error', 'empty-keys', 'A movement needs at least one key.', '', path + '.keys', 0));
        return undefined;
      }
      if (keys.length > LIMITS.keyframes) {
        out.errors.push(msg('error', 'too-many', 'A movement can have at most ' + LIMITS.keyframes + ' keys. You wrote ' + keys.length + '.', '', path + '.keys', keys.length));
        return undefined;
      }
      const cleaned = [];
      let previous = -1;
      let unsorted = false;
      keys.forEach((key, index) => {
        const keyPath = path + '.keys[' + index + ']';
        if (!key || typeof key !== 'object') {
          out.errors.push(msg('error', 'type', 'Each key needs a "t" and a "v".', '', keyPath, short(key)));
          return;
        }
        const seconds = key.t === 'end' ? 'end' : (typeof key.t === 'string' && key.t.endsWith('%')
          ? key.t
          : parseTime(key.t));
        if (seconds === null) {
          out.errors.push(msg('error', 'not-a-time', 'The key time should be seconds, "50%" or "end".', '', keyPath + '.t', short(key.t)));
          return;
        }
        if (typeof key.v !== 'number' || !Number.isFinite(key.v)) {
          out.errors.push(msg('error', 'not-a-number', 'The key value must be a number.', '', keyPath + '.v', short(key.v)));
          return;
        }
        let v = key.v;
        const min = node.min === undefined ? -Infinity : node.min;
        const max = node.max === undefined ? Infinity : node.max;
        if (v < min || v > max) {
          const fixed = Math.min(max, Math.max(min, v));
          out.warnings.push(msg('warning', 'clamped', 'This number must be between ' + min + ' and ' + max + '. You wrote ' + v + ', I used ' + fixed + '.', '', keyPath + '.v', v));
          v = fixed;
        }
        const ease = key.ease === undefined ? 'linear' : key.ease;
        if (!EASING_NAMES.includes(ease)) {
          const guess = closest(String(ease), EASING_NAMES);
          out.errors.push(msg('error', 'not-an-option', guess ? '"' + ease + '" is not one of the choices. Did you mean "' + guess + '"?' : '"' + ease + '" is not a choice.', '', keyPath + '.ease', short(ease)));
          return;
        }
        const numeric = typeof seconds === 'number' ? seconds : 0;
        if (numeric < previous) unsorted = true;
        previous = numeric;
        cleaned.push({ t: seconds, v, ease });
      });
      if (unsorted) {
        out.warnings.push(msg('warning', 'sorted', 'The keys were not in time order. I sorted them for you.', '', path + '.keys', ''));
        cleaned.sort((a, b) => (typeof a.t === 'number' ? a.t : 0) - (typeof b.t === 'number' ? b.t : 0));
      }
      return { keys: cleaned };
    }
    let number = value;
    if (typeof number === 'string' && number.trim() !== '' && Number.isFinite(Number(number))) {
      number = Number(number);
      out.infos.push(msg('info', 'number-from-text', 'I read "' + value + '" as the number ' + number + '.', '', path, short(value)));
    }
    if (typeof number !== 'number' || !Number.isFinite(number)) {
      out.errors.push(msg('error', 'not-a-number', 'This should be a number.', '', path, short(value)));
      return undefined;
    }
    const min = node.min === undefined ? -Infinity : node.min;
    const max = node.max === undefined ? Infinity : node.max;
    if (number < min || number > max) {
      if (node.strict) {
        out.errors.push(msg('error', 'out-of-range', 'This number must be between ' + min + ' and ' + max + '. You wrote ' + number + '.', 'Pick a number inside the range.', path, number));
        return undefined;
      }
      const fixed = Math.min(max, Math.max(min, number));
      out.warnings.push(msg('warning', 'clamped', 'This number must be between ' + min + ' and ' + max + '. You wrote ' + number + ', I used ' + fixed + '.', '', path, number));
      return fixed;
    }
    return number;
  }

  if (node.type === 'time') {
    if (value === 'end' && node.allowEnd) return 'end';
    const seconds = parseTime(value);
    if (seconds === null) {
      out.errors.push(msg('error', 'not-a-time', 'This should be a time in seconds, like 3 or 3.5, or "0:03".', '', path, short(value)));
      return undefined;
    }
    if (seconds < 0) {
      out.errors.push(msg('error', 'negative-time', 'A time cannot be negative.', '', path, seconds));
      return undefined;
    }
    return Math.round(seconds * 1000) / 1000;
  }

  if (node.type === 'bool') {
    if (typeof value !== 'boolean') {
      out.errors.push(msg('error', 'not-a-bool', 'This should be true or false.', '', path, short(value)));
      return undefined;
    }
    return value;
  }

  if (node.type === 'color') {
    const hex = checkColor(value);
    if (!hex) {
      out.errors.push(msg('error', 'not-a-color', 'This should be a colour like "#ff0000". Colour names do not work.', '', path, short(value)));
      return undefined;
    }
    return hex;
  }

  if (node.type === 'enum') {
    if (node.values.includes(value)) return value;
    const guess = typeof value === 'string' ? closest(value, node.values) : null;
    out.errors.push(msg('error', 'not-an-option', guess
      ? '"' + value + '" is not one of the choices. Did you mean "' + guess + '"?'
      : '"' + String(value) + '" is not one of the choices: ' + node.values.slice(0, 6).join(', ') + '.', 'Use one of the listed names.', path, short(value)));
    return undefined;
  }

  if (node.const !== undefined) {
    if (value !== node.const) {
      out.errors.push(msg('error', 'wrong-const', 'This must be ' + JSON.stringify(node.const) + '.', '', path, short(value)));
      return undefined;
    }
    return value;
  }

  // string, or "any" that is not live (handled above)
  if (typeof value !== 'string') {
    out.errors.push(msg('error', 'not-a-string', 'This should be text.', '', path, short(value)));
    return undefined;
  }
  if (node.maxLength && value.length > node.maxLength) {
    out.errors.push(msg('error', 'too-long', 'This text is too long (' + value.length + ' characters). The limit is ' + node.maxLength + '.', 'Ask Claude to shorten it.', path, value.length));
    return undefined;
  }
  return value;
}

// --- the Stage 0 rules that need the project ---------------------------

function checkEnvelope(normalized, out) {
  if (normalized.format !== FORMAT) {
    out.errors.push(msg('error', 'bad-format', 'This is not a Shorts Editor script.', 'It should start with "format": "shorts-editor-script".', 'format', short(normalized.format)));
  }
  if (normalized.version !== SCHEMA_VERSION) {
    out.errors.push(msg('error', 'bad-version', 'This script is version ' + String(normalized.version) + '. This app reads version 1.', 'Ask Claude for a version 1 script.', 'version', short(normalized.version)));
  }
}

function collectIds(list, kind, out) {
  const seen = new Map();
  (list || []).forEach((item, index) => {
    if (!item || !item.id) return;
    if (!/^[A-Za-z0-9_-]{1,24}$/.test(item.id)) {
      out.errors.push(msg('error', 'bad-id', 'Ids may only use letters, numbers, - and _, up to 24 characters. "' + item.id + '" is not allowed.', '', kind + '[' + index + '].id', short(item.id)));
    }
    if (seen.has(item.id)) {
      out.errors.push(msg('error', 'duplicate-id', 'The id "' + item.id + '" is used twice.', 'Every item needs its own id.', kind + '[' + index + '].id', item.id));
    } else {
      seen.set(item.id, index);
    }
  });
}

function checkTimeline(normalized, ctx, out) {
  const items = normalized.timeline || [];
  const videos = ctx.labels ? ctx.labels.video : [];

  items.forEach((item, index) => {
    const path = 'timeline[' + index + ']';
    const kind = item.type || 'clip';

    if (kind === 'color') {
      item.duration = item.duration === undefined ? 1 : item.duration;
      if (item.duration < 0.2) {
        out.errors.push(msg('error', 'too-short', 'A colour card must last at least 0.2 seconds.', '', path + '.duration', item.duration));
      }
      item.start = 0;
      return;
    }

    if (kind === 'freeze') {
      const source = videos.find((entry) => entry.label === item.source);
      if (!source) {
        out.errors.push(msg('error', 'unknown-source',
          videos.length ? String(item.source) + ' does not exist. You have ' + videos.map((entry) => entry.label).join(', ') + '.' : 'There are no video files yet.',
          'Use a label from the project info.', path + '.source', short(item.source)));
        return;
      }
      item.duration = item.duration === undefined ? 1 : item.duration;
      if (item.duration < 0.2 || item.duration > 10) {
        out.errors.push(msg('error', 'out-of-range', 'A freeze must last between 0.2 and 10 seconds.', '', path + '.duration', item.duration));
      }
      const at = item.at === undefined ? 0 : item.at;
      if (source.duration > 0 && at > source.duration) {
        out.warnings.push(msg('warning', 'clamped', 'The freeze point is past the end of ' + source.label + '. I used the last frame.', '', path + '.at', at));
        item.at = Math.max(0, source.duration - 0.05);
      }
      return;
    }

    const label = item.source;
    const source = videos.find((entry) => entry.label === label);
    if (!source) {
      const have = videos.map((entry) => entry.label);
      out.errors.push(msg('error', 'unknown-source',
        have.length
          ? String(label) + ' does not exist. You have ' + have.join(', ') + '.'
          : 'There are no video files yet, so ' + String(label) + ' cannot be used.',
        'Use one of the labels from the project info.', path + '.source', short(label)));
      return;
    }

    let start = item.in === undefined ? 0 : item.in;
    let end = item.out === undefined ? source.duration : item.out;

    if (end <= start) {
      out.errors.push(msg('error', 'empty-clip', 'This clip ends before it starts. "out" must be bigger than "in".', '', path, short({ in: start, out: end })));
      return;
    }
    if (source.duration > 0) {
      if (end > source.duration) {
        out.warnings.push(msg('warning', 'clamped', 'This clip ends at ' + end + ' s but ' + label + ' is only ' + source.duration.toFixed(2) + ' s long. I used ' + source.duration.toFixed(2) + ' s.', '', path + '.out', end));
        end = Math.round(source.duration * 1000) / 1000;
      }
      if (start >= end) {
        out.errors.push(msg('error', 'empty-clip', 'After fitting the clip inside ' + label + ' there is nothing left.', '', path, short({ in: start, out: end })));
        return;
      }
    }
    const speed = item.speed === undefined ? 1 : item.speed;
    const onTimeline = (end - start) / speed;
    if (onTimeline < 0.2) {
      out.errors.push(msg('error', 'too-short', 'A clip must be at least 0.2 seconds long on the timeline. At speed ' + speed + ' this one is ' + onTimeline.toFixed(2) + ' s.', 'Make the clip longer or the speed closer to 1.', path, short(onTimeline)));
      return;
    }

    item.in = start;
    item.out = end;
    item.speed = speed;
    item.duration = Math.round(onTimeline * 1000) / 1000;
  });

  // Transitions: the first clip's is ignored, and a transition may be at most
  // half of either clip it joins.
  items.forEach((item, index) => {
    if (!item.transition) return;
    const path = 'timeline[' + index + '].transition';
    if (index === 0) {
      out.warnings.push(msg('warning', 'first-transition', 'The first clip has nothing before it, so its transition is ignored.', '', path, short(item.transition.type)));
      item.transition = null;
      return;
    }
    const previous = items[index - 1];
    const limit = Math.min(previous.duration || 0, item.duration || 0) / 2;
    const wanted = item.transition.duration === undefined ? 0.5 : item.transition.duration;
    if (limit <= 0) {
      item.transition = null;
      return;
    }
    if (wanted > limit) {
      out.warnings.push(msg('warning', 'transition-clamped', 'A transition can be at most half of a clip. I used ' + (Math.round(limit * 100) / 100) + ' s.', '', path + '.duration', wanted));
      item.transition.duration = Math.round(limit * 1000) / 1000;
    }
  });

  if (!items.length && normalized.mode !== 'update') {
    out.errors.push(msg('error', 'no-clips', 'The script has no clips, so there is nothing to show.', 'Ask Claude to include a "timeline" with at least one clip.', 'timeline'));
  }

  let time = 0;
  items.forEach((item, index) => {
    const overlap = index > 0 && item.transition ? Math.min(item.transition.duration || 0.5, Math.min(items[index - 1].duration || 0, item.duration || 0) / 2) : 0;
    if (index > 0) time -= overlap;
    item.start = Math.round(time * 1000) / 1000;
    time += item.duration || 0;
    item.end = Math.round(time * 1000) / 1000;
    item.overlap = Math.round(overlap * 1000) / 1000;
  });
  normalized.totalDuration = Math.round(time * 1000) / 1000;

  if (normalized.totalDuration > LIMITS.outputSeconds) {
    out.errors.push(msg('error', 'too-long', 'The video would be ' + Math.round(normalized.totalDuration / 60) + ' minutes long. The limit is 10 minutes.', 'Ask Claude for a shorter edit.', 'timeline', Math.round(normalized.totalDuration)));
  } else if (normalized.totalDuration > LIMITS.warnOutputSeconds) {
    out.warnings.push(msg('warning', 'long-video', 'This video is longer than 3 minutes. It will use a lot of memory and the export takes real time.', '', 'timeline', Math.round(normalized.totalDuration)));
  }
}

function checkLayers(normalized, ctx, out) {
  const layers = normalized.layers || [];
  const total = normalized.totalDuration || 0;

  layers.forEach((layer, index) => {
    const path = 'layers[' + index + ']';
    if (!layer.text || !String(layer.text).trim()) {
      out.errors.push(msg('error', 'no-text', 'A text layer needs some words.', '', path + '.text'));
    }
    let start = layer.start === undefined ? 0 : layer.start;
    let end = layer.end === undefined ? total : layer.end;
    if (end === 'end') end = total;
    if (typeof end !== 'number') end = total;

    if (end <= start) {
      out.errors.push(msg('error', 'empty-layer', 'This text ends before it starts.', '', path, short({ start, end })));
      return;
    }
    if (end > total + 0.01) {
      out.warnings.push(msg('warning', 'clamped', 'This text ends at ' + end + ' s but the video ends at ' + total.toFixed(2) + ' s. I used ' + total.toFixed(2) + ' s.', '', path + '.end', end));
      end = total;
    }
    layer.start = start;
    layer.end = Math.round(end * 1000) / 1000;
  });
}

function checkCaptions(normalized, out, mode) {
  const captions = normalized.captions;
  if (!captions || captions === null) return;

  const cues = captions.cues || [];
  const timed = [];

  cues.forEach((cue, index) => {
    const path = 'captions.cues[' + index + ']';
    if (!cue.text || !String(cue.text).trim()) {
      out.errors.push(msg('error', 'no-text', 'A caption needs some words.', '', path + '.text'));
    }

    const hasStart = cue.start !== undefined;
    const hasEnd = cue.end !== undefined;

    // In update mode a cue may only change its text; its times stay as they are.
    if (mode === 'update' && !hasStart && !hasEnd) return;

    const start = hasStart ? cue.start : 0;
    const end = hasEnd ? cue.end : start + 1;
    if (end <= start) {
      out.errors.push(msg('error', 'empty-cue', 'This caption ends before it starts.', '', path, short({ start, end })));
      return;
    }
    cue.start = start;
    cue.end = end;
    if (hasStart && hasEnd) timed.push(cue);
  });

  const ordered = timed.slice().sort((a, b) => a.start - b.start);
  for (let i = 1; i < ordered.length; i++) {
    const previous = ordered[i - 1];
    const current = ordered[i];
    if (current.start < previous.end - 0.001) {
      out.errors.push(msg('error', 'overlapping-cues', 'Two captions overlap: cue ' + (previous.id || '?') + ' and cue ' + (current.id || '?') + '.', 'Captions must follow each other.', 'captions.cues', short([previous.id, current.id])));
      break;
    }
  }
}

function checkAudio(normalized, ctx, out) {
  const audio = normalized.audio;
  if (!audio) return;
  const music = audio.music;
  if (music && music.source) {
    const audios = ctx.labels ? ctx.labels.audio : [];
    const found = audios.find((entry) => entry.label === music.source);
    if (!found) {
      out.errors.push(msg('error', 'unknown-source',
        audios.length
          ? music.source + ' does not exist. You have ' + audios.map((entry) => entry.label).join(', ') + '.'
          : 'No music files were added yet, so ' + music.source + ' cannot be used.',
        'Add the song with Add music, then use its label.', 'audio.music.source', short(music.source)));
    } else if (music.from !== undefined && found.duration > 0 && music.from >= found.duration) {
      out.warnings.push(msg('warning', 'clamped', 'The song is only ' + found.duration.toFixed(1) + ' s long. I start it at the beginning.', '', 'audio.music.from', music.from));
      music.from = 0;
    }
  }
}

function checkUpdateIds(normalized, ctx, out) {
  if (normalized.mode !== 'update') return;
  const known = ctx.knownIds || { timeline: [], layers: [], cues: [] };

  (normalized.timeline || []).forEach((item, index) => {
    if (!item.id) return;
    if (!known.timeline.includes(item.id)) {
      out.errors.push(msg('error', 'unknown-id', 'There is no clip called "' + item.id + '".', known.timeline.length ? 'The clips you have are ' + known.timeline.join(', ') + '.' : 'There are no clips yet.', 'timeline[' + index + '].id', item.id));
    }
  });
  (normalized.layers || []).forEach((layer, index) => {
    if (!layer.id) return;
    if (!known.layers.includes(layer.id)) {
      out.errors.push(msg('error', 'unknown-id', 'There is no text called "' + layer.id + '".', known.layers.length ? 'The texts you have are ' + known.layers.join(', ') + '.' : 'There is no text yet.', 'layers[' + index + '].id', layer.id));
    }
  });

  const remove = normalized.remove;
  if (Array.isArray(remove)) {
    const all = [...known.timeline, ...known.layers, ...known.cues];
    remove.forEach((id, index) => {
      if (!all.includes(id)) {
        out.errors.push(msg('error', 'unknown-id', 'There is nothing called "' + id + '" to remove.', all.length ? 'You have ' + all.join(', ') + '.' : 'The edit is empty.', 'remove[' + index + ']', id));
      }
    });
  }

  if (Array.isArray(normalized.order)) {
    normalized.order.forEach((id, index) => {
      if (!known.timeline.includes(id)) {
        out.errors.push(msg('error', 'unknown-id', 'The order mentions "' + id + '", which is not a clip.', '', 'order[' + index + ']', id));
      }
    });
  }
}

// Give ids to items that have none, in replace mode.
function assignIds(normalized, out) {
  if (normalized.mode === 'update') return;
  const used = new Set();
  const next = (prefix) => {
    let number = 1;
    while (used.has(prefix + number)) number++;
    used.add(prefix + number);
    return prefix + number;
  };

  (normalized.timeline || []).forEach((item) => {
    if (item.id) used.add(item.id);
  });
  (normalized.layers || []).forEach((layer) => {
    if (layer.id) used.add(layer.id);
  });
  (normalized.timeline || []).forEach((item) => {
    if (!item.id) item.id = next('c');
  });
  (normalized.layers || []).forEach((layer) => {
    if (!layer.id) layer.id = next('t');
  });
  (normalized.captions && normalized.captions.cues ? normalized.captions.cues : []).forEach((cue) => {
    if (!cue.id) {
      let number = 1;
      while (used.has('q' + number)) number++;
      used.add('q' + number);
      cue.id = 'q' + number;
    }
  });
}

// --- the plain summary shown before applying ---------------------------

export function summarise(normalized, ctx) {
  if (!normalized) return '';
  const lines = [];
  const items = normalized.timeline || [];
  const total = normalized.totalDuration || 0;

  if (normalized.mode === 'update') {
    const bits = [];
    if (items.length) bits.push(items.length + ' clip' + (items.length === 1 ? '' : 's'));
    if ((normalized.layers || []).length) bits.push((normalized.layers || []).length + ' text');
    if (normalized.captions) bits.push('captions');
    if (normalized.audio) bits.push('sound');
    lines.push('Will change ' + (bits.length ? bits.join(', ') : 'a few things') + ' of the current edit.');
  } else {
    const seconds = Math.round(total);
    lines.push('Will make ' + items.length + ' clip' + (items.length === 1 ? '' : 's') + ' (total ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + ').');
    // Colour cards have no source, so they must not leave an empty name.
    const names = [...new Set(items.map((item) => item.source).filter((name) => typeof name === 'string' && name.trim()))];
    if (names.length) lines.push('Using ' + names.join(', ') + '.');
  }

  const layers = normalized.layers || [];
  if (layers.length) lines.push(layers.length + ' text layer' + (layers.length === 1 ? '' : 's') + '.');

  if (normalized.captions === null) lines.push('Captions: removed.');
  else if (normalized.captions && (normalized.captions.cues || []).length) {
    lines.push('Captions: ' + normalized.captions.cues.length + ' lines.');
  }

  const audio = normalized.audio || {};
  if (audio.music) {
    const fade = audio.music.fadeOut ? ' with a ' + audio.music.fadeOut + ' s fade-out' : '';
    lines.push('Music ' + audio.music.source + fade + '.');
  }
  if (audio.original && (audio.original.muted || (audio.original.volume !== undefined && audio.original.volume !== 1))) {
    lines.push(audio.original.muted ? 'Clip sound: muted.' : 'Clip sound at ' + Math.round(audio.original.volume * 100) + '%.');
  }

  if (normalized.requestCaptions) lines.push('Will offer to make captions after applying.');

  return lines.join(' ');
}

// --- the entry point ---------------------------------------------------

export function validateScript(raw, context = {}) {
  const errors = [];
  const warnings = [];
  const infos = [];
  const out = { errors, warnings, infos };

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push(msg('error', 'not-an-object', 'A script must be an object with fields.', ''));
    return { ok: false, errors, warnings, infos, summary: '', normalized: null };
  }

  // The schema's top level is itself an object of fields.
  const root = { type: 'object', status: 'live', fields: SCHEMA };
  const normalized = walk(root, raw, '', out, context) || {};
  checkEnvelope(normalized, out);

  // Update mode extras: remove / order are top-level fields of the format.
  if (raw.remove !== undefined) {
    if (normalized.mode !== 'update') {
      errors.push(msg('error', 'remove-in-replace', '"remove" only works in update mode.', '', 'remove', short(raw.remove)));
    } else if (!Array.isArray(raw.remove)) {
      errors.push(msg('error', 'type', '"remove" must be a list of ids.', '', 'remove', short(raw.remove)));
    } else {
      normalized.remove = raw.remove.filter((id) => typeof id === 'string');
    }
  }
  if (raw.order !== undefined) {
    if (normalized.mode !== 'update') {
      errors.push(msg('error', 'order-in-replace', '"order" only works in update mode.', '', 'order', short(raw.order)));
    } else if (!Array.isArray(raw.order)) {
      errors.push(msg('error', 'type', '"order" must be a list of ids.', '', 'order', short(raw.order)));
    } else {
      normalized.order = raw.order.filter((id) => typeof id === 'string');
    }
  }

  normalized.mode = normalized.mode || 'replace';
  normalized.format = normalized.format;
  normalized.version = normalized.version;

  collectIds(normalized.timeline, 'timeline', out);
  collectIds(normalized.layers, 'layers', out);
  if (normalized.captions && normalized.captions.cues) collectIds(normalized.captions.cues, 'captions.cues', out);

  checkUpdateIds(normalized, context, out);
  if (normalized.mode === 'update') {
    // In update mode the timeline length is only known after merging, so the
    // duration rules run on what the script itself says.
    (normalized.timeline || []).forEach((item) => {
      if (item.in !== undefined && item.out !== undefined) item.duration = Math.max(0, item.out - item.in);
    });
  } else {
    checkTimeline(normalized, context, out);
  }
  checkLayers(normalized, context, out);
  checkCaptions(normalized, out, normalized.mode);
  checkAudio(normalized, context, out);
  assignIds(normalized, out);

  const ok = errors.length === 0;
  return {
    ok,
    errors,
    warnings,
    infos,
    summary: ok ? summarise(normalized, context) : '',
    normalized: ok ? normalized : null,
  };
}
