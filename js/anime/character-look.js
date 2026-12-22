// character-look.js - the parts a character is actually drawn from.
// Pure data: draw.js reads it, nothing here touches the canvas.

export const LOOK_VERSION = 1;

export const FACE_SHAPES = ['round', 'oval', 'angular', 'square'];
export const BROW_STYLES = ['thin', 'normal', 'thick', 'angry'];
export const MOUSTACHES = ['none', 'thin', 'full', 'handlebar'];
export const BEARDS = ['none', 'stubble', 'goatee', 'full'];
export const HAIR_STYLES = ['long', 'bob', 'short', 'bald'];
export const BUILDS = ['slim', 'normal', 'broad'];

export function blankLook(overrides = {}) {
  return {
    version: LOOK_VERSION,
    faceShape: 'oval',
    jawWidth: 1,
    browStyle: 'normal',
    eyeShape: 'round',
    moustache: 'none',
    beard: 'none',
    hairStyle: 'long',
    hairColour: '#f2a0c0',
    skinTone: '#f7d9c4',
    eyeColour: '#3fb8c8',
    build: 'normal',
    shoulderWidth: 1,
    clothing: '#4a6fd4',
    clothingTrim: '#ffffff',
    collar: 'school',
    footwear: 'none',
    accessory: 'none',
    ...overrides,
  };
}

// The numbers draw.js works with, from a look.
export function lookNumbers(look) {
  const value = { ...blankLook(), ...(look || {}) };
  const jaw = value.faceShape === 'square' ? 1.18 : value.faceShape === 'angular' ? 1.06
    : value.faceShape === 'round' ? 0.94 : 1;
  const brow = value.browStyle === 'thick' ? 4.2 : value.browStyle === 'thin' ? 2
    : value.browStyle === 'angry' ? 4.6 : 3;
  const shoulder = (value.build === 'broad' ? 1.16 : value.build === 'slim' ? 0.88 : 1) * (Number(value.shoulderWidth) || 1);
  return {
    jaw: jaw * (Number(value.jawWidth) || 1),
    brow,
    shoulder,
    moustache: MOUSTACHES.includes(value.moustache) ? value.moustache : 'none',
    beard: BEARDS.includes(value.beard) ? value.beard : 'none',
    hairStyle: HAIR_STYLES.includes(value.hairStyle) ? value.hairStyle : 'long',
    faceShape: FACE_SHAPES.includes(value.faceShape) ? value.faceShape : 'oval',
  };
}

// Gabbar Singh: a rugged 1970s village outlaw, drawn in an anime style.
// Original design, not a copy of any film still or studio artwork.
export const GABBAR = {
  id: 'CHAR_GABBAR',
  name: 'Gabbar Singh',
  age: 'forties',
  gender: 'man',
  description: 'Rugged village outlaw with a cruel smile and a heavy moustache.',
  personality: 'cruel, theatrical, quick to rage',
  defaultExpression: 'evilSmile',
  defaultPose: 'standing_confident',
  voice: 'low and threatening',
  look: blankLook({
    faceShape: 'square',
    jawWidth: 1.12,
    browStyle: 'thick',
    eyeShape: 'narrow',
    moustache: 'handlebar',
    beard: 'stubble',
    hairStyle: 'short',
    hairColour: '#2b2320',
    skinTone: '#d9a86e',
    eyeColour: '#5a3a24',
    build: 'broad',
    shoulderWidth: 1.12,
    clothing: '#6b5540',
    clothingTrim: '#3a2a1c',
    collar: 'open',
    accessory: 'belt',
  }),
};

// A character record with a look, ready for the registry.
export function withLook(character, look) {
  return { ...character, look: blankLook({ ...(character && character.look), ...look }) };
}

// Which parts of a look the renderer can actually draw today.
export const DRAWN_PARTS = ['angular face with cheekbones and jaw shading', 'heavy-lidded narrow eyes',
  'thick brows', 'curled handlebar moustache with hair strokes', 'jaw stubble and chin beard',
  'hair clumps and hairline', 'ears', 'nose', 'neck and trapezius', 'chest and waist',
  'upper arms and forearms', 'hands with four fingers and a thumb', 'dhoti with folds and a waist tie',
  'shirt folds and open collar', 'lower legs and sandals', 'three-quarter view'];
export const NOT_DRAWN_PARTS = ['gripping and fist hand shapes beyond a fist spread', 'individual toes',
  'ear inner detail at three-quarter', 'cloth physics', 'accessories other than the belt'];
