// anime-script.js - AnimeScript API v1: the contract between the AI prompt,
// the pasted code, the sandboxed runtime and the tests. Pure: no DOM here.

import { HANUMAN_SAMPLE } from './hanuman-sample.js';

export const API_VERSION = 'v1';

export const EXPRESSIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'scared', 'crying'];
export const POSES = ['standing', 'walking', 'running', 'jumping', 'sitting', 'turning', 'looking_left', 'looking_right', 'talking', 'waving'];

export const API_FUNCTIONS = [
  { name: 'createScene', call: "api.createScene('S1', { start: 0, end: 5 })", what: 'adds a scene with its time range' },
  { name: 'createBackground', call: "api.createBackground({ sky: ['#87ceeb', '#e0f7ff'], ground: '#6ab04c', hills: true })", what: 'sets the scene background' },
  { name: 'createCharacter', call: "api.createCharacter({ name: 'Ravi', skin: '#f2c9a0', hair: '#222', shirt: '#e74c3c', pants: '#34495e', x: 0.35, scale: 1 })", what: 'adds a character (x is 0..1 across the frame)' },
  { name: 'setExpression', call: "api.setExpression('Ravi', 'happy')", what: 'changes the face: ' + EXPRESSIONS.join(', ') },
  { name: 'setPose', call: "api.setPose('Ravi', 'walking')", what: 'changes the body pose: ' + POSES.join(', ') },
  { name: 'moveCharacter', call: "api.moveCharacter('Ravi', { fromX: 0.2, toX: 0.7, start: 0, end: 4 })", what: 'walks a character across the frame' },
  { name: 'speakDialogue', call: "api.speakDialogue('Ravi', 'Hello!', 1, 3)", what: 'shows a speech bubble for a time range' },
  { name: 'drawText', call: "api.drawText('Scene 1', 0.5, 0.1)", what: 'draws on-screen text at a 0..1 position' },
  { name: 'camera', call: "api.camera({ zoom: 1.2, x: 0.5, y: 0.5, start: 0, end: 4 })", what: 'zooms or pans the camera' },
  { name: 'transition', call: "api.transition('fade', 2.5)", what: 'fades between scenes at a time' },
  { name: 'drawScene', call: 'api.drawScene(ctx, time)', what: 'draws the whole frame for a time (call it inside renderAnime)' },
];

export const SAMPLE_CODE = {
  talking: `// Sample 1 - one character talking
function createAnime(api) {
  api.createScene('S1', { start: 0, end: 6 });
  api.createBackground({ sky: ['#87ceeb', '#dff3ff'], ground: '#6ab04c' });
  api.createCharacter({ name: 'Ravi', skin: '#f2c9a0', hair: '#1f1f1f', shirt: '#e74c3c', pants: '#34495e', x: 0.5, scale: 1.1 });
  api.setPose('Ravi', 'talking');
  api.speakDialogue('Ravi', 'Hello! Aaj hum ek nayi kahani shuru karte hain.', 0.5, 4.5);
  api.setExpression('Ravi', 'happy');
  api.drawText('Scene 1', 0.5, 0.08);
}

function renderAnime(ctx, time, api) {
  api.drawScene(ctx, time);
}
`,
  conversation: `// Sample 2 - two characters having a conversation
function createAnime(api) {
  api.createScene('S1', { start: 0, end: 8 });
  api.createBackground({ sky: ['#ffd89b', '#19547b'], ground: '#7f8c8d' });
  api.createCharacter({ name: 'Meera', skin: '#f7d9c4', hair: '#3a2a1a', shirt: '#9b59b6', pants: '#2c3e50', x: 0.28, scale: 1 });
  api.createCharacter({ name: 'Arjun', skin: '#d9a066', hair: '#111111', shirt: '#16a085', pants: '#2c3e50', x: 0.72, scale: 1 });
  api.setPose('Meera', 'talking');
  api.setPose('Arjun', 'standing');
  api.speakDialogue('Meera', 'Tum kal aaye the?', 0.5, 3);
  api.setExpression('Meera', 'surprised');
  api.speakDialogue('Arjun', 'Haan, main kal hi aaya.', 3.2, 6);
  api.setExpression('Arjun', 'happy');
  api.setPose('Arjun', 'talking');
  api.drawText('Do dost', 0.5, 0.08);
}

function renderAnime(ctx, time, api) {
  api.drawScene(ctx, time);
}
`,
  rooftop: `// Built-in sample: The Last Promise — rooftop at sunset (20 seconds)
function createAnime(api) {
  api.createScene('LastPromise', { start: 0, end: 20 });
  api.createBackground({
    sky: ['#ffbd78', '#d97868', '#342b58'],
    ground: '#30334d',
    hills: true
  });

  api.createCharacter({
    name: 'Aarav', skin: '#d9a078', hair: '#171421',
    shirt: '#253e70', pants: '#202b40', x: 0.30, scale: 1.2
  });
  api.createCharacter({
    name: 'Meera', skin: '#f5d1b8', hair: '#38251e',
    shirt: '#9b456c', pants: '#30263d', x: 0.70, scale: 1.15
  });

  api.setPose('Aarav', 'standing');
  api.setPose('Meera', 'standing');
  api.setExpression('Aarav', 'sad');
  api.setExpression('Meera', 'sad');

  api.speakDialogue('Meera', 'Aarav... mujhe jaana hoga.', 1, 4);
  api.speakDialogue('Aarav', 'Please Meera, ek baar ruk jao.', 4.5, 8);
  api.moveCharacter('Aarav', {
    fromX: 0.30, toX: 0.42, start: 8, end: 10
  });
  api.setPose('Aarav', 'talking');
  api.speakDialogue('Meera', 'Kuch vaade waqt ke saath nahi badalte.', 10.5, 15);
  api.speakDialogue('Aarav', 'Toh phir ek naya vaada karte hain.', 15.5, 19);

  api.camera({ zoom: 1.12, x: 0.5, y: 0.5, start: 5, end: 20 });
  api.drawText('THE LAST PROMISE', 0.5, 0.08);
}

function renderAnime(ctx, time, api) {
  api.drawScene(ctx, time);
}
`,
  flying: HANUMAN_SAMPLE,
  monster: `// Sample 3 - a character walks, meets a monster and reacts
function createAnime(api) {
  api.createScene('S1', { start: 0, end: 6 });
  api.createBackground({ sky: ['#2c3e50', '#8e44ad'], ground: '#1e272e', hills: true });
  api.createCharacter({ name: 'Hero', skin: '#f2c9a0', hair: '#111', shirt: '#3498db', pants: '#2c3e50', x: 0.15, scale: 1 });
  api.createCharacter({ name: 'Monster', skin: '#27ae60', hair: '#145a32', shirt: '#1e8449', pants: '#145a32', x: 0.85, scale: 1.35 });
  api.setPose('Hero', 'walking');
  api.moveCharacter('Hero', { fromX: 0.15, toX: 0.45, start: 0, end: 2.5 });
  api.setExpression('Hero', 'neutral');
  api.setExpression('Monster', 'angry');
  api.setExpression('Hero', 'surprised');
  api.setPose('Hero', 'jumping');
  api.speakDialogue('Hero', 'Arre! Ye kya hai?', 2.6, 4.5);
  api.setExpression('Hero', 'scared');
  api.setPose('Hero', 'running');
  api.moveCharacter('Hero', { fromX: 0.45, toX: 0.2, start: 3.5, end: 6 });
  api.camera({ zoom: 1.15, start: 2.5, end: 6 });
}

function renderAnime(ctx, time, api) {
  api.drawScene(ctx, time);
}
`,
};

export function sampleNames() {
  return Object.keys(SAMPLE_CODE);
}

const STORY_DEFAULTS = { title: 'My anime story', duration: 10 };

// Builds the prompt the user copies into an external AI.
export function buildPrompt(input = {}) {
  const story = String(input.story || '').trim();
  if (!story) return { ok: false, error: 'Write your story first.' };
  const title = String(input.title || '').trim() || STORY_DEFAULTS.title;
  const duration = Number(input.duration) || STORY_DEFAULTS.duration;
  const lines = [
    'You are writing JavaScript animation code for Anime Studio (AnimeScript API ' + API_VERSION + ').',
    '',
    'STORY TITLE: ' + title,
    'DURATION: about ' + duration + ' seconds',
    'STORY:',
    story,
    '',
    'Write ONE JavaScript file that defines exactly these two functions:',
    '  function createAnime(api) { ... }   // runs once: set up scenes, background, characters, actions',
    '  function renderAnime(ctx, time, api) { api.drawScene(ctx, time); }',
    'Rules:',
    '- Use ONLY these api functions:',
    ...API_FUNCTIONS.map((fn) => '    ' + fn.name + ' - ' + fn.what + '   e.g. ' + fn.call),
    '- Expressions: ' + EXPRESSIONS.join(', ') + '.',
    '- Poses: ' + POSES.join(', ') + '.',
    '- Coordinates are 0..1 across the frame. Time is in seconds, from 0 to ' + duration + '.',
    '- No fetch, no XMLHttpRequest, no eval, no imports, no alert, no document access.',
    '- Dialogue is shown as on-screen text (there is no voice audio).',
    '- Return ONLY the JavaScript code, no explanation, no markdown fences.',
    '',
    'Example of the exact shape (a different story):',
    SAMPLE_CODE.talking,
  ];
  return { ok: true, prompt: lines.join('\n'), title, duration };
}

// The checks the editor runs before the sandbox starts. These are simple, honest
// guards - the real isolation is the sandboxed iframe.
export function validateCode(code) {
  const errors = [];
  const text = String(code || '');
  if (!text.trim()) return { ok: false, errors: ['Paste the AI generated code first.'] };
  if (text.length > 200000) errors.push('This code is too long (over 200,000 characters).');
  if (!/\bfunction\s+createAnime\s*\(/.test(text)) errors.push('The code must define function createAnime(api).');
  if (!/\bfunction\s+renderAnime\s*\(/.test(text)) errors.push('The code must define function renderAnime(ctx, time, api).');
  const banned = [
    ['fetch(', 'fetch is not allowed in the animation code.'],
    ['XMLHttpRequest', 'XMLHttpRequest is not allowed in the animation code.'],
    ['eval(', 'eval is not allowed in the animation code.'],
    ['new Function', 'new Function is not allowed in the animation code.'],
    ['document.', 'document access is not allowed in the animation code.'],
    ['localStorage', 'localStorage is not allowed in the animation code.'],
    ['import(', 'import() is not allowed in the animation code.'],
  ];
  for (const [needle, message] of banned) {
    if (text.includes(needle)) errors.push(message);
  }
  return { ok: errors.length === 0, errors };
}

// Which api functions does this code actually call? Used to tell the user when
// the code calls something the API does not have.
export function unknownApiCalls(code) {
  const known = new Set(API_FUNCTIONS.map((fn) => fn.name));
  const found = new Set();
  const matches = String(code || '').matchAll(/\bapi\.([A-Za-z_$][\w$]*)/g);
  for (const match of matches) {
    if (!known.has(match[1])) found.add(match[1]);
  }
  return Array.from(found);
}
