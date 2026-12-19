// tests/project.test.mjs - tests for js/project.js only.
// Run with: node tests/project.test.mjs

import assert from 'node:assert/strict';
import { createProject, MIN_SEGMENT, MAX_SOURCES } from '../js/project.js';

let count = 0;

function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// A fresh project with one 5 second source.
function projectWithClip(duration = 5) {
  const project = createProject();
  const source = project.addSource({ url: 'blob:test', duration, width: 1080, height: 1920 });
  assert.ok(source, 'source should be added');
  const segment = project.addSegment(source.id);
  assert.ok(segment, 'segment should be added');
  return { project, source, segment };
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}

// --- sources -----------------------------------------------------------

test('addSource stops at 5 sources', () => {
  const project = createProject();
  for (let i = 0; i < MAX_SOURCES; i++) {
    assert.ok(project.addSource({ url: 'blob:' + i, duration: 3 }));
  }
  assert.equal(project.addSource({ url: 'blob:extra', duration: 3 }), false);
  assert.equal(project.getSources().length, MAX_SOURCES);
});

test('addSegment uses the full clip and appends to the end', () => {
  const { project, source } = projectWithClip(5);
  const second = project.addSegment(source.id);
  assert.ok(second);
  assert.equal(round(project.totalDuration()), 10);
  const segments = project.getSegments();
  assert.equal(segments.length, 2);
  assert.equal(segments[1].inPoint, 0);
  assert.equal(segments[1].outPoint, 5);
});

test('addSegment rejects an unknown source and a too short clip', () => {
  const project = createProject();
  assert.equal(project.addSegment('nope'), false);
  const short = project.addSource({ url: 'blob:short', duration: 0.1 });
  assert.equal(project.addSegment(short.id), false);
});

// --- split -------------------------------------------------------------

test('split makes two segments and keeps the total duration', () => {
  const { project, segment } = projectWithClip(5);
  assert.equal(project.split(segment.id, 2), true);

  const segments = project.getSegments();
  assert.equal(segments.length, 2);
  assert.deepEqual([segments[0].inPoint, segments[0].outPoint], [0, 2]);
  assert.deepEqual([segments[1].inPoint, segments[1].outPoint], [2, 5]);
  assert.equal(round(project.totalDuration()), 5);
  assert.equal(segments[0].sourceId, segments[1].sourceId);
});

test('split exactly MIN_SEGMENT from an end is allowed', () => {
  const { project, segment } = projectWithClip(5);
  assert.equal(project.split(segment.id, MIN_SEGMENT), true);
  const first = project.getSegments()[0];
  assert.equal(round(first.outPoint - first.inPoint), MIN_SEGMENT);
});

test('split closer than MIN_SEGMENT to an end is refused', () => {
  const { project, segment } = projectWithClip(5);
  assert.equal(project.split(segment.id, 0.1), false);
  assert.equal(project.split(segment.id, 4.95), false);
  assert.equal(project.getSegments().length, 1);
});

test('split on the second segment uses timeline time', () => {
  const { project, segment } = projectWithClip(5);
  project.split(segment.id, 2);
  const right = project.getSegments()[1];
  // Timeline time 3.5 is 1.5 s into the second segment (which starts at 2).
  assert.equal(project.split(right.id, 3.5), true);
  const segments = project.getSegments();
  assert.equal(segments.length, 3);
  assert.equal(round(segments[2].inPoint), 3.5);
  assert.equal(round(segments[2].outPoint), 5);
});

// --- trim --------------------------------------------------------------

test('setTrimStart cuts the head of a segment', () => {
  const { project, segment } = projectWithClip(5);
  assert.equal(project.setTrimStart(segment.id, 1.5), true);
  const trimmed = project.getSegments()[0];
  assert.equal(round(trimmed.inPoint), 1.5);
  assert.equal(round(trimmed.outPoint), 5);
  assert.equal(round(project.totalDuration()), 3.5);
});

test('setTrimEnd cuts the tail of a segment', () => {
  const { project, segment } = projectWithClip(5);
  assert.equal(project.setTrimEnd(segment.id, 3), true);
  const trimmed = project.getSegments()[0];
  assert.equal(round(trimmed.inPoint), 0);
  assert.equal(round(trimmed.outPoint), 3);
  assert.equal(round(project.totalDuration()), 3);
});

test('trim cannot go below MIN_SEGMENT', () => {
  const { project, segment } = projectWithClip(5);
  assert.equal(project.setTrimStart(segment.id, 4.9), false);
  assert.equal(project.setTrimEnd(segment.id, 0.1), false);
  assert.equal(round(project.totalDuration()), 5);
});

test('trim with no effect is refused', () => {
  const { project, segment } = projectWithClip(5);
  assert.equal(project.setTrimStart(segment.id, 0), false);
  assert.equal(project.setTrimEnd(segment.id, 5), false);
  assert.equal(project.setTrimEnd(segment.id, 9), false);
});

test('trim on the second segment uses timeline time', () => {
  const { project, source, segment } = projectWithClip(5);
  const second = project.addSegment(source.id); // starts at timeline 5
  assert.equal(project.setTrimStart(second.id, 7), true);
  const trimmed = project.getSegments()[1];
  assert.equal(round(trimmed.inPoint), 2);
  assert.equal(round(project.totalDuration()), 8);
  assert.equal(round(project.timelineTimeOf(second.id, 2)), 5);
});

// --- delete and move ---------------------------------------------------

test('deleteSegment removes a segment and updates the total', () => {
  const { project, source, segment } = projectWithClip(5);
  const second = project.addSegment(source.id);
  assert.equal(project.deleteSegment(second.id), true);
  assert.equal(project.getSegments().length, 1);
  assert.equal(round(project.totalDuration()), 5);
  assert.equal(project.deleteSegment('missing'), false);
  assert.equal(project.getSegments()[0].id, segment.id);
});

test('moveSegment swaps neighbours and refuses the edges', () => {
  const { project, source, segment } = projectWithClip(5);
  const second = project.addSegment(source.id);

  assert.equal(project.moveSegment(segment.id, -1), false);   // already first
  assert.equal(project.moveSegment(second.id, 1), false);     // already last
  assert.equal(project.moveSegment(segment.id, 1), true);

  const segments = project.getSegments();
  assert.equal(segments[0].id, second.id);
  assert.equal(segments[1].id, segment.id);
  assert.equal(project.moveSegment(segment.id, 0), false);    // bad direction
});

// --- undo --------------------------------------------------------------

test('undo restores the previous segment list', () => {
  const { project, segment } = projectWithClip(5);
  project.split(segment.id, 2);
  assert.equal(project.getSegments().length, 2);

  assert.equal(project.undo(), true);
  assert.equal(project.getSegments().length, 1);
  assert.equal(round(project.totalDuration()), 5);

  // Adding the clip was itself an undo step, so one more undo empties it.
  assert.equal(project.canUndo(), true);
  assert.equal(project.undo(), true);
  assert.equal(project.getSegments().length, 0);
  assert.equal(project.canUndo(), false);
  assert.equal(project.undo(), false);
});

test('undo walks back through several changes', () => {
  const { project, source, segment } = projectWithClip(5);
  project.split(segment.id, 2);        // 2 segments
  project.addSegment(source.id);       // 3 segments
  project.deleteSegment(segment.id);   // 2 segments

  assert.equal(project.getSegments().length, 2);
  assert.equal(project.undo(), true);
  assert.equal(project.getSegments().length, 3);
  assert.equal(project.undo(), true);
  assert.equal(project.getSegments().length, 2);
  assert.equal(project.undo(), true);
  assert.equal(project.getSegments().length, 1);
});

test('a refused action does not add an undo step', () => {
  const { project, segment } = projectWithClip(5);
  project.split(segment.id, 2);       // one real change
  assert.equal(project.split(segment.id, 0.05), false);
  assert.equal(project.setTrimStart(segment.id, 0), false);
  assert.equal(project.undo(), true);
  assert.equal(project.getSegments().length, 1);
});

test('undo history is capped at 30 steps', () => {
  const { project, source } = projectWithClip(1);
  for (let i = 0; i < 40; i++) project.addSegment(source.id);
  assert.equal(project.getSegments().length, 41);

  let steps = 0;
  while (project.undo()) steps++;
  assert.equal(steps, 30);
  assert.equal(project.getSegments().length, 41 - 30);
});

// --- time lookups ------------------------------------------------------

test('segmentAt finds the right segment and offset', () => {
  const { project, segment } = projectWithClip(5);
  project.split(segment.id, 2); // 0..2 and 2..5

  const first = project.segmentAt(1);
  assert.equal(first.index, 0);
  assert.equal(round(first.offsetInSegment), 1);
  assert.equal(round(first.segmentStart), 0);

  const second = project.segmentAt(3.5);
  assert.equal(second.index, 1);
  assert.equal(round(second.offsetInSegment), 1.5);
  assert.equal(round(second.segmentStart), 2);

  // the boundary belongs to the next segment
  assert.equal(project.segmentAt(2).index, 1);
  // outside the timeline is clamped
  assert.equal(project.segmentAt(-4).index, 0);
  assert.equal(round(project.segmentAt(99).offsetInSegment), 3);
});

test('segmentAt on an empty project returns null', () => {
  assert.equal(createProject().segmentAt(0), null);
});

test('timelineTimeOf maps a source time to the timeline', () => {
  const { project, source, segment } = projectWithClip(5);
  project.split(segment.id, 2);
  const right = project.getSegments()[1];
  // 3 s into the source, on the second segment that starts at 2 on the timeline
  assert.equal(round(project.timelineTimeOf(right.id, 3)), 3);
  assert.equal(round(project.timelineTimeOf(right.id, 2)), 2);
  assert.equal(project.timelineTimeOf('missing', 1), null);
  // and a source that is used twice still maps by segment
  const again = project.addSegment(source.id); // starts at timeline 5
  assert.equal(round(project.timelineTimeOf(again.id, 1)), 6);
});

test('totalDuration adds every segment', () => {
  const { project, source } = projectWithClip(2.5);
  project.addSegment(source.id);
  project.addSegment(source.id);
  assert.equal(round(project.totalDuration()), 7.5);
});

console.log('\n' + count + ' tests passed');
