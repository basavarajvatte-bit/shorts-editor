// tests/ai-gradestats.test.mjs - the grading numbers, the auto grade and matchTo.
// Run with: node tests/ai-gradestats.test.mjs

import assert from 'node:assert/strict';
import {
  frameStats, diagnose, mergeStats, autoGradeFrom, describeAuto, matchGrade,
  colourDistance, rgbToHsl, HSL_BANDS,
} from '../js/ai/gradeStats.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// A synthetic frame: solid colour, or a gradient, as RGBA bytes.
function solid(r, g, b, size = 32) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  return { data, size };
}

function gradient(dark, light, size = 32) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = x / (size - 1);
      const i = (y * size + x) * 4;
      data[i] = dark[0] + (light[0] - dark[0]) * t;
      data[i + 1] = dark[1] + (light[1] - dark[1]) * t;
      data[i + 2] = dark[2] + (light[2] - dark[2]) * t;
      data[i + 3] = 255;
    }
  }
  return { data, size };
}

const statsOf = (frame) => frameStats(frame.data, frame.size, frame.size, 1);

// --- the numbers -------------------------------------------------------

test('a mid grey frame has no cast and no contrast', () => {
  const stats = statsOf(solid(115, 115, 115));
  assert.ok(Math.abs(stats.meanLuma - 0.45) < 0.02, stats.meanLuma);
  assert.ok(Math.abs(stats.cast.warmCool) < 0.02);
  assert.ok(Math.abs(stats.cast.greenMagenta) < 0.02);
  // A flat grey really is flat and colourless, and the diagnosis says so.
  const list = diagnose(stats);
  assert.ok(list.includes('flat/low contrast'), list.join(','));
  assert.ok(list.includes('washed out'), list.join(','));
});

test('a normal colourful frame reads as balanced', () => {
  // A gradient with colour: some contrast, a little saturation, no cast.
  const data = new Uint8ClampedArray(32 * 32 * 4);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const t = x / 31;
      const i = (y * 32 + x) * 4;
      const base = 20 + 210 * t;
      data[i] = base;
      data[i + 1] = base * 0.95;
      data[i + 2] = base * 1.05;
      data[i + 3] = 255;
    }
  }
  const stats = frameStats(data, 32, 32, 1);
  assert.ok(Math.abs(stats.cast.warmCool) < 0.12, stats.cast);
  assert.ok(stats.contrast > 0.7, stats.contrast);
  assert.ok(!diagnose(stats).includes('flat/low contrast'));
});

test('percentiles follow a gradient', () => {
  const stats = statsOf(gradient([0, 0, 0], [255, 255, 255]));
  assert.ok(stats.p2 < 0.1, stats.p2);
  assert.ok(stats.p50 > 0.4 && stats.p50 < 0.6, stats.p50);
  assert.ok(stats.p98 > 0.9, stats.p98);
});

test('a dark frame is underexposed', () => {
  const stats = statsOf(solid(30, 30, 30));
  assert.ok(diagnose(stats).includes('underexposed'));
});

test('a bright frame is overexposed', () => {
  const stats = statsOf(solid(240, 240, 240));
  assert.ok(diagnose(stats).includes('overexposed'));
});

test('crushed blacks and blown whites are counted', () => {
  const stats = statsOf(gradient([0, 0, 0], [255, 255, 255]));
  assert.ok(stats.clippedBlack > 0.01, stats.clippedBlack);
  assert.ok(stats.clippedWhite > 0.01, stats.clippedWhite);
});

test('a frame with a lot of pure black and white is called out', () => {
  // A quarter of the frame is pure black, a quarter pure white.
  const data = new Uint8ClampedArray(32 * 32 * 4);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const i = (y * 32 + x) * 4;
      const black = x < 8;
      const white = x >= 24;
      const value = black ? 0 : white ? 255 : 128;
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      data[i + 3] = 255;
    }
  }
  const stats = frameStats(data, 32, 32, 1);
  const list = diagnose(stats);
  assert.ok(list.includes('crushed blacks'), list.join(','));
  assert.ok(list.includes('blown highlights'), list.join(','));
});

test('a warm frame reads warm', () => {
  const stats = statsOf(solid(180, 120, 90));
  assert.ok(stats.cast.warmCool > 0.15, stats.cast);
  assert.ok(diagnose(stats).includes('too warm'));
});

test('a cool frame reads cool', () => {
  const stats = statsOf(solid(90, 120, 180));
  assert.ok(stats.cast.warmCool < -0.15, stats.cast);
  assert.ok(diagnose(stats).includes('too cool'));
});

test('a green frame reads green', () => {
  const stats = statsOf(solid(100, 160, 100));
  assert.ok(stats.cast.greenMagenta < -0.1, stats.cast);
  assert.ok(diagnose(stats).includes('green cast'));
});

test('a flat frame reads low contrast, a wide one high', () => {
  const flat = statsOf(solid(128, 128, 128));
  assert.ok(flat.contrast < 0.2, flat.contrast);
  const wide = statsOf(gradient([0, 0, 0], [255, 255, 255]));
  assert.ok(wide.contrast > 0.9, wide.contrast);
});

test('skin is recognised in a face-like colour', () => {
  const skin = statsOf(solid(214, 160, 130));
  assert.ok(skin.skinShare > 0.9, skin.skinShare);
  const blue = statsOf(solid(30, 60, 200));
  assert.equal(blue.skinShare, 0);
});

test('merging two frames averages the numbers', () => {
  const a = statsOf(solid(60, 60, 60));
  const b = statsOf(solid(180, 180, 180));
  const merged = mergeStats([a, b]);
  assert.ok(merged.meanLuma > a.meanLuma && merged.meanLuma < b.meanLuma, merged.meanLuma);
});

test('rgbToHsl knows the primary colours', () => {
  assert.equal(Math.round(rgbToHsl(1, 0, 0).hue), 0);
  assert.equal(Math.round(rgbToHsl(0, 1, 0).hue), 120);
  assert.equal(Math.round(rgbToHsl(0, 0, 1).hue), 240);
  assert.equal(Math.round(rgbToHsl(1, 1, 1).saturation), 0);
});

// --- the auto grade ----------------------------------------------------

test('a dark frame is brightened toward the middle', () => {
  const stats = statsOf(solid(40, 40, 40));
  const { grade, summary } = autoGradeFrom(stats, 1);
  assert.ok(grade.exposure > 0.5, grade);
  assert.ok(/Brightened/.test(summary), summary);
});

test('a neutral frame is left alone at any strength', () => {
  const stats = statsOf(gradient([8, 8, 8], [242, 242, 242]));
  for (const strength of [0, 0.3, 0.7, 1]) {
    const { grade } = autoGradeFrom(stats, strength);
    assert.ok(Math.abs(grade.exposure || 0) < 0.35, 'strength ' + strength + ': ' + JSON.stringify(grade));
  }
});

test('a warm frame is cooled', () => {
  const stats = statsOf(solid(190, 120, 80));
  const { grade } = autoGradeFrom(stats, 1);
  assert.ok(grade.temperature < -0.05, grade);
});

test('a green frame gets magenta', () => {
  const stats = statsOf(solid(100, 170, 100));
  const { grade } = autoGradeFrom(stats, 1);
  assert.ok(grade.tint > 0.02, grade);
});

test('strength scales every number', () => {
  const stats = statsOf(solid(50, 50, 50));
  const full = autoGradeFrom(stats, 1).grade;
  const half = autoGradeFrom(stats, 0.5).grade;
  assert.ok(Math.abs(half.exposure - full.exposure / 2) < 0.02, { full, half });
});

test('the auto grade never overshoots the middle', () => {
  for (const value of [10, 30, 60, 120, 180, 220, 245]) {
    const stats = statsOf(solid(value, value, value));
    const { grade } = autoGradeFrom(stats, 1);
    assert.ok(Math.abs(grade.exposure) <= 1.5, value + ': ' + grade.exposure);
  }
});

test('a lot of skin softens the colour changes', () => {
  const skinFrame = statsOf(solid(214, 160, 130));
  const neutralFrame = statsOf(solid(180, 130, 105));
  const skin = autoGradeFrom(skinFrame, 1).grade;
  const neutral = autoGradeFrom(neutralFrame, 1).grade;
  assert.ok(Math.abs(skin.saturation || 0) <= Math.abs(neutral.saturation || 0) + 0.05, { skin, neutral });
});

test('the summary is plain words', () => {
  const text = describeAuto({ exposure: 0.6, temperature: -0.2, contrast: 0.1 });
  assert.ok(/Brightened by 0.6 stops/.test(text), text);
  assert.ok(/cooled/.test(text), text);
  assert.ok(/contrast/.test(text), text);
});

// --- matchTo -----------------------------------------------------------

test('matching makes two different clips closer', () => {
  const warm = statsOf(solid(200, 130, 90));
  const cool = statsOf(solid(90, 120, 200));

  const before = colourDistance(warm, cool);
  const { grade } = matchGrade(warm, cool, 1);

  // Apply the grade in the simplest possible way, just for the comparison.
  const shifted = {
    meanLuma: warm.meanLuma * Math.pow(2, grade.exposure),
    meanR: warm.meanR + grade.temperature * 0.3,
    meanG: warm.meanG - grade.tint * 0.2,
    meanB: warm.meanB - grade.temperature * 0.3,
    meanSaturation: warm.meanSaturation + grade.saturation,
  };
  const after = colourDistance(shifted, cool);
  assert.ok(after < before, { before, after, grade });
});

test('matching a frame to itself changes nothing', () => {
  const stats = statsOf(solid(120, 140, 160));
  const { grade } = matchGrade(stats, stats, 1);
  assert.ok(Math.abs(grade.exposure || 0) < 0.02, grade);
  assert.ok(Math.abs(grade.temperature || 0) < 0.02, grade);
  assert.ok(Math.abs(grade.tint || 0) < 0.02, grade);
});

// --- the bands ---------------------------------------------------------

test('there are eight HSL bands with the right centres', () => {
  assert.equal(HSL_BANDS.length, 8);
  assert.deepEqual(HSL_BANDS.map((b) => b.name),
    ['red', 'orange', 'yellow', 'green', 'aqua', 'blue', 'purple', 'magenta']);
});

test('no pixels means no stats', () => {
  assert.equal(frameStats(new Uint8ClampedArray(0), 0, 0), null);
  assert.equal(frameStats(null, 1, 1), null);
});

// --- baking "auto" and "matchTo" into numbers --------------------------

test('auto is baked into plain numbers using the analysis', async () => {
  const { createProject } = await import('../js/project.js');
  const { validateScript } = await import('../js/ai/validate.js');
  const { applyScript } = await import('../js/ai/apply.js');

  const project = createProject();
  const source = project.addSource({ file: { name: 'dark.mp4', size: 1 }, url: 'blob:a', duration: 10, width: 1080, height: 1920 });
  project.setGrading(source.id, { frames: 10, stats: statsOf(solid(40, 40, 40)) });

  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    timeline: [{ id: 'c1', source: 'V1', in: 0, out: 4, grade: { auto: { strength: 1 } } }],
  };
  const checked = validateScript(script, {
    labels: { video: project.videoLabels(), audio: [] },
    knownIds: { timeline: [], layers: [], cues: [] },
  });
  assert.equal(checked.ok, true, JSON.stringify(checked.errors));

  const applied = applyScript(checked.normalized, project);
  assert.equal(applied.ok, true);

  const grade = project.getSegments()[0].grade;
  assert.equal(grade.auto, undefined, 'auto was not removed');
  assert.ok(grade.exposure > 0.5, 'the dark clip was not brightened: ' + JSON.stringify(grade));
  assert.ok(/Brightened/.test(applied.summary), applied.summary);
});

test('auto with no analysis leaves the grade alone and says nothing', async () => {
  const { createProject } = await import('../js/project.js');
  const { validateScript } = await import('../js/ai/validate.js');
  const { applyScript } = await import('../js/ai/apply.js');

  const project = createProject();
  project.addSource({ file: { name: 'a.mp4', size: 1 }, url: 'blob:a', duration: 10, width: 1080, height: 1920 });
  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    timeline: [{ id: 'c1', source: 'V1', in: 0, out: 4, grade: { auto: {} } }],
  };
  const checked = validateScript(script, { labels: { video: project.videoLabels(), audio: [] }, knownIds: { timeline: [], layers: [], cues: [] } });
  const applied = applyScript(checked.normalized, project);
  assert.equal(applied.ok, true);
  const grade = project.getSegments()[0].grade || {};
  assert.equal(grade.auto, undefined);
  assert.equal(grade.exposure, undefined);
});

test('matchTo writes numbers from the two analyses', async () => {
  const { createProject } = await import('../js/project.js');
  const { validateScript } = await import('../js/ai/validate.js');
  const { applyScript } = await import('../js/ai/apply.js');

  const project = createProject();
  const warm = project.addSource({ file: { name: 'warm.mp4', size: 1 }, url: 'blob:w', duration: 10, width: 1080, height: 1920 });
  const cool = project.addSource({ file: { name: 'cool.mp4', size: 1 }, url: 'blob:c', duration: 10, width: 1080, height: 1920 });
  project.setGrading(warm.id, { frames: 5, stats: statsOf(solid(200, 130, 90)) });
  project.setGrading(cool.id, { frames: 5, stats: statsOf(solid(90, 120, 200)) });

  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    timeline: [
      { id: 'c1', source: 'V2', in: 0, out: 4 },
      { id: 'c2', source: 'V1', in: 0, out: 4, grade: { matchTo: { clip: 'c1', strength: 1 } } },
    ],
  };
  const checked = validateScript(script, { labels: { video: project.videoLabels(), audio: [] }, knownIds: { timeline: [], layers: [], cues: [] } });
  assert.equal(checked.ok, true, JSON.stringify(checked.errors));
  const applied = applyScript(checked.normalized, project);
  assert.equal(applied.ok, true);

  const grade = project.getSegments()[1].grade;
  assert.equal(grade.matchTo, undefined);
  assert.ok(typeof grade.temperature === 'number', JSON.stringify(grade));
  assert.ok(/Matched/.test(applied.summary), applied.summary);
});

console.log('\n' + count + ' tests passed');
