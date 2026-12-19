// project.js - the timeline data model. Pure logic only: no DOM, no video
// elements, so the tests and the Phase 4 exporter can reuse it as is.

export const MIN_SEGMENT = 0.2; // seconds, shortest clip piece allowed
export const MAX_SOURCES = 5;   // most clips you can add at once

const MAX_HISTORY = 30;         // undo steps kept
const EPS = 0.0005;             // float safety for time comparisons

let idCounter = 1;
function makeId(prefix) {
  return prefix + '-' + (idCounter++);
}

export function createProject() {
  const sources = [];   // { id, file, url, duration, width, height }
  const segments = [];  // { id, sourceId, inPoint, outPoint }
  const history = [];   // snapshots of the segment list, oldest first

  // --- helpers ---------------------------------------------------------

  function durationOf(segment) {
    return segment.outPoint - segment.inPoint;
  }

  function startOf(index) {
    let start = 0;
    for (let i = 0; i < index; i++) start += durationOf(segments[i]);
    return start;
  }

  function indexOfSegment(segmentId) {
    return segments.findIndex((s) => s.id === segmentId);
  }

  function sourceById(sourceId) {
    return sources.find((s) => s.id === sourceId) || null;
  }

  // A snapshot only holds the segment list. Sources stay alive.
  function pushHistory() {
    history.push(segments.map((s) => ({ ...s })));
    if (history.length > MAX_HISTORY) history.shift();
  }

  function restore(snapshot) {
    segments.length = 0;
    for (const item of snapshot) segments.push({ ...item });
  }

  // --- sources ---------------------------------------------------------

  // Returns the new source, or false when 5 clips are already loaded.
  function addSource(info) {
    if (sources.length >= MAX_SOURCES) return false;
    const source = {
      id: makeId('src'),
      file: info.file || null,
      url: info.url,
      duration: Number(info.duration) || 0,
      width: Number(info.width) || 0,
      height: Number(info.height) || 0,
    };
    sources.push(source);
    return source;
  }

  // --- segments --------------------------------------------------------

  // Appends the whole clip to the end of the timeline.
  function addSegment(sourceId) {
    const source = sourceById(sourceId);
    if (!source) return false;
    if (source.duration < MIN_SEGMENT) return false;
    pushHistory();
    const segment = {
      id: makeId('seg'),
      sourceId,
      inPoint: 0,
      outPoint: source.duration,
    };
    segments.push(segment);
    return segment;
  }

  // Cuts one segment in two at a timeline time. Both halves must be long enough.
  function split(segmentId, timelineTime) {
    const index = indexOfSegment(segmentId);
    if (index < 0) return false;
    const segment = segments[index];
    const cut = timelineTime - startOf(index);
    const length = durationOf(segment);

    if (!Number.isFinite(cut)) return false;
    if (cut < MIN_SEGMENT - EPS) return false;
    if (length - cut < MIN_SEGMENT - EPS) return false;

    pushHistory();
    const right = {
      id: makeId('seg'),
      sourceId: segment.sourceId,
      inPoint: segment.inPoint + cut,
      outPoint: segment.outPoint,
    };
    segment.outPoint = segment.inPoint + cut;
    segments.splice(index + 1, 0, right);
    return true;
  }

  // Drops everything before the playhead inside this segment.
  function setTrimStart(segmentId, timelineTime) {
    const index = indexOfSegment(segmentId);
    if (index < 0) return false;
    const segment = segments[index];
    const cut = timelineTime - startOf(index);
    const newIn = segment.inPoint + cut;
    const length = durationOf(segment);

    if (!Number.isFinite(cut)) return false;
    if (newIn <= segment.inPoint + EPS) return false;          // nothing to cut
    if (segment.outPoint - newIn < MIN_SEGMENT - EPS) return false; // too short

    pushHistory();
    segment.inPoint = newIn;
    return true;
  }

  // Drops everything after the playhead inside this segment.
  function setTrimEnd(segmentId, timelineTime) {
    const index = indexOfSegment(segmentId);
    if (index < 0) return false;
    const segment = segments[index];
    const cut = timelineTime - startOf(index);
    const newOut = segment.inPoint + cut;
    const length = durationOf(segment);

    if (!Number.isFinite(cut)) return false;
    if (newOut >= segment.outPoint - EPS) return false;         // nothing to cut
    if (newOut - segment.inPoint < MIN_SEGMENT - EPS) return false; // too short

    pushHistory();
    segment.outPoint = newOut;
    return true;
  }

  function deleteSegment(segmentId) {
    const index = indexOfSegment(segmentId);
    if (index < 0) return false;
    pushHistory();
    segments.splice(index, 1);
    return true;
  }

  // direction is -1 (left) or +1 (right).
  function moveSegment(segmentId, direction) {
    const index = indexOfSegment(segmentId);
    if (index < 0) return false;
    if (direction !== -1 && direction !== 1) return false;
    const target = index + direction;
    if (target < 0 || target >= segments.length) return false;

    pushHistory();
    const moved = segments[index];
    segments[index] = segments[target];
    segments[target] = moved;
    return true;
  }

  // --- undo ------------------------------------------------------------

  function undo() {
    if (!history.length) return false;
    restore(history.pop());
    return true;
  }

  function canUndo() {
    return history.length > 0;
  }

  // --- time ------------------------------------------------------------

  function totalDuration() {
    return segments.reduce((sum, segment) => sum + durationOf(segment), 0);
  }

  // Which segment is playing at this timeline time.
  function segmentAt(timelineTime) {
    if (!segments.length) return null;
    const total = totalDuration();
    let t = Number.isFinite(timelineTime) ? timelineTime : 0;
    t = Math.min(Math.max(t, 0), total);

    let start = 0;
    for (let i = 0; i < segments.length; i++) {
      const length = durationOf(segments[i]);
      const isLast = i === segments.length - 1;
      if (t < start + length || isLast) {
        const offsetInSegment = Math.min(Math.max(t - start, 0), length);
        return {
          segment: segments[i],
          index: i,
          offsetInSegment,
          segmentStart: start,
        };
      }
      start += length;
    }
    return null;
  }

  // Where a time inside one clip sits on the whole timeline.
  function timelineTimeOf(segmentId, sourceTime) {
    const index = indexOfSegment(segmentId);
    if (index < 0) return null;
    return startOf(index) + (sourceTime - segments[index].inPoint);
  }

  // --- whole project ---------------------------------------------------

  function clearAll() {
    sources.length = 0;
    segments.length = 0;
    history.length = 0;
  }

  return {
    // sources
    addSource,
    getSources: () => sources.slice(),
    sourceById,
    // segments
    addSegment,
    split,
    setTrimStart,
    setTrimEnd,
    deleteSegment,
    moveSegment,
    getSegments: () => segments.map((s) => ({ ...s })),
    // undo
    undo,
    canUndo,
    // time
    totalDuration,
    segmentAt,
    timelineTimeOf,
    // whole project
    clearAll,
  };
}
