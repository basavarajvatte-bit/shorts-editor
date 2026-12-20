// tests/ai-validate-apply.test.mjs - validation, applying, guide and info.
// Run with: node tests/ai-validate-apply.test.mjs

import assert from 'node:assert/strict';
import { createProject } from '../js/project.js';
import { validateScript } from '../js/ai/validate.js';
import { applyScript } from '../js/ai/apply.js';
import { buildProjectInfo, currentEdit } from '../js/ai/projectInfo.js';
import { EXAMPLES, buildGuide } from '../js/ai/guide.js';
import { deserialiseProject, serialiseProject, STORAGE_VERSION } from '../js/storage.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

function projectWithMedia() {
  const project = createProject();
  const file = (name, size) => ({ name, size: size || 1000, type: 'video/mp4' });
  const a = project.addSource({ file: file('one.mp4'), url: 'blob:one', duration: 10, width: 1080, height: 1920 });
  const b = project.addSource({ file: file('two.mp4'), url: 'blob:two', duration: 8, width: 1080, height: 1920 });
  project.addSegment(a.id);
  project.addSegment(b.id);
  project.addAudioFile({ name: 'song.mp3', url: 'blob:song', duration: 20 });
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

const REPLACE = {
  format: 'shorts-editor-script',
  version: 1,
  mode: 'replace',
  name: 'Test edit',
  timeline: [
    { id: 'c1', source: 'V1', in: 0, out: 4 },
    { id: 'c2', source: 'V2', in: 1, out: 5 },
  ],
  layers: [
    { id: 't1', type: 'text', text: 'Hello', start: 0, end: 2, y: 0.2, font: { size: 96, bold: true } },
  ],
  audio: { original: { volume: 0.8 }, music: { source: 'A1', volume: 0.5, fadeOut: 2 } },
};

test('a good script validates', () => {
  const project = projectWithMedia();
  const out = validateScript(REPLACE, context(project));
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  assert.equal(out.normalized.timeline.length, 2);
  assert.equal(out.normalized.timeline[1].duration, 4);
  assert.equal(out.normalized.totalDuration, 8);
  assert.ok(/Will make 2 clips/.test(out.summary), out.summary);
});

test('a missing source says which labels exist', () => {
  const project = projectWithMedia();
  const bad = JSON.parse(JSON.stringify(REPLACE));
  bad.timeline[0].source = 'V3';
  const out = validateScript(bad, context(project));
  assert.equal(out.ok, false);
  assert.ok(/V3 does not exist\. You have V1, V2\./.test(out.errors[0].message), out.errors[0].message);
});

test('out of range numbers are clamped with a warning', () => {
  const project = projectWithMedia();
  const bad = JSON.parse(JSON.stringify(REPLACE));
  bad.timeline[0].volume = 9;
  const out = validateScript(bad, context(project));
  assert.equal(out.ok, true);
  assert.equal(out.normalized.timeline[0].volume, 2);
  assert.ok(out.warnings.some((w) => /I used 2/.test(w.message)));
});

test('a clip longer than its file is clamped with a warning', () => {
  const project = projectWithMedia();
  const bad = JSON.parse(JSON.stringify(REPLACE));
  bad.timeline[0].out = 99;
  const out = validateScript(bad, context(project));
  assert.equal(out.ok, true);
  assert.equal(out.normalized.timeline[0].out, 10);
  assert.ok(out.warnings.some((w) => /only 10/.test(w.message)));
});

test('a typo suggests the right name', () => {
  const project = projectWithMedia();
  const bad = JSON.parse(JSON.stringify(REPLACE));
  bad.timeline[0].type = 'clipp';
  const out = validateScript(bad, context(project));
  assert.equal(out.ok, false);
  assert.ok(/Did you mean "clip"/.test(out.errors[0].message), out.errors[0].message);
});

test('a feature that is not live is refused', () => {
  const project = projectWithMedia();
  const bad = JSON.parse(JSON.stringify(REPLACE));
  bad.timeline[0].transition = { type: 'crossfade' }; // transitions arrive in Stage 3
  const out = validateScript(bad, context(project));
  assert.equal(out.ok, false);
  assert.equal(out.errors[0].code, 'not-available');
  assert.ok(/not available in this version/.test(out.errors[0].message));
});

test('duplicate ids are refused', () => {
  const project = projectWithMedia();
  const bad = JSON.parse(JSON.stringify(REPLACE));
  bad.timeline[1].id = 'c1';
  const out = validateScript(bad, context(project));
  assert.equal(out.ok, false);
  assert.ok(/used twice/.test(out.errors[0].message));
});

test('overlapping captions are refused and named', () => {
  const project = projectWithMedia();
  const bad = JSON.parse(JSON.stringify(REPLACE));
  bad.captions = { cues: [
    { id: 'q1', start: 0, end: 3, text: 'one' },
    { id: 'q2', start: 2, end: 4, text: 'two' },
  ] };
  const out = validateScript(bad, context(project));
  assert.equal(out.ok, false);
  assert.ok(/q1 and cue q2/.test(out.errors[0].message), out.errors[0].message);
});

test('replace mode applies and is one undo step', () => {
  const project = projectWithMedia();
  const before = project.getSegments().length;
  const checked = validateScript(REPLACE, context(project));
  const applied = applyScript(checked.normalized, project);
  assert.equal(applied.ok, true);

  assert.equal(project.getSegments().length, 2);
  assert.equal(project.getOverlays().length, 1);
  assert.equal(project.getOverlays()[0].size, 96);
  assert.equal(project.getAudio().music.source, 'A1');
  assert.equal(project.getAudio().originalVolume, 0.8);

  assert.equal(project.undo(), true);
  assert.equal(project.getSegments().length, before);
  assert.equal(project.getOverlays().length, 0);

  assert.equal(project.redo(), true);
  assert.equal(project.getSegments().length, 2);
});

test('a failed apply leaves the project untouched', () => {
  const project = projectWithMedia();
  const before = JSON.stringify(project.getSegments());
  const undoBefore = project.canUndo();
  const bad = JSON.parse(JSON.stringify(REPLACE));
  bad.timeline[0].source = 'V9';
  const checked = validateScript(bad, context(project));
  assert.equal(checked.ok, false);
  const applied = applyScript(checked.normalized, project);
  assert.equal(applied.ok, false);
  assert.equal(JSON.stringify(project.getSegments()), before);
  assert.equal(project.canUndo(), undoBefore); // no extra undo step was added
});

test('update mode changes only what it mentions', () => {
  const project = projectWithMedia();
  const checked = validateScript(REPLACE, context(project));
  applyScript(checked.normalized, project);

  const ids = project.getSegments().map((s) => s.id);
  const update = {
    format: 'shorts-editor-script',
    version: 1,
    mode: 'update',
    timeline: [{ id: ids[0], volume: 0.3 }],
    layers: [],
  };
  const result = validateScript(update, context(project));
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const applied = applyScript(result.normalized, project);

  assert.equal(applied.ok, true);
  assert.equal(project.getSegments().length, 2);
  assert.equal(project.getSegments()[0].volume, 0.3);
  assert.equal(project.getSegments()[0].outPoint, 4); // unchanged
  assert.equal(project.getOverlays().length, 1);      // untouched
});

test('update mode refuses an id that does not exist', () => {
  const project = projectWithMedia();
  const update = { format: 'shorts-editor-script', version: 1, mode: 'update', timeline: [{ id: 'nope', volume: 0.5 }] };
  const out = validateScript(update, context(project));
  assert.equal(out.ok, false);
  assert.ok(/no clip called "nope"/.test(out.errors[0].message), out.errors[0].message);
});

test('remove works in update mode and only there', () => {
  const project = projectWithMedia();
  const checked = validateScript(REPLACE, context(project));
  applyScript(checked.normalized, project);
  const ids = project.getSegments().map((s) => s.id);

  const remove = { format: 'shorts-editor-script', version: 1, mode: 'update', remove: [ids[1]] };
  const result = validateScript(remove, context(project));
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  applyScript(result.normalized, project);
  assert.equal(project.getSegments().length, 1);

  const wrongMode = { format: 'shorts-editor-script', version: 1, mode: 'replace', remove: [ids[0]], timeline: [{ source: 'V1', in: 0, out: 2 }] };
  const out = validateScript(wrongMode, context(project));
  assert.equal(out.ok, false);
  assert.ok(/only works in update mode/.test(out.errors[0].message));
});

test('replace mode keeps captions when they are not mentioned', () => {
  const project = projectWithMedia();
  project.setCaptions([{ start: 0, end: 1, text: 'kept' }], project.currentSignature());
  const checked = validateScript(REPLACE, context(project));
  applyScript(checked.normalized, project);
  assert.equal(project.getCaptions().cues.length, 1);
  assert.equal(project.getCaptions().cues[0].text, 'kept');
});

test('captions null removes them', () => {
  const project = projectWithMedia();
  project.setCaptions([{ start: 0, end: 1, text: 'gone' }], project.currentSignature());
  const script = JSON.parse(JSON.stringify(REPLACE));
  script.captions = null;
  const checked = validateScript(script, context(project));
  assert.equal(checked.ok, true, JSON.stringify(checked.errors));
  applyScript(checked.normalized, project);
  assert.equal(project.getCaptions().cues.length, 0);
});

test('the three examples validate and apply', () => {
  const project = projectWithMedia();
  // Example 2 and 3 are update scripts, so run example 1 first.
  const order = [0, 1, 2];
  for (const index of order) {
    const script = JSON.parse(EXAMPLES[index].json);
    const out = validateScript(script, context(project));
    assert.equal(out.ok, true, EXAMPLES[index].file + ': ' + JSON.stringify(out.errors.slice(0, 2)));
    const applied = applyScript(out.normalized, project);
    assert.equal(applied.ok, true, EXAMPLES[index].file);
  }
});

test('project info lists the ids and parses', () => {
  const project = projectWithMedia();
  const checked = validateScript(REPLACE, context(project));
  applyScript(checked.normalized, project);

  const built = buildProjectInfo(project, { build: 'test' });
  const parsed = JSON.parse(built.text);
  assert.equal(parsed.format, 'shorts-editor-project-info');
  assert.equal(parsed.sources.length, 3);
  assert.equal(parsed.sources[0].label, 'V1');
  assert.equal(parsed.sources[2].label, 'A1');
  assert.equal(parsed.edit.timeline.length, 2);
  assert.ok(parsed.edit.timeline[0].id);
  assert.ok(built.bytes < 60 * 1024);
});

test('the current edit round trips as a replace script', () => {
  const project = projectWithMedia();
  const checked = validateScript(REPLACE, context(project));
  applyScript(checked.normalized, project);

  const edit = currentEdit(project);
  const script = {
    format: 'shorts-editor-script',
    version: 1,
    mode: 'replace',
    timeline: edit.timeline,
    layers: edit.layers,
    captions: edit.captions === 'none' ? undefined : edit.captions,
    audio: edit.audio,
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true, JSON.stringify(out.errors.slice(0, 3)));
  applyScript(out.normalized, project);
  assert.equal(project.getSegments().length, 2);
  assert.equal(project.getOverlays().length, 1);
});

test('an old version 1 save still loads', () => {
  const oldSave = {
    version: 1,
    savedAt: 1,
    sources: [{ id: 'src-1', name: 'a.mp4', type: 'video/mp4', size: 10, duration: 5, width: 1080, height: 1920, hasFile: true }],
    segments: [{ id: 'seg-1', sourceId: 'src-1', inPoint: 0, outPoint: 5 }],
    overlays: [],
    captions: { cues: [], style: {}, signature: '' },
    audio: { originalVolume: 1, originalMuted: false, music: null },
  };
  const back = deserialiseProject(oldSave);
  assert.ok(back, 'old save refused');
  assert.equal(back.version, STORAGE_VERSION);
  assert.equal(back.segments[0].volume, 1);
  assert.deepEqual(back.audio.files, []);
  assert.deepEqual(back.scripts.log, []);
});

test('a new save keeps the audio library and the script log', () => {
  const project = projectWithMedia();
  project.recordScript({ name: 'Test', mode: 'replace', summary: 'x', textSize: 10, ok: true }, '{"a":1}');
  const data = serialiseProject({
    sources: project.getSources(),
    segments: project.getSegments(),
    overlays: project.getOverlays(),
    captions: project.getCaptions(),
    audio: project.getAudio(),
    storedFiles: [],
    scripts: project.getScripts(),
  });
  const back = deserialiseProject(JSON.parse(JSON.stringify(data)));
  assert.equal(back.audio.files.length, 1);
  assert.equal(back.audio.files[0].label, 'A1');
  assert.equal(back.scripts.log.length, 1);
});

test('the validator never throws on rubbish', () => {
  const project = projectWithMedia();
  const nasty = [
    null, undefined, [], 'x', 42, { timeline: 'no' }, { timeline: [null, 1, 'x'] },
    { format: 'shorts-editor-script', version: 1, timeline: [{ source: {}, in: 'x', out: null }] },
    { format: 'shorts-editor-script', version: 1, layers: [{ text: 123 }] },
    { format: 'shorts-editor-script', version: 1, audio: { music: { source: 5 } } },
  ];
  for (const item of nasty) {
    const out = validateScript(item, context(project));
    assert.equal(typeof out.ok, 'boolean');
    assert.ok(Array.isArray(out.errors));
  }
});

test('the examples printed in the guide pass the validator', () => {
  const project = projectWithMedia();
  const guide = buildGuide();

  for (const example of EXAMPLES) {
    // The guide prints the same JSON the file holds, so take it from there.
    assert.ok(guide.includes(example.json.trim().slice(0, 40)), example.file + ' is not in the guide');

    const script = JSON.parse(example.json);
    const out = validateScript(script, context(project));
    assert.equal(out.ok, true, example.file + ': ' + JSON.stringify(out.errors.slice(0, 2)));

    const applied = applyScript(out.normalized, project);
    assert.equal(applied.ok, true, example.file + ' did not apply');
  }
});

console.log('\n' + count + ' tests passed');
