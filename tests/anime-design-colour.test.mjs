// tests/anime-design-colour.test.mjs - a design word must reach the drawing code.
// Run with: node tests/anime-design-colour.test.mjs

import assert from 'node:assert/strict';
import { splitDesignPhrase, paramsFromCharacter } from '../js/anime/character-design.js';
import { drawDetailedCharacter } from '../js/anime/character-art.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// --- the splitter -------------------------------------------------------

test('English phrase keeps colour and style', () => {
  assert.deepEqual(splitDesignPhrase('short black, side part'), { colour: '#2a2230', style: 'short', rest: 'side part' });
});

test('Hinglish colour is understood', () => {
  assert.equal(splitDesignPhrase('kaala').colour, '#2a2230');
  assert.equal(splitDesignPhrase('lal baal').colour, '#c0392b');
});

test('Devanagari colour is understood', () => {
  assert.equal(splitDesignPhrase('काला').colour, '#2a2230');
  assert.equal(splitDesignPhrase('हरा').colour, '#4f9a5c');
});

test('a hex code is accepted', () => {
  assert.equal(splitDesignPhrase('#223344').colour, '#223344');
});

test('no colour word gives an empty colour', () => {
  assert.equal(splitDesignPhrase('long').colour, '');
  assert.equal(splitDesignPhrase('long').style, 'long');
});

test('no style word gives an empty style', () => {
  assert.equal(splitDesignPhrase('black').style, '');
});

test('an unknown word is ignored', () => {
  assert.deepEqual(splitDesignPhrase('zebra'), { colour: '', style: '', rest: 'zebra' });
});

test('an empty phrase gives nothing', () => {
  assert.deepEqual(splitDesignPhrase(''), { colour: '', style: '', rest: '' });
});

// --- params from a character -------------------------------------------

test('HAIR: black gives black hair, not pink', () => {
  const params = paramsFromCharacter({ hairStyle: 'black', clothing: 'blue kurta' });
  assert.equal(params.hair, '#2a2230');
  assert.equal(params.outfit, '#3f6fd0');
});

test('short red gives red hair and a short style', () => {
  const params = paramsFromCharacter({ hairStyle: 'short red' });
  assert.equal(params.hair, '#c0392b');
  assert.ok(['short', 'bob'].includes(params.hairStyle), params.hairStyle);
});

test('no hair words gives the neutral hair, never pink', () => {
  const params = paramsFromCharacter({ clothing: 'kurta' });
  assert.equal(params.hair, '#3a2a22');
  assert.notEqual(params.hair, '#f2a0c0');
  assert.notEqual(params.outfit, '#4a6fd4');
});

test('a saved look still wins over words', () => {
  const params = paramsFromCharacter({ hairStyle: 'black', look: { hairColour: '#123456', clothing: '#654321' } });
  assert.equal(params.hair, '#123456');
  assert.equal(params.outfit, '#654321');
});

test('a missing design is still the muted grey', () => {
  const params = paramsFromCharacter({ id: 'X' });
  assert.equal(params.missingDesign, true);
  assert.equal(params.hair, '#8d8d8d');
  assert.equal(params.outfit, '#a5a5a5');
});

// --- a recording 2D context: did the colour reach the drawing code? -----

function recordingContext() {
  const fills = [];
  const noop = () => {};
  const ctx = {
    canvas: { width: 1280, height: 720 },
    save: noop, restore: noop, translate: noop, rotate: noop, scale: noop, transform: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, bezierCurveTo: noop,
    quadraticCurveTo: noop, arc: noop, ellipse: noop, rect: noop, fill: noop, stroke: noop,
    clip: noop, fillRect: noop, strokeRect: noop, fillText: noop, strokeText: noop,
    setLineDash: noop, clearRect: noop, drawImage: noop, roundRect: noop, arcTo: noop,
    setTransform: noop, resetTransform: noop, createPattern: () => null,
    measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    set fillStyle(value) { fills.push(String(value)); this._fill = value; },
    get fillStyle() { return this._fill; },
    strokeStyle: '#000', lineWidth: 1, font: '10px sans-serif', textAlign: 'center',
    globalAlpha: 1, lineCap: 'round', lineJoin: 'round',
  };
  return { ctx, fills };
}

function drawWith(params) {
  const { ctx, fills } = recordingContext();
  drawDetailedCharacter(ctx, { expression: 'neutral', mouth: 'closed' }, { look: params.look, hair: params.hair, outfit: params.outfit, skin: params.skin, eye: params.eye, missingDesign: params.missingDesign, detailed: true, poseId: 'standing_neutral', time: 0, seed: 1 });
  return fills;
}

function near(hexA, hexB, tolerance) {
  const a = hexA.replace('#', ''); const b = hexB.replace('#', '');
  const pa = [0, 2, 4].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [0, 2, 4].map((i) => parseInt(b.slice(i, i + 2), 16));
  return Math.abs(pa[0] - pb[0]) + Math.abs(pa[1] - pb[1]) + Math.abs(pa[2] - pb[2]) <= tolerance;
}

test('the black hair colour reaches the drawing code', () => {
  const fills = drawWith(paramsFromCharacter({ hairStyle: 'black', clothing: 'blue kurta' }));
  assert.ok(fills.some((c) => near(c, '#2a2230', 30)), 'no dark hair fill: ' + fills.slice(0, 8).join(','));
  assert.ok(!fills.some((c) => near(c, '#f2a0c0', 30)), 'pink was used for a black-haired character');
});

test('the red hair colour reaches the drawing code', () => {
  const fills = drawWith(paramsFromCharacter({ hairStyle: 'short red' }));
  assert.ok(fills.some((c) => near(c, '#c0392b', 30)), 'no red hair fill');
});

test('a missing design draws no pink anywhere', () => {
  const fills = drawWith(paramsFromCharacter({ id: 'X' }));
  assert.ok(!fills.some((c) => near(c, '#f2a0c0', 30)), 'pink used for a missing design');
  assert.ok(fills.some((c) => near(c, '#8d8d8d', 30)), 'muted hair fill missing');
});

console.log('\n' + count + ' tests passed');
