// tests/ai-lut.test.mjs - reading a .cube file and using it.
// Run with: node tests/ai-lut.test.mjs

import assert from 'node:assert/strict';
import { parseCube, identityCube, invertedCube, applyLut, MAX_LUT_BYTES } from '../js/ai/lut.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

test('an identity LUT parses', () => {
  const out = parseCube(identityCube(17));
  assert.equal(out.ok, true, out.error);
  assert.equal(out.lut.size, 17);
  assert.equal(out.lut.data.length, 17 * 17 * 17 * 3);
});

test('an identity LUT changes nothing', () => {
  const { lut } = parseCube(identityCube(17));
  for (const colour of [[0, 0, 0], [1, 1, 1], [0.5, 0.25, 0.75], [0.9, 0.1, 0.4]]) {
    const out = applyLut(colour[0], colour[1], colour[2], lut, 1);
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(out[i] - colour[i]) < 0.02, JSON.stringify({ colour, out }));
    }
  }
});

test('an inverted LUT flips the colours', () => {
  const { lut } = parseCube(invertedCube(17));
  const out = applyLut(0.2, 0.4, 0.6, lut, 1);
  assert.ok(Math.abs(out[0] - 0.8) < 0.02, out);
  assert.ok(Math.abs(out[1] - 0.6) < 0.02, out);
  assert.ok(Math.abs(out[2] - 0.4) < 0.02, out);
});

test('strength 0 leaves the colour alone, 0.5 is half way', () => {
  const { lut } = parseCube(invertedCube(17));
  const none = applyLut(0.2, 0.4, 0.6, lut, 0);
  assert.deepEqual(none, [0.2, 0.4, 0.6]);

  const half = applyLut(0.2, 0.4, 0.6, lut, 0.5);
  assert.ok(Math.abs(half[0] - 0.5) < 0.03, half);
});

test('comments, blank lines and TITLE are ignored', () => {
  const text = '# a comment\n\nTITLE "mine"\n' + identityCube(17);
  const out = parseCube(text);
  assert.equal(out.ok, true, out.error);
});

test('a file with no size is refused', () => {
  const out = parseCube('0.1 0.2 0.3\n0.4 0.5 0.6');
  assert.equal(out.ok, false);
  assert.ok(/LUT_3D_SIZE/.test(out.error), out.error);
});

test('a size outside 17 to 65 is refused', () => {
  assert.equal(parseCube('LUT_3D_SIZE 8').ok, false);
  assert.equal(parseCube('LUT_3D_SIZE 100').ok, false);
});

test('the wrong number of colours is refused', () => {
  const out = parseCube('LUT_3D_SIZE 17\n0.1 0.2 0.3');
  assert.equal(out.ok, false);
  assert.ok(/needs/.test(out.error), out.error);
});

test('a one-dimensional LUT is refused with a clear message', () => {
  const out = parseCube('LUT_1D_SIZE 32\n0 0 0');
  assert.equal(out.ok, false);
  assert.ok(/3D/.test(out.error), out.error);
});

test('a line that is not three numbers is refused', () => {
  const out = parseCube('LUT_3D_SIZE 17\n0.1 0.2');
  assert.equal(out.ok, false);
});

test('a file over 3 MB is refused', () => {
  const big = 'x'.repeat(MAX_LUT_BYTES + 10);
  const out = parseCube(big);
  assert.equal(out.ok, false);
  assert.ok(/too big/.test(out.error), out.error);
});

test('a domain other than 0 to 1 is refused', () => {
  const out = parseCube('LUT_3D_SIZE 17\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 255 255 255');
  assert.equal(out.ok, false);
  assert.ok(/0 to 1/.test(out.error), out.error);
});

test('an empty file is refused', () => {
  assert.equal(parseCube('').ok, false);
  assert.equal(parseCube('   ').ok, false);
  assert.equal(parseCube(null).ok, false);
});

test('the table survives apply, undo, redo, save and restore', async () => {
  const { createProject } = await import('../js/project.js');
  const { validateScript } = await import('../js/ai/validate.js');
  const { applyScript } = await import('../js/ai/apply.js');
  const { serialiseProject, deserialiseProject } = await import('../js/storage.js');
  const { gradePixel, normaliseGrade } = await import('../js/ai/grades.js');

  const project = createProject();
  project.addSource({ file: { name: 'a.mp4', size: 1 }, url: 'blob:a', duration: 10, width: 1080, height: 1920 });
  const parsed = parseCube(invertedCube(17));
  project.addLut({ name: 'inv.cube', size: parsed.lut.size, data: parsed.lut.data });

  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    timeline: [{ id: 'c1', source: 'V1', in: 0, out: 4, grade: { lut: { source: 'L1', strength: 1 } } }],
  };
  const checked = validateScript(script, {
    labels: { video: project.videoLabels(), audio: [] },
    knownIds: { timeline: [], layers: [], cues: [] },
  });
  assert.equal(checked.ok, true, JSON.stringify(checked.errors));
  applyScript(checked.normalized, project);

  const pixel = (grade) => gradePixel(0.2, 0.4, 0.6, normaliseGrade(grade)).map((v) => Math.round(v * 1000) / 1000);
  const applied = pixel(project.getSegments()[0].grade);
  assert.deepEqual(applied, [0.8, 0.6, 0.4]);

  project.undo();
  project.redo();
  assert.deepEqual(pixel(project.getSegments()[0].grade), applied, 'redo lost the table');

  const saved = serialiseProject({
    sources: project.getSources(),
    segments: project.getSegments(),
    overlays: project.getOverlays(),
    captions: project.getCaptions(),
    audio: project.getAudio(),
    storedFiles: [],
    scripts: project.getScripts(),
    luts: project.getLuts().map((lut) => ({ ...lut, data: project.lutByLabel(lut.label).data })),
  });
  const back = deserialiseProject(JSON.parse(JSON.stringify(saved)));

  assert.equal(back.luts.length, 1, 'the LUT library was not saved');
  assert.equal(back.luts[0].label, 'L1');
  assert.equal(back.luts[0].size, 17);
  assert.equal(back.luts[0].data.length, parsed.lut.data.length);
  assert.deepEqual(back.luts[0].data.slice(0, 9), parsed.lut.data.slice(0, 9));
  assert.deepEqual(pixel(back.segments[0].grade), applied, 'restore lost the table');
});

console.log('\n' + count + ' tests passed');
