// tests/ai-stage1.test.mjs - easing, keyframes, speed, stills, transform.
// Run with: node tests/ai-stage1.test.mjs

import assert from 'node:assert/strict';
import { createProject } from '../js/project.js';
import { ease, EASING_NAMES, valueAt, resolveNumber, keyTime, sortKeys } from '../js/ai/easing.js';
import { evaluateFrame, evaluateItem, fadeFactor, canvasSize } from '../js/ai/evaluate.js';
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
  const b = project.addSource({ file: f('two.mp4'), url: 'blob:two', duration: 8, width: 1080, height: 1920 });
  return { project, a, b };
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

// --- easing -----------------------------------------------------------

test('every easing starts at 0 and ends at 1', () => {
  for (const name of EASING_NAMES) {
    assert.ok(Math.abs(ease(name, 0)) < 1e-9, name + ' at 0');
    assert.ok(Math.abs(ease(name, 1) - 1) < 1e-9, name + ' at 1');
  }
});

test('linear is a straight line', () => {
  assert.equal(ease('linear', 0.5), 0.5);
  assert.equal(ease('linear', 0.25), 0.25);
});

test('easeIn starts slow, easeOut starts fast', () => {
  assert.ok(ease('easeIn', 0.25) < 0.25);
  assert.ok(ease('easeOut', 0.25) > 0.25);
  assert.equal(ease('easeInOut', 0.5), 0.5);
});

test('hold stays put until the end', () => {
  assert.equal(ease('hold', 0.99), 0);
  assert.equal(ease('hold', 1), 1);
});

test('the curves are monotonic where they should be', () => {
  for (const name of ['linear', 'easeIn', 'easeOut', 'easeInOut']) {
    let previous = -1;
    for (let i = 0; i <= 20; i++) {
      const value = ease(name, i / 20);
      assert.ok(value >= previous - 1e-9, name + ' dipped at ' + i);
      previous = value;
    }
  }
});

test('backOut overshoots a little', () => {
  let peak = 0;
  for (let i = 0; i <= 20; i++) peak = Math.max(peak, ease('backOut', i / 20));
  assert.ok(peak > 1, 'no overshoot');
});

test('key times understand seconds, percent and end', () => {
  assert.equal(keyTime(2, 10), 2);
  assert.equal(keyTime('50%', 10), 5);
  assert.equal(keyTime('end', 10), 10);
  assert.equal(keyTime('100%', 4), 4);
});

test('keys are sorted and hold before and after', () => {
  const keys = [{ t: 2, v: 3 }, { t: 0, v: 1 }];
  assert.deepEqual(sortKeys(keys, 10).map((k) => k.t), [0, 2]);
  assert.equal(valueAt([{ t: 1, v: 5 }], 0, 10), 5);
  assert.equal(valueAt([{ t: 1, v: 5 }], 9, 10), 5);
});

test('a value between two keys is interpolated', () => {
  const keys = [{ t: 0, v: 1, ease: 'linear' }, { t: 2, v: 3 }];
  assert.equal(valueAt(keys, 1, 10), 2);
  assert.equal(valueAt(keys, 0.5, 10), 1.5);
});

test('a percent key uses the owner length', () => {
  const keys = [{ t: '0%', v: 1 }, { t: '100%', v: 2 }];
  assert.equal(valueAt(keys, 5, 10), 1.5);
});

test('resolveNumber takes a number or a movement', () => {
  assert.equal(resolveNumber(2, 0, 10, 0), 2);
  assert.equal(resolveNumber({ keys: [{ t: 0, v: 0 }, { t: 10, v: 10 }] }, 5, 10, 0), 5);
  assert.equal(resolveNumber(undefined, 0, 10, 7), 7);
});

// --- speed ------------------------------------------------------------

test('a clip at 2x is half as long', () => {
  const { project, a } = projectWithMedia();
  const segment = project.addSegment(a.id);
  project.updateSegment(segment.id, { speed: 2 });
  assert.equal(project.durationOf(project.getSegments()[0]), 5);
  assert.equal(project.totalDuration(), 5);
});

test('a clip at 0.5x is twice as long', () => {
  const { project, a } = projectWithMedia();
  const segment = project.addSegment(a.id);
  project.updateSegment(segment.id, { speed: 0.5 });
  assert.equal(project.durationOf(project.getSegments()[0]), 20);
});

test('timeline times follow the speed', () => {
  const { project, a } = projectWithMedia();
  const segment = project.addSegment(a.id);
  project.updateSegment(segment.id, { speed: 2, inPoint: 0, outPoint: 4 });
  // source second 2 sits at timeline second 1
  assert.equal(project.timelineTimeOf(segment.id, 2), 1);
});

test('segmentAt lands in the right clip at speed', () => {
  const { project, a, b } = projectWithMedia();
  const first = project.addSegment(a.id);
  project.updateSegment(first.id, { speed: 2 }); // 5 s on the timeline
  project.addSegment(b.id);                       // 8 s
  const hit = project.segmentAt(6);
  assert.equal(hit.index, 1);
  assert.ok(Math.abs(hit.offsetInSegment - 1) < 1e-9);
});

test('splitting a 2x clip cuts the source twice as far', () => {
  const { project, a } = projectWithMedia();
  const segment = project.addSegment(a.id);
  project.updateSegment(segment.id, { speed: 2, inPoint: 0, outPoint: 8 }); // 4 s on the timeline
  project.split(segment.id, 2); // timeline 2 s -> source 4 s
  const parts = project.getSegments();
  assert.equal(parts.length, 2);
  assert.equal(parts[0].outPoint, 4);
  assert.equal(parts[1].inPoint, 4);
  assert.equal(project.totalDuration(), 4);
});

test('trimming a 2x clip moves the source by cut x speed', () => {
  const { project, a } = projectWithMedia();
  const segment = project.addSegment(a.id);
  project.updateSegment(segment.id, { speed: 2 });
  project.setTrimStart(segment.id, 1); // 1 timeline second = 2 source seconds
  assert.equal(project.getSegments()[0].inPoint, 2);
});

// --- stills and colour cards -------------------------------------------

test('a freeze and a colour card sit on the timeline', () => {
  const { project, a } = projectWithMedia();
  project.addSegment(a.id);            // 10 s
  project.addFreeze(a.id, 3, 1.5);     // 1.5 s
  project.addColorItem('#101018', 2);  // 2 s
  assert.equal(project.getSegments().length, 3);
  assert.equal(project.totalDuration(), 13.5);
});

test('a colour card draws its own colour and no video', () => {
  const { project } = projectWithMedia();
  project.addColorItem('#ff0000', 2);
  const frame = evaluateFrame(project, 1);
  assert.equal(frame.item.type, 'color');
  assert.equal(frame.item.color, '#ff0000');
  assert.equal(frame.item.sourceId, null);
});

test('a freeze holds one moment of the source', () => {
  const { project, a } = projectWithMedia();
  project.addFreeze(a.id, 4, 2);
  const frame = evaluateFrame(project, 1.5);
  assert.equal(frame.item.type, 'freeze');
  assert.equal(frame.item.sourceTime, 4);
});

// --- transform, fades, canvas -----------------------------------------

test('a slow zoom changes the scale over time', () => {
  const segment = {
    type: 'clip', inPoint: 0, durationOf: 4,
    transform: { scale: { keys: [{ t: 0, v: 1, ease: 'linear' }, { t: 4, v: 1.5 }] } },
  };
  const start = evaluateItem(segment, 0);
  const middle = evaluateItem(segment, 2);
  const end = evaluateItem(segment, 4);
  assert.equal(start.transform.scale, 1);
  assert.equal(middle.transform.scale, 1.25);
  assert.equal(end.transform.scale, 1.5);
});

test('the source time follows the speed', () => {
  const segment = { type: 'clip', inPoint: 2, speed: 2, durationOf: 2 };
  const item = evaluateItem(segment, 1);
  assert.equal(item.sourceTime, 4);
});

test('fades only touch the ends', () => {
  assert.equal(fadeFactor(0, 4, 1, 1), 0);
  assert.equal(fadeFactor(0.5, 4, 1, 1), 0.5);
  assert.equal(fadeFactor(2, 4, 1, 1), 1);
  assert.equal(fadeFactor(3.5, 4, 1, 1), 0.5);
  assert.equal(fadeFactor(4, 4, 1, 1), 0);
  assert.equal(fadeFactor(2, 4, 0, 0), 1);
});

test('a fade lowers the picture opacity', () => {
  const segment = { type: 'clip', durationOf: 2, fadeIn: 1, fadeOut: 0 };
  assert.equal(evaluateItem(segment, 0).transform.opacity, 0);
  assert.equal(evaluateItem(segment, 2).transform.opacity, 1);
});

test('the canvas size follows the aspect', () => {
  assert.deepEqual(canvasSize('9:16'), { width: 1080, height: 1920 });
  assert.deepEqual(canvasSize('1:1'), { width: 1080, height: 1080 });
  assert.deepEqual(canvasSize('4:5'), { width: 1080, height: 1350 });
  assert.deepEqual(canvasSize('16:9'), { width: 1920, height: 1080 });
  assert.deepEqual(canvasSize('nonsense'), { width: 1080, height: 1920 });
});

test('the frame carries the canvas and the background', () => {
  const { project, a } = projectWithMedia();
  project.addSegment(a.id);
  project.setCanvas({ aspect: '1:1', background: '#123456' });
  const frame = evaluateFrame(project, 1);
  assert.equal(frame.canvas.aspect, '1:1');
  assert.equal(frame.canvas.width, 1080);
  assert.equal(frame.canvas.height, 1080);
  assert.equal(frame.canvas.background, '#123456');
});

// --- scripts ----------------------------------------------------------

test('a speed script applies and shortens the edit', () => {
  const { project, a } = projectWithMedia();
  project.addSegment(a.id);
  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    timeline: [{ id: 'c1', source: 'V1', in: 0, out: 8, speed: 2 }],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  assert.equal(out.normalized.timeline[0].duration, 4);
  assert.equal(out.normalized.totalDuration, 4);
  applyScript(out.normalized, project);
  assert.equal(project.totalDuration(), 4);
  assert.equal(project.getSegments()[0].speed, 2);
});

test('a too-short clip after speed is refused', () => {
  const { project, a } = projectWithMedia();
  project.addSegment(a.id);
  const script = {
    format: 'shorts-editor-script', version: 1,
    timeline: [{ source: 'V1', in: 0, out: 0.5, speed: 4 }],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, false);
  assert.ok(/at least 0.2 seconds/.test(out.errors[0].message), out.errors[0].message);
});

test('a colour card and a freeze apply from a script', () => {
  const { project, a } = projectWithMedia();
  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    timeline: [
      { id: 'k1', type: 'color', color: '#101018', duration: 1.5 },
      { id: 'f1', type: 'freeze', source: 'V1', at: 3, duration: 1 },
      { id: 'c1', source: 'V1', in: 0, out: 2 },
    ],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  applyScript(out.normalized, project);
  const segments = project.getSegments();
  assert.equal(segments.length, 3);
  assert.equal(segments[0].type, 'color');
  assert.equal(segments[1].type, 'freeze');
  assert.equal(project.totalDuration(), 4.5);
});

test('transform and canvas apply from a script', () => {
  const { project, a } = projectWithMedia();
  project.addSegment(a.id);
  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    canvas: { aspect: '1:1', background: '#000000' },
    timeline: [{
      id: 'c1', source: 'V1', in: 0, out: 4, fit: 'fit',
      transform: { scale: { keys: [{ t: 0, v: 1 }, { t: 4, v: 1.2 }] }, flipX: true },
    }],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  applyScript(out.normalized, project);

  assert.equal(project.getCanvas().aspect, '1:1');
  const segment = project.getSegments()[0];
  assert.equal(segment.fit, 'fit');
  assert.equal(segment.transform.flipX, true);
  assert.ok(segment.transform.scale.keys);

  const frame = evaluateFrame(project, 2);
  assert.equal(frame.canvas.width, 1080);
  assert.ok(Math.abs(frame.item.transform.scale - 1.1) < 0.001);
});

test('an old project looks exactly as before', () => {
  // A project saved before Stage 1 has no speed, fit, fades or transform.
  const project = createProject();
  const source = project.addSource({ file: { name: 'a.mp4', size: 1 }, url: 'blob:a', duration: 6, width: 1920, height: 1080 });
  const segment = project.addSegment(source.id);
  project.restoreProject({
    sources: [{ id: source.id, name: 'a.mp4', duration: 6, width: 1920, height: 1080 }],
    segments: [{ id: segment.id, sourceId: source.id, inPoint: 0, outPoint: 6 }],
    overlays: [],
    captions: { cues: [], style: {}, signature: '' },
    audio: { originalVolume: 1, originalMuted: false, music: null },
  });

  const back = project.getSegments()[0];
  assert.equal(back.speed, 1);
  assert.equal(back.fit, null);
  assert.equal(back.fadeIn, 0);
  assert.equal(project.durationOf(back), 6);

  const frame = evaluateFrame(project, 3);
  assert.equal(frame.canvas.aspect, '9:16');
  assert.equal(frame.item.sourceTime, 3);
  assert.equal(frame.item.transform.scale, 1);
  assert.equal(frame.item.transform.x, 0.5);
  assert.equal(frame.item.transform.opacity, 1);
  assert.equal(frame.item.fade, 1);
});

console.log('\n' + count + ' tests passed');
