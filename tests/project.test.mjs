// tests/project.test.mjs - tests for js/project.js only.
// Run with: node tests/project.test.mjs

import assert from 'node:assert/strict';
import {
  createProject,
  MIN_SEGMENT,
  MIN_OVERLAY,
  MAX_SOURCES,
  FAMILIES,
} from '../js/project.js';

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

test('undo history is capped at 50 steps', () => {
  const { project, source } = projectWithClip(1);
  for (let i = 0; i < 60; i++) project.addSegment(source.id);
  assert.equal(project.getSegments().length, 61);

  let steps = 0;
  while (project.undo()) steps++;
  assert.equal(steps, 50);
  assert.equal(project.getSegments().length, 61 - 50);
});

// --- redo --------------------------------------------------------------

test('redo puts an undone change back', () => {
  const { project, segment } = projectWithClip(5);
  project.split(segment.id, 2);
  assert.equal(project.getSegments().length, 2);

  assert.equal(project.undo(), true);
  assert.equal(project.getSegments().length, 1);
  assert.equal(project.canRedo(), true);

  assert.equal(project.redo(), true);
  assert.equal(project.getSegments().length, 2);
  assert.equal(project.canRedo(), false);
  assert.equal(project.redo(), false);
});

test('redo walks forward through several undone steps', () => {
  const { project, source, segment } = projectWithClip(5);
  project.split(segment.id, 2);
  project.addSegment(source.id);
  project.deleteSegment(segment.id);

  assert.equal(project.undo(), true);
  assert.equal(project.undo(), true);
  assert.equal(project.undo(), true);
  assert.equal(project.getSegments().length, 1);

  assert.equal(project.redo(), true);
  assert.equal(project.getSegments().length, 2);
  assert.equal(project.redo(), true);
  assert.equal(project.getSegments().length, 3);
  assert.equal(project.redo(), true);
  assert.equal(project.getSegments().length, 2);
  assert.equal(project.canRedo(), false);
});

test('a new edit clears the redo list', () => {
  const { project, segment } = projectWithClip(5);
  project.split(segment.id, 2);
  project.undo();
  assert.equal(project.canRedo(), true);

  project.setTrimEnd(project.getSegments()[0].id, 3); // a new change
  assert.equal(project.canRedo(), false);
  assert.equal(project.redo(), false);
});

test('redo covers trims, moves, text, captions and music', () => {
  const { project, source, segment } = projectWithClip(10);

  // trim
  project.setTrimStart(segment.id, 1);
  const trimmed = project.getSegments()[0].inPoint;
  project.undo();
  project.redo();
  assert.equal(round(project.getSegments()[0].inPoint), round(trimmed));

  // move
  const second = project.addSegment(source.id);
  project.moveSegment(second.id, -1);
  const firstId = project.getSegments()[0].id;
  project.undo();
  project.redo();
  assert.equal(project.getSegments()[0].id, firstId);

  // text overlay
  const overlay = project.addOverlay(1);
  project.updateOverlay(overlay.id, { text: 'changed' });
  project.undo();
  project.redo();
  assert.equal(project.getOverlays()[0].text, 'changed');

  // captions
  project.setCaptions([{ start: 0, end: 1, text: 'hi' }], 'sig');
  project.undo();
  project.redo();
  assert.equal(project.getCaptions().cues.length, 1);

  // music
  project.setMusic({ name: 'a.mp3', url: 'blob:a', duration: 10 });
  project.undo();
  project.redo();
  assert.equal(project.getAudio().music.name, 'a.mp3');
});

test('undo and redo keep the music object usable', () => {
  const { project } = projectWithClip(10);
  project.setMusic({ name: 'song.mp3', url: 'blob:song', duration: 20 });
  project.updateMusic({ volume: 0.3 });
  project.removeMusic();

  project.undo();                       // music back
  assert.ok(project.getAudio().music);
  assert.equal(project.getAudio().music.url, 'blob:song');

  project.redo();                       // music gone again
  assert.equal(project.getAudio().music, null);

  project.undo();
  assert.equal(project.getAudio().music.volume, 0.3);
});

test('clearAll leaves no undo or redo steps behind', () => {
  const { project, segment } = projectWithClip(5);
  project.split(segment.id, 2);
  project.undo();
  assert.equal(project.canRedo(), true);

  project.clearAll();
  assert.equal(project.canUndo(), false);
  assert.equal(project.canRedo(), false);
  assert.equal(project.undo(), false);
  assert.equal(project.redo(), false);
  assert.equal(project.getSegments().length, 0);
});

test('undo ends an open editing group first', () => {
  const { project, segment } = projectWithClip(5);
  project.beginUndoGroup();
  project.setTrimEnd(segment.id, 4);
  // Undo while the group is still open must still work.
  assert.equal(project.undo(), true);
  assert.equal(round(project.getSegments()[0].outPoint), 5);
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

// --- text overlays -----------------------------------------------------

function projectWithText() {
  const { project, source, segment } = projectWithClip(10);
  const overlay = project.addOverlay(2);
  assert.ok(overlay, 'overlay should be added');
  return { project, source, segment, overlay };
}

test('addOverlay uses the defaults and the given start', () => {
  const { overlay } = projectWithText();
  assert.equal(overlay.text, 'Your text');
  assert.equal(overlay.start, 2);
  assert.equal(overlay.end, 5);            // 3 s default
  assert.equal(overlay.x, 0.5);
  assert.equal(overlay.y, 0.5);
  assert.equal(overlay.size, 72);
  assert.equal(overlay.color, '#ffffff');
  assert.equal(overlay.family, 'sans-serif');
  assert.equal(overlay.bold, false);
  assert.equal(overlay.italic, false);
  assert.equal(overlay.outline, true);
  assert.equal(overlay.box, false);
});

test('addOverlay clamps the end to the timeline end', () => {
  const { project } = projectWithClip(4);
  const overlay = project.addOverlay(3);   // 3 + 3 s would pass the 4 s end
  assert.equal(overlay.start, 3);
  assert.equal(overlay.end, 4);
});

test('addOverlay keeps at least MIN_OVERLAY at the very end', () => {
  const { project } = projectWithClip(4);
  const overlay = project.addOverlay(4);   // right at the end
  assert.equal(round(overlay.end - overlay.start), MIN_OVERLAY);
  assert.equal(round(overlay.end), 4);
  assert.equal(round(overlay.start), 3.5);
});

test('addOverlay needs a timeline', () => {
  const project = createProject();
  assert.equal(project.addOverlay(0), false);
});

test('updateOverlay changes fields and clamps the size', () => {
  const { project, overlay } = projectWithText();
  assert.equal(project.updateOverlay(overlay.id, { text: '\u0928\u092e\u0938\u094d\u0924\u0947 Hello' }), true);
  assert.equal(project.getOverlays()[0].text, '\u0928\u092e\u0938\u094d\u0924\u0947 Hello');

  project.updateOverlay(overlay.id, { size: 5 });
  assert.equal(project.getOverlays()[0].size, 24);
  project.updateOverlay(overlay.id, { size: 900 });
  assert.equal(project.getOverlays()[0].size, 200);

  project.updateOverlay(overlay.id, { color: '#f00' });
  assert.equal(project.getOverlays()[0].color, '#ff0000');

  project.updateOverlay(overlay.id, { family: 'serif' });
  assert.equal(project.getOverlays()[0].family, 'serif');
  project.updateOverlay(overlay.id, { family: 'comic' });
  assert.equal(project.getOverlays()[0].family, 'serif'); // bad value ignored

  project.updateOverlay(overlay.id, { bold: true, italic: true, outline: false, box: true });
  const changed = project.getOverlays()[0];
  assert.equal(changed.bold, true);
  assert.equal(changed.italic, true);
  assert.equal(changed.outline, false);
  assert.equal(changed.box, true);

  project.updateOverlay(overlay.id, { x: 2, y: -1 });
  assert.equal(project.getOverlays()[0].x, 1);
  assert.equal(project.getOverlays()[0].y, 0);

  assert.equal(project.updateOverlay('missing', { text: 'x' }), false);
});

test('updateOverlay refuses a shorter-than-minimum range', () => {
  const { project, overlay } = projectWithText();
  assert.equal(project.updateOverlay(overlay.id, { start: 4.8 }), false); // 0.2 s left
  assert.equal(project.updateOverlay(overlay.id, { end: 2.2 }), false);   // 0.2 s long
  assert.equal(project.getOverlays()[0].start, 2);
  assert.equal(project.getOverlays()[0].end, 5);
  // exactly MIN_OVERLAY is fine
  assert.equal(project.updateOverlay(overlay.id, { end: 2.5 }), true);
  assert.equal(round(project.getOverlays()[0].end - project.getOverlays()[0].start), MIN_OVERLAY);
});

test('deleteOverlay removes only that overlay', () => {
  const { project, overlay } = projectWithText();
  const second = project.addOverlay(6);
  assert.equal(project.getOverlays().length, 2);
  assert.equal(project.deleteOverlay(overlay.id), true);
  const left = project.getOverlays();
  assert.equal(left.length, 1);
  assert.equal(left[0].id, second.id);
  assert.equal(project.deleteOverlay('missing'), false);
});

test('overlaysAt uses start <= time < end', () => {
  const { project, overlay } = projectWithText(); // 2 .. 5
  assert.equal(project.overlaysAt(1.9).length, 0);
  assert.equal(project.overlaysAt(2).length, 1);
  assert.equal(project.overlaysAt(4.9).length, 1);
  assert.equal(project.overlaysAt(5).length, 0);
  assert.equal(project.overlaysAt(2)[0].id, overlay.id);
});

test('undo covers overlays', () => {
  const { project, overlay } = projectWithText();
  project.updateOverlay(overlay.id, { text: 'Changed' });
  assert.equal(project.getOverlays()[0].text, 'Changed');

  assert.equal(project.undo(), true);
  assert.equal(project.getOverlays()[0].text, 'Your text');

  // undo the add itself
  assert.equal(project.undo(), true);
  assert.equal(project.getOverlays().length, 0);
});

test('undo covers a deleted overlay', () => {
  const { project, overlay } = projectWithText();
  project.deleteOverlay(overlay.id);
  assert.equal(project.getOverlays().length, 0);
  assert.equal(project.undo(), true);
  assert.equal(project.getOverlays().length, 1);
  assert.equal(project.getOverlays()[0].id, overlay.id);
});

test('an undo group is one step, not one per change', () => {
  const { project, overlay } = projectWithText();
  const before = project.getOverlays()[0].text;

  project.beginUndoGroup();
  project.updateOverlay(overlay.id, { text: 'H' });
  project.updateOverlay(overlay.id, { text: 'He' });
  project.updateOverlay(overlay.id, { text: 'Hel' });
  project.endUndoGroup();

  assert.equal(project.getOverlays()[0].text, 'Hel');
  assert.equal(project.undo(), true);
  assert.equal(project.getOverlays()[0].text, before);   // back to before the session
  assert.equal(project.getOverlays().length, 1);          // the add was not undone
});

test('an empty undo group leaves no step behind', () => {
  const { project } = projectWithText();
  project.beginUndoGroup();
  project.endUndoGroup();

  // Two steps exist: adding the clip and adding the text.
  assert.equal(project.undo(), true);
  assert.equal(project.getOverlays().length, 0);
  assert.equal(project.undo(), true);
  assert.equal(project.getSegments().length, 0);
  assert.equal(project.canUndo(), false); // the empty group added nothing
});

test('overlays stay put when the video is edited', () => {
  const { project, source, segment, overlay } = projectWithText();
  const before = JSON.stringify(project.getOverlays());

  project.split(segment.id, 4);
  project.setTrimStart(segment.id, 1);
  project.setTrimEnd(segment.id, 3);
  const second = project.addSegment(source.id);
  project.moveSegment(second.id, -1);
  project.deleteSegment(second.id);

  assert.equal(JSON.stringify(project.getOverlays()), before);
});

test('overlays can sit past a shorter timeline and are still listed', () => {
  const { project, segment, overlay } = projectWithText(); // overlay 2..5, timeline 10 s
  project.setTrimEnd(segment.id, 3);                       // timeline now 3 s
  const after = project.getOverlays();
  assert.equal(after.length, 1);
  assert.equal(after[0].id, overlay.id);
  assert.equal(after[0].end, 5);        // not clamped: overlays keep their time
  assert.equal(project.overlaysAt(2.5).length, 1);
  assert.equal(project.overlaysAt(4).length, 1); // past the video end, still listed
});

test('clearAll removes overlays too', () => {
  const { project } = projectWithText();
  project.clearAll();
  assert.equal(project.getOverlays().length, 0);
  assert.equal(project.getSegments().length, 0);
  assert.equal(project.canUndo(), false);
});

test('families list matches the font dropdown', () => {
  assert.deepEqual(FAMILIES, ['sans-serif', 'serif', 'monospace', 'cursive']);
});

// --- audio settings ----------------------------------------------------

function projectWithMusic(duration = 10) {
  const { project, source, segment } = projectWithClip(duration);
  const music = project.setMusic({ name: 'song.mp3', url: 'blob:music', duration: 20 });
  assert.ok(music, 'music should be added');
  return { project, source, segment, music };
}

test('audio starts with full original sound and no music', () => {
  const project = createProject();
  const audio = project.getAudio();
  assert.equal(audio.originalVolume, 1);
  assert.equal(audio.originalMuted, false);
  assert.equal(audio.music, null);
});

test('setOriginalVolume clamps to 0..1', () => {
  const { project } = projectWithClip(5);
  project.setOriginalVolume(0.4);
  assert.equal(project.getAudio().originalVolume, 0.4);
  project.setOriginalVolume(3);
  assert.equal(project.getAudio().originalVolume, 1);
  project.setOriginalVolume(-2);
  assert.equal(project.getAudio().originalVolume, 0);
  assert.equal(project.setOriginalVolume('nope'), false);
});

test('setOriginalMuted toggles the mute flag', () => {
  const { project } = projectWithClip(5);
  project.setOriginalMuted(true);
  assert.equal(project.getAudio().originalMuted, true);
  project.setOriginalMuted(false);
  assert.equal(project.getAudio().originalMuted, false);
});

test('setMusic fills in the defaults', () => {
  const { project, music } = projectWithMusic();
  assert.equal(music.name, 'song.mp3');
  assert.equal(music.url, 'blob:music');
  assert.equal(music.duration, 20);
  assert.equal(music.startAt, 0);
  assert.equal(music.fromSecond, 0);
  assert.equal(music.volume, 0.6);
  assert.equal(music.loop, true);
  assert.equal(music.fadeOut, 1);
  assert.ok(music.id);
});

test('setMusic refuses a missing or too short file', () => {
  const { project } = projectWithClip(5);
  assert.equal(project.setMusic(null), false);
  assert.equal(project.setMusic({ name: 'x', url: 'blob:x', duration: 0.2 }), false);
  assert.equal(project.getAudio().music, null);
});

test('a new music file replaces the old one', () => {
  const { project, music } = projectWithMusic();
  const second = project.setMusic({ name: 'other.mp3', url: 'blob:other', duration: 12 });
  assert.notEqual(second.id, music.id);
  assert.equal(project.getAudio().music.name, 'other.mp3');
});

test('updateMusic clamps startAt, fromSecond, volume and fadeOut', () => {
  const { project, music } = projectWithMusic(); // 20 s song, 10 s timeline

  project.updateMusic({ startAt: 99 });
  assert.equal(project.getAudio().music.startAt, 10);   // timeline length
  project.updateMusic({ startAt: -3 });
  assert.equal(project.getAudio().music.startAt, 0);

  project.updateMusic({ fromSecond: 19.9 });
  assert.equal(round(project.getAudio().music.fromSecond), 19.5); // duration - 0.5
  project.updateMusic({ fromSecond: -1 });
  assert.equal(project.getAudio().music.fromSecond, 0);

  project.updateMusic({ volume: 2 });
  assert.equal(project.getAudio().music.volume, 1);
  project.updateMusic({ volume: -1 });
  assert.equal(project.getAudio().music.volume, 0);

  project.updateMusic({ fadeOut: 2 });
  assert.equal(project.getAudio().music.fadeOut, 2);
  project.updateMusic({ fadeOut: 5 });                  // not allowed, ignored
  assert.equal(project.getAudio().music.fadeOut, 2);

  project.updateMusic({ loop: false });
  assert.equal(project.getAudio().music.loop, false);
});

test('updateMusic needs music and a patch', () => {
  const { project } = projectWithClip(5);
  assert.equal(project.updateMusic({ volume: 0.5 }), false);
  const withMusic = projectWithMusic().project;
  assert.equal(withMusic.updateMusic(null), false);
  assert.equal(withMusic.updateMusic({}), true); // nothing to change, not an error
});

test('removeMusic clears the music but not the original sound', () => {
  const { project } = projectWithMusic();
  project.setOriginalVolume(0.3);
  assert.equal(project.removeMusic(), true);
  assert.equal(project.getAudio().music, null);
  assert.equal(project.getAudio().originalVolume, 0.3);
  assert.equal(project.removeMusic(), false);
});

test('undo covers the original sound settings', () => {
  const { project } = projectWithClip(5);
  project.setOriginalVolume(0.2);
  assert.equal(project.getAudio().originalVolume, 0.2);
  assert.equal(project.undo(), true);
  assert.equal(project.getAudio().originalVolume, 1);
});

test('undo brings removed music back', () => {
  const { project } = projectWithMusic();
  project.removeMusic();
  assert.equal(project.getAudio().music, null);
  assert.equal(project.undo(), true);
  const back = project.getAudio().music;
  assert.ok(back, 'music should be back');
  assert.equal(back.url, 'blob:music');
});

test('undo removes a freshly added song', () => {
  const { project } = projectWithClip(5);
  project.setMusic({ name: 'a.mp3', url: 'blob:a', duration: 10 });
  assert.ok(project.getAudio().music);
  assert.equal(project.undo(), true);
  assert.equal(project.getAudio().music, null);
});

test('undo covers music settings changes', () => {
  const { project } = projectWithMusic();
  project.updateMusic({ volume: 0.1, fadeOut: 3 });
  assert.equal(project.getAudio().music.volume, 0.1);
  assert.equal(project.undo(), true);
  assert.equal(project.getAudio().music.volume, 0.6);
  assert.equal(project.getAudio().music.fadeOut, 1);
});

test('a slider drag is one undo step for audio', () => {
  const { project } = projectWithMusic();
  project.beginUndoGroup();
  project.updateMusic({ volume: 0.5 });
  project.updateMusic({ volume: 0.4 });
  project.updateMusic({ volume: 0.3 });
  project.endUndoGroup();
  assert.equal(project.getAudio().music.volume, 0.3);
  assert.equal(project.undo(), true);
  assert.equal(project.getAudio().music.volume, 0.6);
});

test('clearAll resets the audio settings', () => {
  const { project } = projectWithMusic();
  project.setOriginalVolume(0.2);
  project.setOriginalMuted(true);
  project.clearAll();
  const audio = project.getAudio();
  assert.equal(audio.originalVolume, 1);
  assert.equal(audio.originalMuted, false);
  assert.equal(audio.music, null);
  assert.equal(project.canUndo(), false);
});

test('the audio copy does not leak the inner music object', () => {
  const { project } = projectWithMusic();
  const audio = project.getAudio();
  audio.music.volume = 0.01;
  assert.equal(project.getAudio().music.volume, 0.6);
});

// --- captions ----------------------------------------------------------

const SAMPLE_CUES = [
  { start: 0, end: 1.5, text: 'hello there' },
  { start: 1.5, end: 3, text: 'this is a test' },
];

function projectWithCaptions() {
  const { project, source, segment } = projectWithClip(10);
  const cues = project.setCaptions(SAMPLE_CUES, project.currentSignature());
  assert.equal(cues.length, 2);
  return { project, source, segment, cues };
}

test('captions start empty with the default style', () => {
  const project = createProject();
  const captions = project.getCaptions();
  assert.equal(captions.cues.length, 0);
  assert.equal(captions.signature, '');
  assert.equal(captions.style.family, 'sans-serif');
  assert.equal(captions.style.size, 80);
  assert.equal(captions.style.color, '#ffffff');
  assert.equal(captions.style.bold, true);
  assert.equal(captions.style.italic, false);
  assert.equal(captions.style.outline, true);
  assert.equal(captions.style.box, false);
  assert.equal(captions.style.y, 0.78);
});

test('setCaptions stores the cues in time order with ids', () => {
  const { project } = projectWithClip(10);
  const cues = project.setCaptions([
    { start: 4, end: 5, text: 'second' },
    { start: 0, end: 1, text: 'first' },
  ], 'sig-1');
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, 'first');
  assert.equal(cues[1].text, 'second');
  assert.ok(cues[0].id);
  assert.equal(project.getCaptions().signature, 'sig-1');
});

test('setCaptions drops empty or backwards cues', () => {
  const { project } = projectWithClip(10);
  const cues = project.setCaptions([
    { start: 0, end: 1, text: '   ' },
    { start: 3, end: 2, text: 'backwards' },
    { start: 1, end: 2, text: 'fine' },
  ], 'sig');
  assert.equal(cues.length, 1);
  assert.equal(cues[0].text, 'fine');
});

test('cueAt finds the cue on screen', () => {
  const { project } = projectWithCaptions();
  assert.equal(project.cueAt(0.5).text, 'hello there');
  assert.equal(project.cueAt(1.5).text, 'this is a test');
  assert.equal(project.cueAt(2.99).text, 'this is a test');
  assert.equal(project.cueAt(3.5), null);
  assert.equal(project.cueAt(-1), null);
});

test('updateCue edits text and times', () => {
  const { project, cues } = projectWithCaptions();
  assert.equal(project.updateCue(cues[0].id, { text: 'changed' }), true);
  assert.equal(project.getCaptions().cues[0].text, 'changed');

  assert.equal(project.updateCue(cues[0].id, { start: 0.2 }), true);
  assert.equal(project.getCaptions().cues[0].start, 0.2);

  assert.equal(project.updateCue(cues[0].id, { end: 0.1 }), false); // end before start
  assert.equal(project.updateCue('missing', { text: 'x' }), false);
});

test('deleteCue removes one cue', () => {
  const { project, cues } = projectWithCaptions();
  assert.equal(project.deleteCue(cues[0].id), true);
  assert.equal(project.getCaptions().cues.length, 1);
  assert.equal(project.getCaptions().cues[0].id, cues[1].id);
  assert.equal(project.deleteCue('missing'), false);
});

test('updateCaptionStyle clamps size and position', () => {
  const { project } = projectWithCaptions();
  project.updateCaptionStyle({ size: 5 });
  assert.equal(project.getCaptions().style.size, 24);
  project.updateCaptionStyle({ size: 900 });
  assert.equal(project.getCaptions().style.size, 200);
  project.updateCaptionStyle({ y: 0.01 });
  assert.equal(project.getCaptions().style.y, 0.1);
  project.updateCaptionStyle({ y: 2 });
  assert.equal(project.getCaptions().style.y, 0.95);
  project.updateCaptionStyle({ color: '#0f0' });
  assert.equal(project.getCaptions().style.color, '#00ff00');
  project.updateCaptionStyle({ family: 'serif', bold: false, box: true });
  const style = project.getCaptions().style;
  assert.equal(style.family, 'serif');
  assert.equal(style.bold, false);
  assert.equal(style.box, true);
  project.updateCaptionStyle({ family: 'nonsense' });
  assert.equal(project.getCaptions().style.family, 'serif');
});

test('the timeline signature changes when the clips change', () => {
  const { project, segment } = projectWithClip(10);
  const before = project.currentSignature();
  assert.ok(before.length > 0);
  project.split(segment.id, 5);
  const after = project.currentSignature();
  assert.notEqual(before, after);

  // The same timeline always gives the same signature.
  assert.equal(project.currentSignature(), project.currentSignature());
  // Trimming changes it as well.
  const trimmed = projectWithClip(10);
  const beforeTrim = trimmed.project.currentSignature();
  trimmed.project.setTrimEnd(trimmed.segment.id, 4);
  assert.notEqual(trimmed.project.currentSignature(), beforeTrim);
});

test('undo covers captions and their style', () => {
  const { project, cues } = projectWithCaptions();
  project.updateCue(cues[0].id, { text: 'edited' });
  assert.equal(project.getCaptions().cues[0].text, 'edited');
  assert.equal(project.undo(), true);
  assert.equal(project.getCaptions().cues[0].text, 'hello there');

  project.updateCaptionStyle({ color: '#ff0000' });
  assert.equal(project.getCaptions().style.color, '#ff0000');
  assert.equal(project.undo(), true);
  assert.equal(project.getCaptions().style.color, '#ffffff');
});

test('undo brings removed captions back', () => {
  const { project } = projectWithCaptions();
  project.clearCaptions();
  assert.equal(project.getCaptions().cues.length, 0);
  assert.equal(project.undo(), true);
  assert.equal(project.getCaptions().cues.length, 2);
});

test('captions survive clip edits but keep their own signature', () => {
  const { project, segment } = projectWithCaptions();
  const signature = project.getCaptions().signature;
  project.split(segment.id, 5);
  assert.equal(project.getCaptions().cues.length, 2);         // not deleted
  assert.equal(project.getCaptions().signature, signature);   // but now stale
  assert.notEqual(project.currentSignature(), signature);
});

test('clearAll resets captions and the style', () => {
  const { project } = projectWithCaptions();
  project.updateCaptionStyle({ color: '#00ff00', size: 120 });
  project.clearAll();
  const captions = project.getCaptions();
  assert.equal(captions.cues.length, 0);
  assert.equal(captions.signature, '');
  assert.equal(captions.style.color, '#ffffff');
  assert.equal(captions.style.size, 80);
});

test('a caption edit session is one undo step', () => {
  const { project, cues } = projectWithCaptions();
  project.beginUndoGroup();
  project.updateCue(cues[0].id, { text: 'h' });
  project.updateCue(cues[0].id, { text: 'he' });
  project.updateCue(cues[0].id, { text: 'hel' });
  project.endUndoGroup();
  assert.equal(project.getCaptions().cues[0].text, 'hel');
  assert.equal(project.undo(), true);
  assert.equal(project.getCaptions().cues[0].text, 'hello there');
});

console.log('\n' + count + ' tests passed');
