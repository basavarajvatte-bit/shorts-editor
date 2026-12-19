// tests/overlayRenderer.test.mjs - tests for js/overlayRenderer.js with a fake
// canvas context that records every call.
// Run with: node tests/overlayRenderer.test.mjs

import assert from 'node:assert/strict';
import {
  drawOverlays,
  drawOverlay,
  drawSelection,
  overlayBox,
  fontString,
} from '../js/overlayRenderer.js';

let count = 0;

function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// A tiny stand-in for a 2D context. Text is measured at half the font size
// per character, which is close enough to test wrapping.
function fakeContext() {
  const calls = [];
  const ctx = {
    calls,
    font: '10px sans-serif',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: '',
    miterLimit: 10,
    textAlign: '',
    textBaseline: '',
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    beginPath() { calls.push(['beginPath']); },
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    fill() { calls.push(['fill']); },
    strokeRect(x, y, w, h) { calls.push(['strokeRect', x, y, w, h]); },
    setLineDash(dash) { calls.push(['setLineDash', dash]); },
    fillText(text, x, y) { calls.push(['fillText', text, x, y]); },
    strokeText(text, x, y) { calls.push(['strokeText', text, x, y]); },
    measureText(text) {
      const match = this.font.match(/(\d+)px/);
      const size = match ? Number(match[1]) : 16;
      return { width: String(text).length * size * 0.5 };
    },
  };
  return ctx;
}

function overlay(extra = {}) {
  return {
    id: 'txt-1',
    text: 'Hello',
    start: 1,
    end: 2,
    x: 0.5,
    y: 0.5,
    size: 72,
    color: '#ffffff',
    family: 'sans-serif',
    bold: false,
    italic: false,
    outline: true,
    box: false,
    ...extra,
  };
}

const of = (ctx, kind) => ctx.calls.filter((c) => c[0] === kind);
const W = 1080;
const H = 1920;

test('nothing is drawn outside start and end', () => {
  const ctx = fakeContext();
  const list = [overlay({ start: 1, end: 2 })];

  drawOverlays(ctx, list, 0.5, W, H);
  assert.equal(of(ctx, 'fillText').length, 0, 'before start');
  assert.equal(of(ctx, 'strokeText').length, 0, 'before start');

  drawOverlays(ctx, list, 2, W, H);
  assert.equal(of(ctx, 'fillText').length, 0, 'at end (end is exclusive)');

  drawOverlays(ctx, list, 1, W, H);
  assert.equal(of(ctx, 'fillText').length, 1, 'at start');
  assert.equal(of(ctx, 'fillText')[0][1], 'Hello');
});

test('the outline is drawn before the fill', () => {
  const ctx = fakeContext();
  drawOverlays(ctx, [overlay({ outline: true })], 1.5, W, H);

  const strokeIndex = ctx.calls.findIndex((c) => c[0] === 'strokeText');
  const fillIndex = ctx.calls.findIndex((c) => c[0] === 'fillText');
  assert.ok(strokeIndex >= 0, 'strokeText was called');
  assert.ok(fillIndex >= 0, 'fillText was called');
  assert.ok(strokeIndex < fillIndex, 'stroke came first');
  assert.ok(ctx.lineWidth > 1, 'outline has a width');
});

test('no outline means no strokeText', () => {
  const ctx = fakeContext();
  drawOverlays(ctx, [overlay({ outline: false })], 1.5, W, H);
  assert.equal(of(ctx, 'strokeText').length, 0);
  assert.equal(of(ctx, 'fillText').length, 1);
});

test('a line break makes two fillText calls', () => {
  const ctx = fakeContext();
  drawOverlays(ctx, [overlay({ text: 'first\nsecond' })], 1.5, W, H);

  const fills = of(ctx, 'fillText');
  assert.equal(fills.length, 2);
  assert.equal(fills[0][1], 'first');
  assert.equal(fills[1][1], 'second');
  assert.ok(fills[1][3] > fills[0][3], 'the second line is lower');
  assert.equal(fills[0][2], fills[1][2], 'both lines share the centre x');
});

test('long text wraps into more than one line', () => {
  const ctx = fakeContext();
  const longText = 'aaaaaaaaaa '.repeat(10).trim(); // each word is 360px at size 72
  drawOverlays(ctx, [overlay({ text: longText })], 1.5, W, H);
  assert.ok(of(ctx, 'fillText').length > 1, 'wrapped: ' + of(ctx, 'fillText').length + ' lines');
});

test('one very long word is broken up', () => {
  const ctx = fakeContext();
  drawOverlays(ctx, [overlay({ text: 'a'.repeat(200) })], 1.5, W, H);
  const fills = of(ctx, 'fillText');
  assert.ok(fills.length > 1, 'broken into ' + fills.length + ' lines');
  for (const line of fills) assert.ok(ctx.measureText(line[1]).width <= W * 0.9 + 1);
});

test('Devanagari text is drawn without a problem', () => {
  const ctx = fakeContext();
  drawOverlays(ctx, [overlay({ text: '\u0928\u092e\u0938\u094d\u0924\u0947 Hello' })], 1.5, W, H);
  const fills = of(ctx, 'fillText');
  assert.ok(fills.length >= 1);
  assert.equal(fills[0][1], '\u0928\u092e\u0938\u094d\u0924\u0947 Hello');
});

test('the box is drawn before the text', () => {
  const ctx = fakeContext();
  drawOverlays(ctx, [overlay({ box: true })], 1.5, W, H);

  const boxIndex = ctx.calls.findIndex((c) => c[0] === 'fill');
  const fillIndex = ctx.calls.findIndex((c) => c[0] === 'fillText');
  assert.ok(boxIndex >= 0, 'the box was filled');
  assert.ok(boxIndex < fillIndex, 'box first, text on top');
});

test('no box means no fill of a rectangle', () => {
  const ctx = fakeContext();
  drawOverlays(ctx, [overlay({ box: false })], 1.5, W, H);
  assert.equal(of(ctx, 'fill').length, 0);
});

test('empty text draws nothing', () => {
  const ctx = fakeContext();
  drawOverlays(ctx, [overlay({ text: '   ' })], 1.5, W, H);
  assert.equal(of(ctx, 'fillText').length, 0);
});

test('every overlay in range is drawn, in order', () => {
  const ctx = fakeContext();
  const list = [
    overlay({ id: 'a', text: 'one', start: 0, end: 3 }),
    overlay({ id: 'b', text: 'two', start: 2, end: 5 }),
    overlay({ id: 'c', text: 'three', start: 8, end: 9 }),
  ];
  drawOverlays(ctx, list, 2.5, W, H);
  assert.deepEqual(of(ctx, 'fillText').map((c) => c[1]), ['one', 'two']);
});

test('the selection box never draws text, so export stays clean', () => {
  const ctx = fakeContext();
  drawSelection(ctx, overlay(), W, H);

  assert.equal(of(ctx, 'fillText').length, 0);
  assert.equal(of(ctx, 'strokeText').length, 0);
  assert.equal(of(ctx, 'strokeRect').length, 1);
  const dashes = of(ctx, 'setLineDash');
  assert.ok(dashes.length >= 1 && dashes[0][1].length > 0, 'dashed');
});

test('drawOverlays never draws the selection box', () => {
  const ctx = fakeContext();
  drawOverlays(ctx, [overlay()], 1.5, W, H);
  assert.equal(of(ctx, 'strokeRect').length, 0);
  assert.equal(of(ctx, 'setLineDash').length, 0);
});

test('the box is centred on x and y', () => {
  const ctx = fakeContext();
  const box = overlayBox(ctx, overlay({ x: 0.5, y: 0.5 }), W, H);
  assert.ok(Math.abs((box.left + box.width / 2) - W / 2) < 1);
  assert.ok(Math.abs((box.top + box.height / 2) - H / 2) < 1);

  const corner = overlayBox(ctx, overlay({ x: 0.2, y: 0.8 }), W, H);
  assert.ok(Math.abs((corner.left + corner.width / 2) - W * 0.2) < 1);
  assert.ok(Math.abs((corner.top + corner.height / 2) - H * 0.8) < 1);
});

test('the font string carries weight, slant and family', () => {
  assert.equal(fontString(overlay({ size: 72 })), '72px sans-serif');
  assert.equal(fontString(overlay({ bold: true })), 'bold 72px sans-serif');
  assert.equal(fontString(overlay({ italic: true })), 'italic 72px sans-serif');
  assert.equal(fontString(overlay({ bold: true, italic: true, family: 'serif' })), 'italic bold 72px serif');
});

test('drawOverlay restores the context it changed', () => {
  const ctx = fakeContext();
  drawOverlay(ctx, overlay(), W, H);
  assert.equal(ctx.calls[0][0], 'save');
  assert.equal(ctx.calls[ctx.calls.length - 1][0], 'restore');
});

console.log('\n' + count + ' tests passed');
