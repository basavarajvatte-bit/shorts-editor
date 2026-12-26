// dialogue-engine.js - multilingual dialogue: parsing "Speaker: "line""
// scripts, language detection, timing and the lip-sync mouth curve.
// Pure JavaScript: every rule is testable in Node.

export const LANGUAGES = ['hi', 'hinglish', 'en'];

const HINGLISH_WORDS = ['tum', 'main', 'mai', 'hoon', 'hun', 'kya', 'kaise', 'kahan', 'yahan', 'nahi', 'nahin',
  'aap', 'tumse', 'mujhe', 'teri', 'mera', 'hamara', 'acha', 'achha', 'theek', 'thik', 'bolo', 'chalo', 'aaya',
  'aayi', 'gaya', 'gayi', 'hai', 'ho', 'ka', 'ki', 'ke', 'se', 'ko', 'ne', 'aur', 'bhi', 'toh', 'phir', 'kab',
  'kyun', 'kyon', 'yaar', 'bhai', 'bahut', 'thoda'];

// Which language is this line? Devanagari -> Hindi, Hinglish words -> hinglish,
// otherwise English.
export function detectLanguage(text) {
  const s = String(text || '');
  if (/[\u0900-\u097f]/.test(s)) return 'hi';
  const words = s.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean);
  const hits = words.filter((w) => HINGLISH_WORDS.includes(w)).length;
  if (words.length && hits / words.length >= 0.25) return 'hinglish';
  return 'en';
}

// Reads lines written as:  Name: "text"   or   Name: text
export function parseDialogueLines(text) {
  const out = [];
  const lines = String(text || '').split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const match = trimmed.match(/^([A-Za-z\u0900-\u097f][A-Za-z\u0900-\u097f .'-]{0,30}?)\s*:\s*(.+)$/);
    if (!match) return;
    const speaker = match[1].trim();
    let body = match[2].trim();
    body = body.replace(/^["“']|["”']$/g, '').trim();
    if (!body) return;
    out.push({ index: out.length, speaker, text: body, language: detectLanguage(body), sourceLine: index });
  });
  return out;
}

// Rough spoken length of a line: about 2.6 words per second, with pauses for
// punctuation. Used when no real audio duration is available.
export function estimateLineDuration(text) {
  const s = String(text || '').trim();
  if (!s) return 0;
  const words = s.split(/\s+/).filter(Boolean).length;
  const pauses = (s.match(/[,;:.!?।]/g) || []).length;
  return Math.max(0.9, Number((words * 0.38 + pauses * 0.18).toFixed(2)));
}

// Gives every dialogue line in a plan real start/end times inside its scene.
// Lines never overlap: each one starts where the previous one ended.
export function timeDialogue(scenes) {
  const warnings = [];
  return (Array.isArray(scenes) ? scenes : []).map((scene) => {
    const lines = Array.isArray(scene.dialogue) ? scene.dialogue : [];
    if (!lines.length) return { ...scene, dialogue: [] };
    const total = lines.reduce((sum, line) => sum + estimateLineDuration(line.text), 0);
    const span = Math.max(0.5, (scene.end - scene.start) * 0.85);
    const scale = total > span ? span / total : 1;
    let cursor = scene.start;
    const timed = lines.map((line) => {
      const duration = Math.max(0.6, estimateLineDuration(line.text) * scale);
      const start = Number(cursor.toFixed(2));
      const end = Number((cursor + duration).toFixed(2));
      cursor = end;
      if (!line.speaker) warnings.push('A dialogue line has no speaker: "' + String(line.text).slice(0, 24) + '"');
      return { ...line, start, end, duration, language: line.language || detectLanguage(line.text) };
    });
    return { ...scene, dialogue: timed };
  });
}

// The line that is being spoken at a time (or null).
export function activeLineAt(scenes, time) {
  const t = Number(time) || 0;
  for (const scene of scenes || []) {
    for (const line of scene.dialogue || []) {
      if (line.start !== undefined && t >= line.start && t < line.end) return { scene, line };
    }
  }
  return null;
}

// Mouth opening (0..1) for a line at a time. This is a TEXT-TIMING
// approximation: syllables are counted from the words, there is no audio
// analysis. Deterministic for the same time.
export function mouthOpenAt(line, time) {
  if (!line || line.start === undefined) return 0;
  const t = Number(time) || 0;
  if (t < line.start || t >= line.end) return 0;
  const words = String(line.text || '').split(/\s+/).filter(Boolean);
  const syllables = Math.max(1, words.reduce((sum, w) => sum + Math.max(1, Math.round(w.replace(/[^A-Za-z\u0900-\u097f]/g, '').length / 3)), 0));
  const progress = (t - line.start) / Math.max(0.01, line.end - line.start);
  const cycle = Math.sin(Math.PI * progress * syllables * 2);
  // pauses (comma, full stop) close the mouth for a moment
  const pauseZone = /[,;:.!?।]/.test(String(line.text || '').slice(Math.floor(progress * String(line.text || '').length), Math.floor(progress * String(line.text || '').length) + 1));
  const base = Math.max(0, cycle);
  return Number((pauseZone ? base * 0.15 : base * 0.9).toFixed(3));
}

// A tiny viseme label from the mouth opening (used for debugging / UI).
export const VISEMES = ['rest', 'closed', 'open', 'wide', 'rounded'];
export function visemeAt(mouthOpen) {
  const v = Number(mouthOpen) || 0;
  if (v <= 0.05) return 'closed';
  if (v < 0.3) return 'rest';
  if (v < 0.55) return 'open';
  if (v < 0.8) return 'wide';
  return 'rounded';
}
