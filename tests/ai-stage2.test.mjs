// tests/ai-stage2.test.mjs - colour grades, looks, effects maths, adjustments.
// Run with: node tests/ai-stage2.test.mjs

import assert from 'node:assert/strict';
import { createProject } from '../js/project.js';
import {
  NEUTRAL_GRADE, LOOK_RECIPES, LOOK_NAMES, lookGrade, normaliseGrade,
  combineGrades, gradeChannel, gradePixel, curveValue, isNeutral, hexToRgb,
} from '../js/ai/grades.js';
import { buildLuts, needsPixelPass, vignetteFactor, grainValue } from '../js/ai/grade2d.js';
import { seededRandom, effectSeed } from '../js/ai/effects.js';
import { evaluateFrame } from '../js/ai/evaluate.js';
import { validateScript } from '../js/ai/validate.js';
import { applyScript } from '../js/ai/apply.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

function projectWithMedia() {
  const project = createProject();
  const f = (n) => ({ name: n, size: 1000, type: 'video/mp4' });
  const a = project.addSource({ file: f('one.mp4'), url: 'blob:one', duration: 10, width: 1920, height: 1080 });
  project.addSegment(a.id);
  return project;
}

function context(project) {
  return {
    labels: { video: project.videoLabels(), audio: project.audioLabels() },
    knownIds: {
      timeline: project.getSegments().map((s) => s.id),
      layers: project.getOverlays().map((o) => o.id),
      cues: project.getCaptions().cues.map((c) => c.id),
    },
  };
}

// --- grades ------------------------------------------------------------

test('there are 18 looks with the names from the brief', () => {
  assert.equal(LOOK_NAMES.length, 18);
  for (const name of ['natural_boost', 'cinematic_teal_orange', 'noir_bw', 'soft_glow']) {
    assert.ok(LOOK_RECIPES[name], name);
  }
});

test('a neutral grade changes nothing', () => {
  assert.equal(isNeutral({}), true);
  assert.equal(isNeutral(NEUTRAL_GRADE), true);
  assert.equal(isNeutral({ contrast: 0.1 }), false);
});

test('a look at strength 0 is neutral', () => {
  for (const name of LOOK_NAMES) {
    const grade = combineGrades({}, { name, strength: 0 });
    assert.equal(isNeutral(grade), true, name + ' is not neutral at 0');
  }
});

test('a look at strength 1 changes something', () => {
  for (const name of LOOK_NAMES) {
    const grade = combineGrades({}, { name, strength: 1 });
    assert.equal(isNeutral(grade), false, name + ' does nothing at 1');
  }
});

test('every look is subtle at half strength and stylised at full', () => {
  // At 0.5 nothing may jump out; at 1 it may be strong but not extreme.
  const halfLimits = { contrast: 0.18, saturation: 0.6, temperature: 0.16, tint: 0.12, fade: 0.15, shadows: 0.12, highlights: 0.12, brightness: 0.1, sharpen: 0.2 };
  const fullLimits = { contrast: 0.35, saturation: 1, temperature: 0.3, tint: 0.2, fade: 0.3, shadows: 0.25, highlights: 0.2, brightness: 0.15, sharpen: 0.4 };

  for (const name of LOOK_NAMES) {
    const half = lookGrade(name, 0.5);
    const full = lookGrade(name, 1);
    for (const [key, limit] of Object.entries(halfLimits)) {
      const value = Math.abs(half[key] || 0);
      assert.ok(value <= limit + 1e-9, name + ' at 0.5: ' + key + ' = ' + value);
    }
    for (const [key, limit] of Object.entries(fullLimits)) {
      const value = Math.abs(full[key] || 0);
      assert.ok(value <= limit + 1e-9, name + ' at 1: ' + key + ' = ' + value);
    }
    if (half.splitTone) assert.ok(half.splitTone.strength <= 0.3, name + ' split tone at 0.5');
  }
});

test('a look at half strength is between neutral and full', () => {
  const half = lookGrade('vivid_pop', 0.5);
  const full = lookGrade('vivid_pop', 1);
  assert.ok(Math.abs(half.contrast - full.contrast / 2) < 1e-9);
});

test('the neutral lookup tables are an identity', () => {
  const [r, g, b] = buildLuts({});
  for (let i = 0; i < 256; i += 17) {
    assert.equal(r[i], i);
    assert.equal(g[i], i);
    assert.equal(b[i], i);
  }
});

test('brightness moves every channel up', () => {
  assert.ok(gradeChannel(0.5, 0, normaliseGrade({ brightness: 0.2 })) > 0.5);
  assert.ok(gradeChannel(0.5, 2, normaliseGrade({ brightness: -0.2 })) < 0.5);
});

test('contrast pushes dark down and light up', () => {
  const grade = normaliseGrade({ contrast: 0.5 });
  assert.ok(gradeChannel(0.25, 0, grade) < 0.25);
  assert.ok(gradeChannel(0.75, 0, grade) > 0.75);
});

test('temperature warms the red and cools the blue', () => {
  const grade = normaliseGrade({ temperature: 0.5 });
  assert.ok(gradeChannel(0.5, 0, grade) > 0.5);
  assert.ok(gradeChannel(0.5, 2, grade) < 0.5);
});

test('saturation -1 gives grey', () => {
  const [r, g, b] = gradePixel(0.9, 0.3, 0.1, normaliseGrade({ saturation: -1 }));
  assert.ok(Math.abs(r - g) < 0.01 && Math.abs(g - b) < 0.01, [r, g, b]);
});

test('gamma 2 brightens the middle', () => {
  const grade = normaliseGrade({ gamma: 2 });
  assert.ok(gradeChannel(0.5, 0, grade) > 0.5);
});

test('fade lifts the blacks', () => {
  const [r] = gradePixel(0, 0, 0, normaliseGrade({ fade: 1 }));
  assert.ok(r > 0.15);
});

test('a curve through (0,0) and (1,1) is close to a straight line', () => {
  const points = [[0, 0], [1, 1]];
  assert.ok(Math.abs(curveValue(points, 0.5) - 0.5) < 0.01);
  assert.equal(curveValue(points, 0), 0);
  assert.equal(curveValue(points, 1), 1);
});

test('a curve with three points bends', () => {
  const points = [[0, 0], [0.5, 0.7], [1, 1]];
  assert.ok(curveValue(points, 0.5) > 0.6);
});

test('colours are read correctly', () => {
  assert.deepEqual(hexToRgb('#ffffff'), { r: 1, g: 1, b: 1 });
  assert.deepEqual(hexToRgb('#000000'), { r: 0, g: 0, b: 0 });
  const red = hexToRgb('#ff0000');
  assert.equal(red.r, 1);
  assert.equal(red.g, 0);
});

test('the pixel pass is only used when it is needed', () => {
  assert.equal(needsPixelPass({ contrast: 0.2 }), false);
  assert.equal(needsPixelPass({ saturation: 0.2 }), true);
  assert.equal(needsPixelPass({ hue: 20 }), true);
});

// --- effects maths -----------------------------------------------------

test('the random generator repeats for the same seed', () => {
  const a = seededRandom(42);
  const b = seededRandom(42);
  for (let i = 0; i < 10; i++) assert.equal(a(), b());
});

test('a different seed gives a different sequence', () => {
  const a = seededRandom(1);
  const b = seededRandom(2);
  assert.notEqual(a(), b());
});

test('the effect seed depends on the time and the effect', () => {
  assert.equal(effectSeed(1.5, 0), effectSeed(1.5, 0));
  assert.notEqual(effectSeed(1.5, 0), effectSeed(1.6, 0));
  assert.notEqual(effectSeed(1.5, 0), effectSeed(1.5, 1));
});

// --- adjustments -------------------------------------------------------

test('an adjustment is live only inside its range', () => {
  const project = projectWithMedia();
  project.setAdjustments([{ id: 'a1', start: 2, end: 4, grade: { contrast: 0.3 } }]);
  assert.equal(evaluateFrame(project, 1).adjustments.length, 0);
  assert.equal(evaluateFrame(project, 3).adjustments.length, 1);
  assert.equal(evaluateFrame(project, 5).adjustments.length, 0);
});

test('"end" makes an adjustment run to the end', () => {
  const project = projectWithMedia();
  project.setAdjustments([{ id: 'a1', start: 2, end: 'end', grade: { contrast: 0.3 } }]);
  assert.equal(evaluateFrame(project, 9).adjustments.length, 1);
});

test('a soft edge fades the adjustment in', () => {
  const project = projectWithMedia();
  project.setAdjustments([{ id: 'a1', start: 2, end: 6, grade: { contrast: 0.3 }, fadeEdges: 2 }]);
  assert.ok(evaluateFrame(project, 2).adjustments[0].fade < 0.2);
  assert.equal(evaluateFrame(project, 4).adjustments[0].fade, 1);
});

// --- scripts -----------------------------------------------------------

test('a grade script applies and reaches the frame', () => {
  const project = projectWithMedia();
  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    timeline: [{ id: 'c1', source: 'V1', in: 0, out: 4, grade: { contrast: 0.2, look: { name: 'cinematic_teal_orange', strength: 0.6 } } }],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  applyScript(out.normalized, project);

  const frame = evaluateFrame(project, 2);
  assert.equal(frame.item.grade.contrast, 0.2);
  assert.equal(frame.item.grade.look.name, 'cinematic_teal_orange');
});

test('effects and a mask apply from a script', () => {
  const project = projectWithMedia();
  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    timeline: [{
      id: 'c1', source: 'V1', in: 0, out: 4,
      effects: [{ type: 'pixelate', size: 20 }, { type: 'scanlines', intensity: 0.4, count: 120 }],
      mask: { shape: 'ellipse', w: 0.6, h: 0.6, feather: 0.2 },
    }],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  applyScript(out.normalized, project);

  const frame = evaluateFrame(project, 1);
  assert.equal(frame.item.effects.length, 2);
  assert.equal(frame.item.effects[0].size, 20);
  assert.equal(frame.item.mask.shape, 'ellipse');
});

test('adjustments apply from a script', () => {
  const project = projectWithMedia();
  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    timeline: [{ id: 'c1', source: 'V1', in: 0, out: 4 }],
    adjustments: [{ id: 'a1', start: 0, end: 'end', grade: { saturation: -1 } }],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  applyScript(out.normalized, project);
  assert.equal(project.getAdjustments().length, 1);
  assert.equal(evaluateFrame(project, 3).adjustments.length, 1);
});

test('a bad effect parameter is clamped with a warning', () => {
  const project = projectWithMedia();
  const script = {
    format: 'shorts-editor-script', version: 1,
    timeline: [{ source: 'V1', in: 0, out: 4, effects: [{ type: 'posterize', levels: 99 }] }],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true);
  assert.equal(out.normalized.timeline[0].effects[0].levels, 16);
  assert.ok(out.warnings.some((w) => /I used 16/.test(w.message)));
});

test('too many effects are refused', () => {
  const project = projectWithMedia();
  const effects = Array.from({ length: 9 }, () => ({ type: 'blur', radius: 2 }));
  const script = { format: 'shorts-editor-script', version: 1, timeline: [{ source: 'V1', in: 0, out: 4, effects }] };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, false);
  assert.ok(/too many items/.test(out.errors[0].message), out.errors[0].message);
});

test('an old project has no grade and no adjustments', () => {
  const project = projectWithMedia();
  const frame = evaluateFrame(project, 2);
  assert.equal(frame.item.grade, null);
  assert.deepEqual(frame.item.effects, []);
  assert.equal(frame.item.mask, null);
  assert.deepEqual(frame.adjustments, []);
});

// --- the reference formulas (docs/RENDER-PARITY.md) --------------------

test('the vignette is clear in the middle and darkest in the corners', () => {
  assert.equal(vignetteFactor(0.5, 0.5, 0.8, 0.5, 0.5), 1);
  const corner = vignetteFactor(0, 0, 0.8, 0.5, 0.5);
  assert.ok(corner < 0.35, corner);
  // Half way out the darkening is part way, and the very edge is as dark as
  // the corner once r1 is reached.
  const partway = vignetteFactor(0.875, 0.5, 0.8, 0.5, 0.5);
  assert.ok(partway < 1 && partway > corner, partway);
});

test('the vignette is linear between its two radii', () => {
  // r0 = 0.5, r1 = 1.0, so r = 0.75 is exactly half the darkening.
  const half = vignetteFactor(0.875, 0.5, 1, 0.5, 0.5);
  assert.ok(Math.abs(half - 0.5) < 0.02, half);
  // r = 0.5 (the inner radius) is still clear.
  assert.equal(vignetteFactor(0.75, 0.5, 1, 0.5, 0.5), 1);
});

test('a bigger amount darkens more', () => {
  const light = vignetteFactor(0, 0, 0.3, 0.5, 0.5);
  const heavy = vignetteFactor(0, 0, 0.9, 0.5, 0.5);
  assert.ok(heavy < light);
});

test('grain is centred on zero', () => {
  let sum = 0;
  let count = 0;
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      sum += grainValue(x, y, 7);
      count++;
    }
  }
  const mean = sum / count;
  assert.ok(Math.abs(mean) < 0.06, mean);
});

test('grain stays inside its range', () => {
  for (let i = 0; i < 200; i++) {
    const value = grainValue(i, i * 3, i);
    assert.ok(value >= -0.5 && value <= 0.5, value);
  }
});

test('the same cell and row always give the same grain', () => {
  assert.equal(grainValue(3, 4, 5), grainValue(3, 4, 5));
  assert.notEqual(grainValue(3, 4, 5), grainValue(3, 4, 6));
});

console.log('\n' + count + ' tests passed');
