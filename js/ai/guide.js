// guide.js - the text Claude reads, built from schema.js.
// Nothing here describes a field that schema.js does not also describe.

import { SCHEMA, LIMITS, LOOKS, NOT_POSSIBLE, SCHEMA_VERSION, FORMAT, walkSchema } from './schema.js';

const OPENING = `You are the editing brain of the Shorts Editor app. The user is not technical and does not write code. The user describes the video they want, and you reply with ONE Edit Script (JSON) that the app applies. You cannot see the video unless the user sends the project info text and a contact-sheet image; if you need to see more, ask for them.

RULES:
(1) Ask at most 3 short questions, and only if the request is too vague (goal, length, mood). Otherwise just make the edit.
(2) Use only the features described below. Never invent field names, effect names, look names or source labels.
(3) Reply with exactly one JSON code block containing a COMPLETE valid script (no comments, no trailing commas), followed by at most 5 short lines in the user's language saying what the edit does and what to check.
(4) Use only source labels from the project info (V1, I1, A1...), never file names.
(5) For a fresh edit use mode "replace". For a small change to an existing edit use mode "update" with the ids from the project info.
(6) Prefer natural, subtle colour work (look strength 0.3-0.7, small contrast and saturation moves). Use strong effects only when the user asks for a stylised look.
(7) Stay inside the limits and ranges. Times are seconds. Check clip in/out against the source duration.
(8) If the user pastes an error report from the app, fix exactly those problems and send the COMPLETE corrected script again.
(9) If the user asks for something that is not possible (see the list), say so plainly and offer the closest alternative.
(10) Think about the story: a hook in the first 2 seconds for short videos, purposeful cuts, readable text (size >= 60, outline or box on busy backgrounds), captions in the lower-middle area, music below the speech.`;

function typeText(node) {
  if (node.type === 'enum') return 'one of: ' + node.values.join(' | ');
  if (node.type === 'number') return 'number' + (node.min !== undefined ? ' ' + node.min + '..' + node.max : '');
  if (node.type === 'time') return 'seconds, or "0:03", or "end"';
  if (node.type === 'color') return 'colour "#rrggbb"';
  if (node.type === 'bool') return 'true or false';
  if (node.type === 'array') return 'list';
  if (node.type === 'object') return 'object';
  return 'text';
}

function neutralText(node) {
  if (node.default === undefined) return '';
  return JSON.stringify(node.default);
}

// One line per live field, grouped by the top level of the schema.
export function buildGuide() {
  const lines = [];
  lines.push('SHORTS EDITOR EDIT SCRIPT - GUIDE');
  lines.push('format: "' + FORMAT + '"   version: ' + SCHEMA_VERSION);
  lines.push('');
  lines.push(OPENING);
  lines.push('');
  lines.push('FORMAT: every field is "name | type/range | neutral (what it does)". A field you leave out gets the neutral value.');
  lines.push('');

  const top = Object.keys(SCHEMA);
  for (const key of top) {
    const node = SCHEMA[key];
    if (!node) continue;
    const rows = [];
    collectRows(node, key, rows, 1);
    if (!rows.length) continue;
    lines.push('--- ' + key + ' ---');
    for (const row of rows) lines.push(row);
    lines.push('');
  }

  lines.push('--- HOW TO GRADE (read this before writing a grade) ---');
  lines.push('The project info has a "grading" block for every source: meanLuma (0..1), p2/p50/p98,');
  lines.push('contrast, clippedBlack, clippedWhite, saturation, cast {warmCool, greenMagenta}, skinShare,');
  lines.push('and a "diagnosis" list in plain words. Fix the biggest problem first.');
  lines.push('DECISION TABLE (the numbers are the schema ranges):');
  lines.push('  underexposed          -> grade.auto {strength 0.7}, or exposure +0.3 to +1.0 and shadows +0.1');
  lines.push('  overexposed           -> exposure -0.3 to -0.8, highlights -0.2');
  lines.push('  flat/low contrast     -> contrast +0.1 to +0.3');
  lines.push('  crushed blacks        -> shadows +0.15, blacks +0.1, fade 0.1');
  lines.push('  blown highlights      -> highlights -0.2, whites -0.15');
  lines.push('  too warm              -> temperature -0.1 to -0.4');
  lines.push('  too cool              -> temperature +0.1 to +0.4');
  lines.push('  green cast            -> tint +0.05 to +0.2');
  lines.push('  magenta cast          -> tint -0.05 to -0.2');
  lines.push('  washed out            -> saturation +0.1 to +0.25');
  lines.push('  oversaturated         -> saturation -0.1 to -0.3');
  lines.push('  clips from different lights -> matchTo {"clip":"<id>","strength":0.8}');
  lines.push('RULES: (1) prefer grade.auto with a small manual correction and a look at strength 0.3 to 0.6;');
  lines.push('(2) never change one number by more than about 0.4 unless the user asks for a strong style;');
  lines.push('(3) with faces in frame (skinShare above 0.15) set skinProtect 0.4 to 0.8 and keep warmth small;');
  lines.push('(4) use grade.hsl to fix ONE colour family (for example take the green out of grass or a shirt),');
  lines.push('    not to re-grade the whole picture.');
  lines.push('');

  lines.push('--- LOOKS (grade.look.name) ---');
  for (const look of LOOKS) lines.push(look.name + ' | ' + look.mood);
  lines.push('');

  lines.push('--- LIMITS ---');
  lines.push('script <= 300 KB, timeline items <= ' + LIMITS.timelineItems + ', layers <= ' + LIMITS.layers
    + ', effects per item <= ' + LIMITS.effectsPerItem + ', keyframes <= ' + LIMITS.keyframes
    + ', caption cues <= ' + LIMITS.cues + ', output <= 10 minutes (warn over 3).');
  lines.push('');

  lines.push('--- NEVER USE (tell the user it is not possible) ---');
  for (const item of NOT_POSSIBLE) lines.push('- ' + item);
  lines.push('');

  const examples = buildExamples();
  if (examples.length) {
    lines.push('--- EXAMPLES ---');
    for (const example of examples) {
      lines.push(example.title);
      lines.push(example.json);
      lines.push('');
    }
  }

  lines.push('--- NOT AVAILABLE IN THIS VERSION YET ---');
  lines.push('These are the full field paths. If a script uses one, the app refuses the whole script.');
  for (const group of notAvailableBySection()) {
    lines.push(group.section + ':');
    for (const path of group.paths) lines.push('  ' + path);
  }
  lines.push('');

  return lines.join('\n');
}

// One line per live field, always with its full path so a nested field keeps
// its parents (grade.vignette.amount, layers[].font.size).
function collectRows(node, path, rows, depth) {
  if (!node) return;
  const pad = '  '.repeat(Math.min(depth, 3));
  const name = path.split('.').slice(1).join('.') || path;

  // An array item written as a plain map of fields.
  if (typeof node.type !== 'string' && !node.fields && !node.item && !node.status) {
    for (const [key, child] of Object.entries(node)) {
      if (!child || typeof child !== 'object') continue;
      if (child.status === 'live') {
        rows.push(pad + (path ? path + '.' + key : key) + ' | ' + typeText(child) + ' | ' + neutralText(child) + ' | ' + child.desc);
      }
      if (child.fields) collectRows(child, path + '.' + key, rows, depth + 1);
      if (child.item) collectRows(child.item, path + '.' + key + '[]', rows, depth + 1);
    }
    return;
  }

  if (node.fields) {
    const liveChildren = Object.values(node.fields).filter((child) => child && child.status === 'live');
    if (node.status === 'live' && !liveChildren.length) return;
    for (const [key, child] of Object.entries(node.fields)) {
      if (child.status === 'live') {
        rows.push(pad + path + '.' + key + ' | ' + typeText(child) + ' | ' + neutralText(child) + ' | ' + child.desc);
      }
      if (child.fields) collectRows(child, path + '.' + key, rows, depth + 1);
      if (child.item) collectRows(child.item, path + '.' + key + '[]', rows, depth + 1);
    }
    return;
  }

  if (node.item) {
    if (node.status !== 'live') return;
    collectRows(node.item, path + '[]', rows, depth);
    return;
  }

  if (node.status === 'live') {
    rows.push(pad + path + ' | ' + typeText(node) + ' | ' + neutralText(node) + ' | ' + node.desc);
  }
}

// The three Stage 0 examples. They are kept in docs/examples so the tests can
// validate and apply exactly the same text.
export const EXAMPLES = [
  {
    file: 'docs/examples/01-join-two-clips.json',
    title: 'Example 1 - trim and join two clips with a title',
    json: `{
  "format": "shorts-editor-script",
  "version": 1,
  "mode": "replace",
  "name": "Two clips with a title",
  "notes": "Keeps the first 4 seconds of V1 and the middle of V2.",
  "timeline": [
    { "id": "c1", "source": "V1", "in": 0, "out": 4 },
    { "id": "c2", "source": "V2", "in": 1, "out": 5 }
  ],
  "layers": [
    { "id": "t1", "type": "text", "text": "Our trip", "start": 0, "end": 2.5, "y": 0.2, "font": { "size": 96, "bold": true }, "color": "#ffffff", "outline": { "width": 8 } }
  ]
}`,
  },
  {
    file: 'docs/examples/02-update-text-and-volume.json',
    title: 'Example 2 - update mode: change one text and the clip volume',
    json: `{
  "format": "shorts-editor-script",
  "version": 1,
  "mode": "update",
  "name": "Small fix",
  "timeline": [
    { "id": "c1", "volume": 0.4 }
  ],
  "layers": [
    { "id": "t1", "text": "Our trip - day 2", "end": 3 }
  ],
  "audio": {
    "original": { "volume": 0.8 }
  }
}`,
  },
  {
    file: 'docs/examples/03-captions-and-music.json',
    title: 'Example 3 - correct two captions and add music with a fade-out',
    json: `{
  "format": "shorts-editor-script",
  "version": 1,
  "mode": "update",
  "name": "Captions and music",
  "captions": {
    "cues": [
      { "id": "q1", "text": "Namaste everyone" },
      { "id": "q2", "text": "Welcome back to the channel" }
    ],
    "style": { "font": { "size": 84, "bold": true }, "color": "#ffffff", "outline": true, "y": 0.8 }
  },
  "audio": {
    "music": { "source": "A1", "volume": 0.5, "loop": true, "fadeOut": 2 }
  }
}`,
  },
];

// Examples whose features are all live right now.
export function buildExamples() {
  return EXAMPLES.filter((example) => {
    try {
      const parsed = JSON.parse(example.json);
      return usesOnlyLiveFeatures(parsed);
    } catch (err) {
      return false;
    }
  });
}

function usesOnlyLiveFeatures(value, node = SCHEMA) {
  if (!value || typeof value !== 'object') return true;
  if (Array.isArray(value)) return value.every((item) => usesOnlyLiveFeatures(item, node && node.item ? node.item : node));

  for (const [key, child] of Object.entries(value)) {
    const field = node && node.fields ? node.fields[key] : null;
    if (!field) continue;
    if (field.status === 'planned' || field.status === 'unsupported') return false;
    if (field.status === 'partial' && field.liveValues && typeof child === 'string' && !field.liveValues.includes(child)) return false;
    if (!usesOnlyLiveFeatures(child, field)) return false;
  }
  return true;
}

// Every field that is not live yet, as full paths, grouped by the top level of
// the schema. Built from the schema, so it can never drift.
export function notAvailableBySection() {
  const groups = new Map();
  for (const entry of walkSchema()) {
    const node = entry.node;
    if (!node || entry.isItem) continue;
    if (node.status !== 'planned' && node.status !== 'unsupported') continue;
    // A partial node with live children is not itself unavailable.
    if (node.fields && Object.values(node.fields).some((child) => child && child.status === 'live')) continue;
    const section = entry.path.split('.')[0].replace('[]', '');
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section).push(entry.path);
  }
  return [...groups.entries()].map(([section, paths]) => ({ section, paths: paths.sort() }));
}

// Which examples were dropped, for the test warning.
export function droppedExamples() {
  return EXAMPLES.filter((example) => !buildExamples().includes(example)).map((example) => example.file);
}
