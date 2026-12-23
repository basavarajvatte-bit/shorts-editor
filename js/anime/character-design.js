// character-design.js - turn a registered character into renderer parameters,
// and draw it with an expression. Pure apart from the drawing itself.

import { applyExpression, expressionNumbers } from './expression-system.js';
import { lookNumbers, blankLook } from './character-look.js';

const COLOUR_WORDS = {
  black: '#2a2230', brown: '#6b4a34', blonde: '#e8c37a', blue: '#3f6fd0', green: '#4f9a5c',
  red: '#c0392b', pink: '#f2a0c0', purple: '#8b5cf6', white: '#f2f2f5', grey: '#9a9aa8',
  gray: '#9a9aa8', orange: '#e08a3c', silver: '#c8c8d0', golden: '#e0b64a', yellow: '#ffd24a',
  teal: '#3fb8c8', maroon: '#7a2a3a', navy: '#26365e', cream: '#f4e8d0', olive: '#6b7a3a',
  // Hinglish
  kala: '#2a2230', kaala: '#2a2230', safed: '#f2f2f5', lal: '#c0392b', laal: '#c0392b',
  bhura: '#6b4a34', bhoora: '#6b4a34', neela: '#3f6fd0', hara: '#4f9a5c', peela: '#ffd24a',
  sunehra: '#e0b64a', gulabi: '#f2a0c0',
  // Devanagari
  'काला': '#2a2230', 'काळा': '#2a2230', 'सफेद': '#f2f2f5', 'लाल': '#c0392b',
  'भूरा': '#6b4a34', 'नीला': '#3f6fd0', 'हरा': '#4f9a5c', 'पीला': '#ffd24a',
  'सुनहरा': '#e0b64a', 'गुलाबी': '#f2a0c0', 'स्लेटी': '#9a9aa8', 'नारंगी': '#e08a3c',
};

// Style words a person can write for hair.
const HAIR_STYLE_WORDS = ['short', 'long', 'bob', 'bald', 'chin-length', 'chin', 'bun', 'braid',
  'curly', 'straight', 'ponytail', 'छोटे', 'लंबे'];

// Splits a design phrase into the one colour and the one style it names, so
// "HAIR: black" keeps its colour instead of falling back to a default.
export function splitDesignPhrase(text) {
  const raw = String(text || '').trim();
  if (!raw) return { colour: '', style: '', rest: '' };
  const lower = raw.toLowerCase();
  const tokens = lower.split(/[\s,;/]+/).filter(Boolean);
  const devanagariTokens = raw.split(/[\s,;/]+/).filter(Boolean);

  let colour = '';
  let style = '';
  const rest = [];

  for (let index = 0; index < tokens.length; index++) {
    const word = tokens[index];
    const original = devanagariTokens[index] || word;
    if (!colour) {
      if (/^#[0-9a-f]{3,6}$/.test(word)) { colour = word; continue; }
      if (COLOUR_WORDS[word]) { colour = COLOUR_WORDS[word]; continue; }
      if (COLOUR_WORDS[original]) { colour = COLOUR_WORDS[original]; continue; }
    }
    if (!style && HAIR_STYLE_WORDS.includes(word)) { style = word === 'chin' ? 'chin-length' : word; continue; }
    if (!style && HAIR_STYLE_WORDS.includes(original)) { style = original; continue; }
    rest.push(original);
  }
  return { colour, style, rest: rest.join(' ').trim() };
}

// The first colour word in a description, as a hex value.
export function colourFrom(text, fallback) {
  const words = String(text || '').toLowerCase().split(/[^a-z#0-9]+/).filter(Boolean);
  for (const word of words) {
    if (word.startsWith('#') && /^#[0-9a-f]{3,6}$/.test(word)) return word;
    if (COLOUR_WORDS[word]) return COLOUR_WORDS[word];
  }
  return fallback;
}

export function hairStyleFrom(text) {
  const value = String(text || '').toLowerCase();
  if (/bob|short|chin/.test(value)) return 'bob';
  return 'long';
}

// The renderer parameters for a character.
export function paramsFromCharacter(character, base = {}) {
  const skin = colourFrom(character && character.skinTone, base.skin || '#f7d9c4');
  const look = { ...blankLook(), ...((character && character.look) || {}) };
  // The look wins when it is given, so a designed character is drawn as designed.
  const wordStyle = splitDesignPhrase(character && character.hairStyle).style;
  const hairStyle = look.hairStyle && look.hairStyle !== 'long'
    ? (look.hairStyle === 'bald' ? 'long' : look.hairStyle)
    : (hairStyleFrom(character && character.hairStyle) !== 'long'
      ? hairStyleFrom(character && character.hairStyle)
      : (wordStyle || 'long'));

  // A character with no saved design must not be dressed up as a real one.
  const savedLook = (character && character.look) || null;
  // Resolve the colours once, then hand the same values to the renderer inside
  // `look`. Before this, `look` always carried the blank pink defaults, so a
  // character described in words was drawn pink and a missing design was too.
  // The registry stores "HAIR: black" in hairStyle, so the colour word has to
  // be read from both fields. A saved look still wins, and a design with no
  // colour word gets a neutral colour instead of the old pink and blue.
  const NEUTRAL_HAIR = '#3a2a22';
  const NEUTRAL_OUTFIT = '#6b5540';
  const fromColourField = splitDesignPhrase(character && character.hairColour).colour;
  const fromStyleField = splitDesignPhrase(character && character.hairStyle).colour;
  const savedHair = savedLook && savedLook.hairColour ? savedLook.hairColour : '';
  const wordHair = savedHair || fromColourField || fromStyleField || NEUTRAL_HAIR;
  const savedCloth = savedLook && savedLook.clothing ? savedLook.clothing : '';
  const wordOutfit = savedCloth || splitDesignPhrase(character && character.clothing).colour || NEUTRAL_OUTFIT;
  const wordEye = (savedLook && savedLook.eyeColour) || colourFrom(character && character.eyeColour, look.eyeColour || '#3fb8c8');
  const wordSkin = (savedLook && savedLook.skinTone) || colourFrom(character && character.skinTone, look.skinTone || skin);
  const resolved = hasSavedDesignNow(character, savedLook)
    ? { hair: wordHair, eye: wordEye, skin: wordSkin, outfit: wordOutfit }
    : { hair: '#8d8d8d', eye: '#6f6f6f', skin: '#d8d8d8', outfit: '#a5a5a5' };
  look.hairColour = resolved.hair;
  look.eyeColour = resolved.eye;
  look.skinTone = resolved.skin;
  look.clothing = resolved.outfit;
  // A design can come from a saved look or from the words used to describe the
  // character. Only a character with neither is a missing design.
  const hasSavedDesign = hasSavedDesignNow(character, savedLook);

  return {
    seed: Number(base.seed) || 20260101,
    missingDesign: !hasSavedDesign,
    hairStyle,
    bald: look.hairStyle === 'bald',
    hair: resolved.hair,
    eye: resolved.eye,
    skin: resolved.skin,
    outfit: resolved.outfit,
    ribbon: colourFrom(character && character.accessories, '#ffd24a'),
    lookNumbers: lookNumbers(look),
    openCollar: look.collar === 'open',
    // A character with a full look is drawn by character-art.js.
    detailed: true,
    look,
    turn: Number(base.turn) || 0,
    // The rig needs to know which pose and which moment it is drawing.
    time: Number(base.time) || 0,
  };
}

// Draws one character at a place on the canvas, with an expression.
// drawCharacter is passed in, so this file stays free of the renderer.
export function drawDesign(ctx, drawCharacter, character, pose, options = {}) {
  const expression = options.expression || (character && character.defaultExpression) || 'neutral';
  const params = options.params || paramsFromCharacter(character, options.base);
  const x = options.x === undefined ? 180 : options.x;
  const y = options.y === undefined ? 400 : options.y;
  const scale = options.scale === undefined ? 1 : options.scale;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(-180, -400);
  drawCharacter(ctx, applyExpression(pose, expression), params);
  ctx.restore();

  return { expression, params };
}

// What the renderer cannot show, so the page can say so plainly.
export function designLimitations(character) {
  const limits = [];
  if (character && character.footwear) limits.push('footwear is kept in the design but not drawn yet');
  if (character && character.heightCategory) limits.push('height is kept as a note, the body is one shape for now');
  if (character && character.bodyProportions) limits.push('body proportions are kept as a note');
  if (character && character.age) limits.push('age is kept as a note');
  if (character && character.voice) limits.push('the voice description is kept for the audio step');
  return limits;
}

// A design exists when the character has a saved look or was described in words.
function hasSavedDesignNow(character, savedLook) {
  const DESIGN_WORDS = ['hairStyle', 'hairColour', 'eyeColour', 'skinTone', 'clothing', 'accessories', 'footwear'];
  return !!((savedLook && Object.keys(savedLook).length)
    || DESIGN_WORDS.some((key) => character && character[key]));
}
