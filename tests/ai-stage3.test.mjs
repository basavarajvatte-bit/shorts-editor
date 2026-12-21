// tests/ai-stage3.test.mjs - transitions: timing, overlap, the pair on screen.
// Run with: node tests/ai-stage3.test.mjs

import assert from 'node:assert/strict';
import { createProject } from '../js/project.js';
import { evaluateFrame } from '../js/ai/evaluate.js';
import { validateScript } from '../js/ai/validate.js';
import { applyScript } from '../js/ai/apply.js';
import { crossfadeGains } from '../js/audioMix.js';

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

function twoClips(project, a, b) {
  const first = project.addSegment(a.id);
  const second = project.addSegment(b.id);
  project.updateSegment(first.id, { inPoint: 0, outPoint: 4 });
  project.updateSegment(second.id, { inPoint: 0, outPoint: 4 });
  return { first, second };
}

// --- timing -----------------------------------------------------------

test('without a transition the timeline is just the two clips', () => {
  const { project, a, b } = projectWithMedia();
  twoClips(project, a, b);
  assert.equal(project.totalDuration(), 8);
});

test('a transition makes the timeline shorter by its length', () => {
  const { project, a, b } = projectWithMedia();
  const { second } = twoClips(project, a, b);
  project.setTransition(second.id, { type: 'crossfade', duration: 0.5 });
  assert.equal(project.totalDuration(), 7.5);
});

test('a transition is at most half of the shorter clip', () => {
  const { project, a, b } = projectWithMedia();
  const { second } = twoClips(project, a, b);
  project.updateSegment(second.id, { outPoint: 1 }); // 1 s clip
  project.setTransition(second.id, { type: 'crossfade', duration: 2 });
  assert.equal(project.overlapOf(1), 0.5);
  assert.equal(project.totalDuration(), 4 + 1 - 0.5);
});

test('the second clip starts early by the overlap', () => {
  const { project, a, b } = projectWithMedia();
  const { first, second } = twoClips(project, a, b);
  project.setTransition(second.id, { type: 'crossfade', duration: 1 });
  const segments = project.getSegments();
  assert.equal(project.timelineTimeOf(segments[0].id, 0), 0);
  assert.equal(project.timelineTimeOf(segments[1].id, 0), 3); // 4 s clip minus 1 s overlap
});

test('the first clip has no transition of its own', () => {
  const { project, a, b } = projectWithMedia();
  const { first } = twoClips(project, a, b);
  project.setTransition(first.id, { type: 'crossfade', duration: 1 });
  assert.equal(project.overlapOf(0), 0);
  assert.equal(project.transitionAt(0.5), null);
});

// --- the pair on screen -----------------------------------------------

test('no transition is running outside the overlap', () => {
  const { project, a, b } = projectWithMedia();
  const { second } = twoClips(project, a, b);
  project.setTransition(second.id, { type: 'crossfade', duration: 1 });
  assert.equal(project.transitionAt(1), null);
  assert.equal(project.transitionAt(6), null);
});

test('inside the overlap both clips are reported with a progress', () => {
  const { project, a, b } = projectWithMedia();
  const { second } = twoClips(project, a, b);
  project.setTransition(second.id, { type: 'crossfade', duration: 1 });

  const start = project.transitionAt(3);
  assert.ok(start, 'no transition at the start');
  assert.equal(Math.round(start.progress * 100) / 100, 0);
  assert.equal(start.from.index, 0);
  assert.equal(start.to.index, 1);

  const middle = project.transitionAt(3.5);
  assert.equal(Math.round(middle.progress * 100) / 100, 0.5);

  const late = project.transitionAt(3.9);
  assert.ok(late.progress > 0.85 && late.progress <= 1);
});

test('the frame carries the transition and both clips', () => {
  const { project, a, b } = projectWithMedia();
  const { second } = twoClips(project, a, b);
  project.setTransition(second.id, { type: 'dipBlack', duration: 1 });

  const frame = evaluateFrame(project, 3.5);
  assert.ok(frame.transition);
  assert.equal(frame.transition.type, 'dipBlack');
  assert.equal(frame.transition.progress, 0.5);
  assert.equal(frame.transition.from.sourceId, a.id);
  assert.equal(frame.transition.to.sourceId, b.id);
  assert.ok(frame.item, 'the frame still has an item');
});

test('outside a transition the frame has none', () => {
  const { project, a, b } = projectWithMedia();
  const { second } = twoClips(project, a, b);
  project.setTransition(second.id, { type: 'crossfade', duration: 1 });
  assert.equal(evaluateFrame(project, 1).transition, null);
});

// --- sound ------------------------------------------------------------

test('the sound crossfades equally', () => {
  const start = crossfadeGains(0);
  assert.equal(Math.round(start.out * 100) / 100, 1);
  assert.equal(Math.round(start.in * 100) / 100, 0);

  const middle = crossfadeGains(0.5);
  assert.ok(Math.abs(middle.out - middle.in) < 1e-9);
  assert.ok(middle.out > 0.7 && middle.out < 0.72); // equal power, not linear

  const end = crossfadeGains(1);
  assert.equal(Math.round(end.out * 100) / 100, 0);
  assert.equal(Math.round(end.in * 100) / 100, 1);
});

// --- scripts ----------------------------------------------------------

test('a transition script applies and shortens the edit', () => {
  const { project, a, b } = projectWithMedia();
  twoClips(project, a, b);
  const script = {
    format: 'shorts-editor-script', version: 1, mode: 'replace',
    timeline: [
      { id: 'c1', source: 'V1', in: 0, out: 4 },
      { id: 'c2', source: 'V2', in: 0, out: 4, transition: { type: 'crossfade', duration: 1 } },
    ],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  assert.equal(out.normalized.totalDuration, 7);
  applyScript(out.normalized, project);
  assert.equal(project.totalDuration(), 7);
  assert.equal(project.getSegments()[1].transition.type, 'crossfade');
});

test('a transition on the first clip is dropped with a warning', () => {
  const { project, a, b } = projectWithMedia();
  twoClips(project, a, b);
  const script = {
    format: 'shorts-editor-script', version: 1,
    timeline: [{ id: 'c1', source: 'V1', in: 0, out: 4, transition: { type: 'crossfade' } }],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true);
  assert.ok(out.warnings.some((w) => /nothing before it/.test(w.message)), out.warnings.map((w) => w.message));
  assert.equal(out.normalized.timeline[0].transition, null);
});

test('a transition longer than half a clip is clamped with a warning', () => {
  const { project, a, b } = projectWithMedia();
  twoClips(project, a, b);
  const script = {
    format: 'shorts-editor-script', version: 1,
    timeline: [
      { id: 'c1', source: 'V1', in: 0, out: 1 },
      { id: 'c2', source: 'V2', in: 0, out: 1, transition: { type: 'wipeLeft', duration: 2 } },
    ],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, true);
  assert.ok(out.warnings.some((w) => /at most half/.test(w.message)), out.warnings.map((w) => w.message));
  assert.equal(out.normalized.timeline[1].transition.duration, 0.5);
});

test('an unknown transition name gets a suggestion', () => {
  const { project, a, b } = projectWithMedia();
  twoClips(project, a, b);
  const script = {
    format: 'shorts-editor-script', version: 1,
    timeline: [
      { id: 'c1', source: 'V1', in: 0, out: 4 },
      { id: 'c2', source: 'V2', in: 0, out: 4, transition: { type: 'crossfadee' } },
    ],
  };
  const out = validateScript(script, context(project));
  assert.equal(out.ok, false);
  assert.ok(/Did you mean "crossfade"/.test(out.errors[0].message), out.errors[0].message);
});

console.log('\n' + count + ' tests passed');
