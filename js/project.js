// project.js - the timeline data model: video segments, text overlays, audio
// and captions, with one shared undo/redo history.
// Pure logic only: no DOM, no video elements, so the tests and the Phase 4
// exporter can reuse it as is.

import { createHistory } from './history.js';

export const MIN_SEGMENT = 0.2;   // seconds, shortest clip piece allowed
export const MIN_OVERLAY = 0.5;   // seconds, shortest text overlay allowed
export const MAX_SOURCES = 5;     // most clips you can add at once
export const DEFAULT_OVERLAY_SIZE = 72;
export const MIN_OVERLAY_SIZE = 24;
export const MAX_OVERLAY_SIZE = 200;
export const FAMILIES = ['sans-serif', 'serif', 'monospace', 'cursive'];

const MAX_HISTORY = 50;           // undo/redo steps kept
const MAX_TEXT = 300;             // characters in one overlay
const EPS = 0.0005;               // float safety for time comparisons

const DEFAULT_CAPTION_STYLE = {
  family: 'sans-serif',
  size: 80,
  color: '#ffffff',
  bold: true,
  italic: false,
  outline: true,
  box: false,
  y: 0.78,
};

let idCounter = 1;
function makeId(prefix) {
  return prefix + '-' + (idCounter++);
}

function clamp(value, low, high) {
  return Math.min(Math.max(value, low), high);
}

// '#fff' or '#ffffff' -> '#ffffff'; anything else -> null
function normalizeColor(value) {
  if (typeof value !== 'string') return null;
  const hex = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(hex)) return hex;
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    return '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
  }
  return null;
}

export function createProject() {
  const sources = [];   // { id, file, url, duration, width, height }
  const segments = [];  // { id, sourceId, inPoint, outPoint }
  const overlays = [];  // { id, text, start, end, x, y, size, color, family, bold, italic, outline, box }
  const history = createHistory(MAX_HISTORY); // undo + redo snapshots

  // Captions: timed cues plus one style for all of them.
  const captions = {
    cues: [],   // { id, start, end, text }
    style: { ...DEFAULT_CAPTION_STYLE },
    signature: '', // which timeline these captions were made for
  };

  // Audio settings for the whole project.
  // Imported colour lookup tables: { id, label, name, size, data }
  const luts = [];

  // Colour ranges over the whole picture (adjustment layers).
  const adjustments = [];

  // Canvas shape. 9:16 is today's phone shape and the default.
  const canvas = { aspect: '9:16', background: '#000000' };

  const audio = {
    originalVolume: 1,
    originalMuted: false,
    music: null, // { id, name, url, duration, source, startAt, fromSecond, volume, loop, fadeOut }
    files: [],   // every song added this session: { id, label, name, url, duration }
  };

  // The script log and the last few script texts. Not part of undo.
  const scripts = { log: [], texts: [] };

  // Undo grouping: a burst of changes (typing, dragging a slider) is one step.
  let grouping = false;
  let groupSnapshotTaken = false;

  // --- helpers ---------------------------------------------------------

  function defaultTransform() {
    return {
      scale: 1, x: 0.5, y: 0.5, rotation: 0, opacity: 1,
      flipX: false, flipY: false,
      crop: { l: 0, t: 0, r: 0, b: 0 },
    };
  }

  // Speed is 1 unless a script set something else. It never goes to zero.
  function speedOf(segment) {
    const speed = Number(segment && segment.speed);
    return Number.isFinite(speed) && speed > 0 ? speed : 1;
  }

  // How long two clips overlap because of the transition into "index".
  // A transition can be at most half as long as either clip.
  function overlapOf(index) {
    const segment = segments[index];
    if (!segment || index <= 0 || !segment.transition) return 0;
    const previous = segments[index - 1];
    if (!previous) return 0;
    const wanted = Number(segment.transition.duration);
    const duration = Number.isFinite(wanted) && wanted > 0 ? wanted : 0.5;
    const limit = Math.min(durationOf(previous), durationOf(segment)) / 2;
    return Math.max(0, Math.min(2, duration, limit));
  }

  function transitionOf(index) {
    const segment = segments[index];
    if (!segment || !segment.transition || index <= 0) return null;
    const overlap = overlapOf(index);
    if (overlap <= 0) return null;
    return {
      type: segment.transition.type || 'crossfade',
      duration: overlap,
      ease: segment.transition.ease || 'linear',
      color: segment.transition.color || '#000000',
    };
  }

  function setTransition(segmentId, transition) {
    const index = indexOfSegment(segmentId);
    if (index < 0) return false;
    pushHistory();
    segments[index].transition = transition ? { ...transition } : null;
    return true;
  }

  // How long an item lasts on the timeline.
  function durationOf(segment) {
    if (!segment) return 0;
    if (segment.type === 'freeze' || segment.type === 'color') {
      return Math.max(0, Number(segment.duration) || 0);
    }
    return Math.max(0, (segment.outPoint - segment.inPoint) / speedOf(segment));
  }

  // Where an item starts on the output timeline. Each transition makes the
  // timeline shorter, so the overlaps are taken off as we go.
  function startOf(index) {
    let start = 0;
    for (let i = 0; i < index; i++) start += durationOf(segments[i]);
    for (let i = 1; i <= index; i++) start -= overlapOf(i);
    return Math.max(0, start);
  }

  function indexOfSegment(segmentId) {
    return segments.findIndex((s) => s.id === segmentId);
  }

  function sourceById(sourceId) {
    return sources.find((s) => s.id === sourceId) || null;
  }

  function copyOverlay(overlay) {
    return { ...overlay };
  }

  // Everything undo and redo need to put the project back.
  function snapshotState() {
    return {
      segments: segments.map((s) => ({ ...s, transform: s.transform ? { ...s.transform } : undefined })),
      overlays: overlays.map(copyOverlay),
      canvas: { ...canvas },
      adjustments: adjustments.map((entry) => ({ ...entry })),
      luts: luts.map((lut) => ({ ...lut })),
      audio: {
        originalVolume: audio.originalVolume,
        originalMuted: audio.originalMuted,
        music: audio.music ? { ...audio.music } : null,
        files: audio.files.map((file) => ({ ...file })),
      },
      captions: {
        cues: captions.cues.map((c) => ({ ...c })),
        style: { ...captions.style },
        signature: captions.signature,
      },
    };
  }

  // Remember the state before a change. A new change clears the redo list.
  function pushHistory() {
    if (grouping) {
      if (groupSnapshotTaken) return;
      groupSnapshotTaken = true;
    }
    history.push(snapshotState());
  }

  function restore(snapshot) {
    segments.length = 0;
    for (const item of snapshot.segments) segments.push({ ...item });
    overlays.length = 0;
    for (const item of snapshot.overlays) overlays.push(copyOverlay(item));

    if (snapshot.audio) {
      audio.originalVolume = snapshot.audio.originalVolume;
      audio.originalMuted = snapshot.audio.originalMuted;
      audio.music = snapshot.audio.music ? { ...snapshot.audio.music } : null;
      audio.files = (snapshot.audio.files || []).map((file) => ({ ...file }));
    }

    if (snapshot.captions) {
      captions.cues = snapshot.captions.cues.map((c) => ({ ...c }));
      captions.style = { ...snapshot.captions.style };
      captions.signature = snapshot.captions.signature;
    }
  }

  // Keep the id counter ahead of anything we restore, so new ids never clash.
  function noteId(id) {
    const number = parseInt(String(id || '').split('-')[1], 10);
    if (Number.isFinite(number) && number >= idCounter) idCounter = number + 1;
  }

  // Replace everything with saved data. Undo history starts empty afterwards.
  // Segments that point at a source we did not get back are dropped.
  function restoreProject(data) {
    if (!data) return false;

    sources.length = 0;
    for (const source of data.sources || []) {
      if (!source || !source.id) continue;
      sources.push({
        id: source.id,
        file: source.file || null,
        url: source.url || '',
        duration: Number(source.duration) || 0,
        width: Number(source.width) || 0,
        height: Number(source.height) || 0,
        fps: Number(source.fps) || null,
        hasAudio: source.hasAudio === undefined ? null : source.hasAudio,
        sizeMB: Number(source.sizeMB) || null,
        grading: source.grading || null,
      });
      noteId(source.id);
    }

    segments.length = 0;
    for (const segment of data.segments || []) {
      if (!segment || !segment.id) continue;
      const kind = segment.type === 'freeze' || segment.type === 'color' ? segment.type : 'clip';
      if (kind !== 'color' && !sourceById(segment.sourceId)) continue;
      segments.push({
        id: segment.id,
        type: kind,
        sourceId: segment.sourceId,
        inPoint: Number(segment.inPoint) || 0,
        outPoint: Number(segment.outPoint) || 0,
        at: Number(segment.at) || 0,
        duration: segment.duration === undefined ? undefined : Number(segment.duration),
        color: segment.color || '#000000',
        speed: segment.speed === undefined ? 1 : Number(segment.speed),
        volume: segment.volume === undefined ? 1 : Number(segment.volume),
        muted: !!segment.muted,
        fit: segment.fit || null,
        fadeIn: Number(segment.fadeIn) || 0,
        fadeOut: Number(segment.fadeOut) || 0,
        transform: segment.transform ? { ...defaultTransform(), ...segment.transform } : defaultTransform(),
        grade: segment.grade ? { ...segment.grade } : null,
        effects: Array.isArray(segment.effects) ? segment.effects.map((e) => ({ ...e })) : [],
        mask: segment.mask ? { ...segment.mask } : null,
        transition: segment.transition ? { ...segment.transition } : null,
      });
      noteId(segment.id);
    }

    overlays.length = 0;
    for (const overlay of data.overlays || []) {
      if (!overlay || !overlay.id) continue;
      overlays.push(copyOverlay(overlay));
      noteId(overlay.id);
    }

    const captionsIn = data.captions || {};
    captions.cues = (captionsIn.cues || []).filter((c) => c && c.id).map((c) => ({ ...c }));
    for (const cue of captions.cues) noteId(cue.id);
    captions.style = { ...DEFAULT_CAPTION_STYLE, ...(captionsIn.style || {}) };
    captions.signature = captionsIn.signature || '';

    const audioIn = data.audio || {};
    audio.originalVolume = Number.isFinite(Number(audioIn.originalVolume))
      ? clamp(Number(audioIn.originalVolume), 0, 1)
      : 1;
    audio.originalMuted = !!audioIn.originalMuted;
    audio.music = audioIn.music && audioIn.music.id ? { ...audioIn.music } : null;
    if (audio.music) noteId(audio.music.id);
    audio.files = (audioIn.files || []).filter((file) => file && file.id).map((file) => ({ ...file }));
    for (const file of audio.files) noteId(file.id);

    luts.length = 0;
    for (const lut of data.luts || []) {
      if (lut && lut.size && Array.isArray(lut.data)) luts.push({ ...lut, data: lut.data.slice() });
    }

    const scriptsIn = data.scripts || {};
    scripts.log = (scriptsIn.log || []).slice(0, 20).map((entry) => ({ ...entry }));
    scripts.texts = (scriptsIn.texts || []).slice(0, 5).map((entry) => ({ ...entry }));

    history.clear();
    grouping = false;
    groupSnapshotTaken = false;
    return true;
  }

  // Replace the whole edit in one undo step. Used by the script engine after
  // it has built the new state; nothing here can fail halfway.
  function applyEdit(data) {
    if (!data) return false;
    pushHistory();

    segments.length = 0;
    for (const item of data.segments || []) {
      if (!item) continue;
      const kind = item.type === 'freeze' || item.type === 'color' ? item.type : 'clip';
      if (kind === 'clip' && !sourceById(item.sourceId)) continue;
      if (kind === 'freeze' && !sourceById(item.sourceId)) continue;
      segments.push({
        id: item.id || makeId('seg'),
        type: kind,
        sourceId: item.sourceId,
        inPoint: Number(item.inPoint) || 0,
        outPoint: Number(item.outPoint) || 0,
        at: Number(item.at) || 0,
        duration: item.duration === undefined ? undefined : Number(item.duration),
        color: item.color || '#000000',
        speed: item.speed === undefined ? 1 : Number(item.speed),
        volume: item.volume === undefined ? 1 : Number(item.volume),
        muted: !!item.muted,
        fit: item.fit || null,
        fadeIn: Number(item.fadeIn) || 0,
        fadeOut: Number(item.fadeOut) || 0,
        transform: item.transform ? { ...defaultTransform(), ...item.transform } : defaultTransform(),
        grade: item.grade ? { ...item.grade } : null,
        effects: Array.isArray(item.effects) ? item.effects.map((e) => ({ ...e })) : [],
        mask: item.mask ? { ...item.mask } : null,
        transition: item.transition ? { ...item.transition } : null,
      });
      noteId(segments[segments.length - 1].id);
    }

    if (data.canvas) {
      if (data.canvas.aspect) canvas.aspect = data.canvas.aspect;
      if (data.canvas.background) canvas.background = data.canvas.background;
    }
    if (data.adjustments) setAdjustments(data.adjustments);

    overlays.length = 0;
    for (const item of data.overlays || []) {
      if (!item) continue;
      overlays.push(copyOverlay(item));
      noteId(overlays[overlays.length - 1].id);
    }

    if (data.captions) {
      captions.cues = (data.captions.cues || []).map((cue) => ({ ...cue }));
      for (const cue of captions.cues) noteId(cue.id);
      captions.style = { ...captions.style, ...(data.captions.style || {}) };
      captions.signature = data.captions.signature || '';
    }

    if (data.audio) {
      if (data.audio.originalVolume !== undefined) {
        audio.originalVolume = clamp(Number(data.audio.originalVolume), 0, 2);
      }
      if (data.audio.originalMuted !== undefined) audio.originalMuted = !!data.audio.originalMuted;
      if (data.audio.music !== undefined) {
        audio.music = data.audio.music ? { ...data.audio.music } : null;
        if (audio.music) noteId(audio.music.id);
      }
    }

    return true;
  }

  // --- sources ---------------------------------------------------------

  // Returns the new source, or false when 5 clips are already loaded.
  function addSource(info) {
    if (sources.length >= MAX_SOURCES) return false;
    const sizeBytes = info.file && Number(info.file.size) ? Number(info.file.size) : 0;
    const source = {
      id: makeId('src'),
      file: info.file || null,
      url: info.url,
      duration: Number(info.duration) || 0,
      width: Number(info.width) || 0,
      height: Number(info.height) || 0,
      fps: Number(info.fps) || null,
      hasAudio: info.hasAudio === undefined ? null : info.hasAudio,
      sizeMB: sizeBytes ? Math.round((sizeBytes / (1024 * 1024)) * 10) / 10 : null,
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
      type: 'clip',
      sourceId,
      inPoint: 0,
      outPoint: source.duration,
      speed: 1,
      volume: 1,
      muted: false,
      fit: null,
      fadeIn: 0,
      fadeOut: 0,
      transform: defaultTransform(),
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
    const right = { ...segment, id: makeId('seg'), transform: { ...(segment.transform || defaultTransform()) } };
    // The second half keeps no transition of its own; the first keeps the one
    // that brings it in.
    right.transition = null;

    if (segment.type === 'freeze' || segment.type === 'color') {
      right.duration = length - cut;
      segment.duration = cut;
    } else {
      // "cut" is timeline seconds; the source moves by cut x speed.
      const sourceCut = cut * speedOf(segment);
      right.inPoint = segment.inPoint + sourceCut;
      right.outPoint = segment.outPoint;
      segment.outPoint = segment.inPoint + sourceCut;
    }
    segments.splice(index + 1, 0, right);
    return true;
  }

  // Drops everything before the playhead inside this segment.
  function setTrimStart(segmentId, timelineTime) {
    const index = indexOfSegment(segmentId);
    if (index < 0) return false;
    const segment = segments[index];
    const cut = timelineTime - startOf(index);
    if (segment.type === 'freeze' || segment.type === 'color') {
      const length = durationOf(segment);
      if (!Number.isFinite(cut)) return false;
      if (cut <= EPS) return false;
      if (length - cut < MIN_SEGMENT - EPS) return false;
      pushHistory();
      segment.duration = length - cut;
      return true;
    }
    const newIn = segment.inPoint + cut * speedOf(segment);

    if (!Number.isFinite(cut)) return false;
    if (newIn <= segment.inPoint + EPS) return false;               // nothing to cut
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
    if (segment.type === 'freeze' || segment.type === 'color') {
      const length = durationOf(segment);
      if (!Number.isFinite(cut)) return false;
      if (cut >= length - EPS) return false;
      if (cut < MIN_SEGMENT - EPS) return false;
      pushHistory();
      segment.duration = cut;
      return true;
    }
    const newOut = segment.inPoint + cut * speedOf(segment);

    if (!Number.isFinite(cut)) return false;
    if (newOut >= segment.outPoint - EPS) return false;             // nothing to cut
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

  // --- script log ------------------------------------------------------

  function recordScript(entry, text) {
    scripts.log.unshift({
      name: String(entry.name || 'Script').slice(0, 60),
      time: Number(entry.time) || Date.now(),
      mode: entry.mode === 'update' ? 'update' : 'replace',
      summary: String(entry.summary || '').slice(0, 300),
      textSize: Number(entry.textSize) || 0,
      ok: !!entry.ok,
    });
    if (scripts.log.length > 20) scripts.log.length = 20;

    if (text) {
      scripts.texts.unshift({
        text: String(text),
        name: String(entry.name || 'Script').slice(0, 60),
        time: Number(entry.time) || Date.now(),
      });
      if (scripts.texts.length > 5) scripts.texts.length = 5;
    }
    return true;
  }

  function getScripts() {
    return { log: scripts.log.map((entry) => ({ ...entry })), texts: scripts.texts.map((entry) => ({ ...entry })) };
  }

  function clearScripts() {
    scripts.log.length = 0;
    scripts.texts.length = 0;
  }

  // --- labels ----------------------------------------------------------

  // V1, V2 ... in the order the videos were added. Labels never change.
  function videoLabels() {
    return sources.map((source, index) => ({
      label: 'V' + (index + 1),
      id: source.id,
      name: source.file && source.file.name ? source.file.name : 'clip ' + (index + 1),
      duration: source.duration,
      width: source.width,
      height: source.height,
      fps: source.fps === undefined ? null : source.fps,
      hasAudio: source.hasAudio === undefined ? null : source.hasAudio,
      sizeMB: source.sizeMB === undefined ? null : source.sizeMB,
    }));
  }

  // The grading analysis of a source (js/ai/analysis.js), kept with the project.
  function setGrading(sourceId, analysis) {
    const source = sourceById(sourceId);
    if (!source) return false;
    source.grading = analysis ? JSON.parse(JSON.stringify(analysis)) : null;
    return true;
  }

  function getGrading(sourceId) {
    const source = sourceById(sourceId);
    return source && source.grading ? JSON.parse(JSON.stringify(source.grading)) : null;
  }

  // Facts about a source that are learned after it is added.
  function updateSource(sourceId, changes) {
    const source = sourceById(sourceId);
    if (!source || !changes) return false;
    if (changes.fps !== undefined) source.fps = changes.fps;
    if (changes.hasAudio !== undefined) source.hasAudio = changes.hasAudio;
    if (changes.sizeMB !== undefined) source.sizeMB = changes.sizeMB;
    return true;
  }

  // A1, A2 ... for every song added this session.
  function audioLabels() {
    return audio.files.map((file) => ({
      label: file.label,
      id: file.id,
      name: file.name,
      duration: file.duration,
    }));
  }

  function sourceIdForLabel(label) {
    const found = videoLabels().find((entry) => entry.label === String(label).toUpperCase());
    return found ? found.id : null;
  }

  function labelForSourceId(sourceId) {
    const found = videoLabels().find((entry) => entry.id === sourceId);
    return found ? found.label : '';
  }

  // --- audio files -----------------------------------------------------

  // Adds a song, gives it the next A label, and makes it the current music.
  function addAudioFile(info) {
    if (audio.files.length >= 6) return false;
    const number = audio.files.length + 1;
    const file = {
      id: makeId('aud'),
      label: 'A' + number,
      name: String(info.name || 'song ' + number),
      url: info.url || '',
      duration: Number(info.duration) || 0,
    };
    pushHistory();
    audio.files.push(file);
    audio.music = {
      id: file.id,
      name: file.name,
      url: file.url,
      duration: file.duration,
      source: file.label,
      startAt: 0,
      fromSecond: 0,
      volume: 0.6,
      loop: true,
      fadeOut: 1,
    };
    return { ...file };
  }

  function audioFileByLabel(label) {
    return audio.files.find((file) => file.label === String(label).toUpperCase()) || null;
  }

  function audioFileById(id) {
    return audio.files.find((file) => file.id === id) || null;
  }

  // --- overlays --------------------------------------------------------

  // Adds text at a timeline time. The end is clamped to the timeline end.
  function addOverlay(startTime, defaultDuration = 3) {
    const total = totalDuration();
    if (total < MIN_OVERLAY) return false;

    const duration = Math.max(Number(defaultDuration) || 3, MIN_OVERLAY);
    const start = clamp(Number(startTime) || 0, 0, Math.max(total - MIN_OVERLAY, 0));
    const end = Math.min(start + duration, total);
    if (end - start < MIN_OVERLAY - EPS) return false;

    pushHistory();
    const overlay = {
      id: makeId('txt'),
      text: 'Your text',
      start,
      end,
      x: 0.5,
      y: 0.5,
      size: DEFAULT_OVERLAY_SIZE,
      color: '#ffffff',
      family: 'sans-serif',
      bold: false,
      italic: false,
      outline: true,
      box: false,
    };
    overlays.push(overlay);
    return copyOverlay(overlay);
  }

  // Changes any allowed field. Returns false when the change is not allowed.
  function updateOverlay(overlayId, patch) {
    const overlay = overlays.find((o) => o.id === overlayId);
    if (!overlay) return false;
    if (!patch || typeof patch !== 'object') return false;

    const next = copyOverlay(overlay);
    let changed = false;

    function set(key, value) {
      if (next[key] !== value) {
        next[key] = value;
        changed = true;
      }
    }

    if ('text' in patch) set('text', String(patch.text).slice(0, MAX_TEXT));
    if ('x' in patch) set('x', clamp(Number(patch.x) || 0, 0, 1));
    if ('y' in patch) set('y', clamp(Number(patch.y) || 0, 0, 1));
    if ('size' in patch) {
      const size = Math.round(Number(patch.size) || DEFAULT_OVERLAY_SIZE);
      set('size', clamp(size, MIN_OVERLAY_SIZE, MAX_OVERLAY_SIZE));
    }
    if ('color' in patch) {
      const color = normalizeColor(patch.color);
      if (color) set('color', color);
    }
    if ('family' in patch && FAMILIES.includes(patch.family)) set('family', patch.family);
    for (const key of ['bold', 'italic', 'outline', 'box']) {
      if (key in patch) set(key, !!patch[key]);
    }
    if ('start' in patch) set('start', Math.max(0, Number(patch.start)));
    if ('end' in patch) set('end', Math.max(0, Number(patch.end)));

    if (!changed) return true;                       // nothing to do, not an error
    if (!(next.end - next.start >= MIN_OVERLAY - EPS)) return false; // too short

    pushHistory();
    Object.assign(overlay, next);
    return true;
  }

  function deleteOverlay(overlayId) {
    const index = overlays.findIndex((o) => o.id === overlayId);
    if (index < 0) return false;
    pushHistory();
    overlays.splice(index, 1);
    return true;
  }

  function getOverlays() {
    return overlays.map(copyOverlay);
  }

  // Every overlay that should be on screen at this timeline time.
  function overlaysAt(timelineTime) {
    return overlays
      .filter((o) => o.start <= timelineTime && timelineTime < o.end)
      .map(copyOverlay);
  }

  // --- audio -----------------------------------------------------------

  function copyMusic() {
    return audio.music ? { ...audio.music } : null;
  }

  function setOriginalVolume(value) {
    const next = clamp(Number(value), 0, 1);
    if (!Number.isFinite(next)) return false;
    if (next === audio.originalVolume) return true;
    pushHistory();
    audio.originalVolume = next;
    return true;
  }

  function setOriginalMuted(muted) {
    const next = !!muted;
    if (next === audio.originalMuted) return true;
    pushHistory();
    audio.originalMuted = next;
    return true;
  }

  // A new music file replaces the old one. Its URL stays alive until Clear all.
  function setMusic(info) {
    if (!info || !info.url) return false;
    const duration = Number(info.duration) || 0;
    if (!(duration > 0.5)) return false;

    pushHistory();
    audio.music = {
      id: makeId('mus'),
      name: String(info.name || 'Music'),
      url: info.url,
      duration,
      startAt: 0,
      fromSecond: 0,
      volume: 0.6,
      loop: true,
      fadeOut: 1,
    };
    return copyMusic();
  }

  function updateMusic(patch) {
    const music = audio.music;
    if (!music || !patch || typeof patch !== 'object') return false;

    const next = { ...music };
    let changed = false;
    const set = (key, value) => {
      if (next[key] !== value) {
        next[key] = value;
        changed = true;
      }
    };

    if ('startAt' in patch) {
      const value = Number(patch.startAt);
      if (!Number.isFinite(value)) return false;
      set('startAt', clamp(value, 0, Math.max(0, totalDuration())));
    }
    if ('fromSecond' in patch) {
      const value = Number(patch.fromSecond);
      if (!Number.isFinite(value)) return false;
      set('fromSecond', clamp(value, 0, Math.max(0, music.duration - 0.5)));
    }
    if ('volume' in patch) {
      const value = Number(patch.volume);
      if (Number.isFinite(value)) set('volume', clamp(value, 0, 1));
    }
    if ('loop' in patch) set('loop', !!patch.loop);
    if ('fadeOut' in patch) {
      const value = Number(patch.fadeOut);
      if (value === 0 || value === 1 || value === 2 || value === 3) set('fadeOut', value);
    }

    if (!changed) return true;
    pushHistory();
    Object.assign(music, next);
    return true;
  }

  function removeMusic() {
    if (!audio.music) return false;
    pushHistory();
    audio.music = null;
    return true;
  }

  function getAudio() {
    return {
      originalVolume: audio.originalVolume,
      originalMuted: audio.originalMuted,
      music: copyMusic(),
      files: audio.files.map((file) => ({ ...file })),
    };
  }

  // --- captions --------------------------------------------------------

  // A short string that changes whenever the clips change.
  function timelineSignature(list) {
    return (list || [])
      .map((seg) => seg.sourceId + ':' + seg.inPoint.toFixed(2) + '-' + seg.outPoint.toFixed(2))
      .join('|');
  }

  // Replaces every cue. The signature records which timeline they fit.
  function setCaptions(cues, signature) {
    const clean = [];
    for (const cue of cues || []) {
      const start = Math.max(0, Number(cue.start) || 0);
      const end = Math.max(start, Number(cue.end) || start);
      const text = String(cue.text || '').trim();
      if (!text || !(end > start)) continue;
      clean.push({ id: makeId('cue'), start, end, text });
    }
    clean.sort((a, b) => a.start - b.start);

    pushHistory();
    captions.cues = clean;
    captions.signature = String(signature || '');
    return captions.cues.map((c) => ({ ...c }));
  }

  function updateCue(cueId, patch) {
    const cue = captions.cues.find((c) => c.id === cueId);
    if (!cue || !patch || typeof patch !== 'object') return false;

    const next = { ...cue };
    let changed = false;
    const set = (key, value) => {
      if (next[key] !== value) {
        next[key] = value;
        changed = true;
      }
    };

    if ('text' in patch) set('text', String(patch.text).slice(0, MAX_TEXT));
    if ('start' in patch) {
      const value = Number(patch.start);
      if (Number.isFinite(value)) set('start', Math.max(0, value));
    }
    if ('end' in patch) {
      const value = Number(patch.end);
      if (Number.isFinite(value)) set('end', Math.max(0, value));
    }
    if (next.end <= next.start) return false;

    if (!changed) return true;
    pushHistory();
    Object.assign(cue, next);
    return true;
  }

  function deleteCue(cueId) {
    const index = captions.cues.findIndex((c) => c.id === cueId);
    if (index < 0) return false;
    pushHistory();
    captions.cues.splice(index, 1);
    return true;
  }

  function updateCaptionStyle(patch) {
    if (!patch || typeof patch !== 'object') return false;

    const next = { ...captions.style };
    let changed = false;
    const set = (key, value) => {
      if (next[key] !== value) {
        next[key] = value;
        changed = true;
      }
    };

    if ('family' in patch && FAMILIES.includes(patch.family)) set('family', patch.family);
    if ('size' in patch) {
      const size = Math.round(Number(patch.size) || captions.style.size);
      set('size', clamp(size, MIN_OVERLAY_SIZE, MAX_OVERLAY_SIZE));
    }
    if ('color' in patch) {
      const color = normalizeColor(patch.color);
      if (color) set('color', color);
    }
    if ('y' in patch) {
      const value = Number(patch.y);
      if (Number.isFinite(value)) set('y', clamp(value, 0.1, 0.95));
    }
    for (const key of ['bold', 'italic', 'outline', 'box']) {
      if (key in patch) set(key, !!patch[key]);
    }

    if (!changed) return true;
    pushHistory();
    captions.style = next;
    return true;
  }

  function clearCaptions() {
    if (!captions.cues.length && !captions.signature) return false;
    pushHistory();
    captions.cues = [];
    captions.signature = '';
    return true;
  }

  function getCaptions() {
    return {
      cues: captions.cues.map((c) => ({ ...c })),
      style: { ...captions.style },
      signature: captions.signature,
    };
  }

  // The cue on screen at this timeline time, if any.
  function cueAt(timelineTime) {
    const t = Number(timelineTime);
    if (!Number.isFinite(t)) return null;
    for (const cue of captions.cues) {
      if (cue.start <= t && t < cue.end) return { ...cue };
    }
    return null;
  }

  function currentSignature() {
    return timelineSignature(segments);
  }

  // --- undo ------------------------------------------------------------

  // Start one undo step for a burst of changes (typing, dragging a slider).
  function beginUndoGroup() {
    if (grouping) return false;
    grouping = true;
    groupSnapshotTaken = false;
    return true;
  }

  function endUndoGroup() {
    grouping = false;
    groupSnapshotTaken = false;
  }

  function undo() {
    endUndoGroup();
    const snapshot = history.undo(snapshotState());
    if (!snapshot) return false;
    restore(snapshot);
    return true;
  }

  function redo() {
    endUndoGroup();
    const snapshot = history.redo(snapshotState());
    if (!snapshot) return false;
    restore(snapshot);
    return true;
  }

  function canUndo() {
    return history.canUndo();
  }

  function canRedo() {
    return history.canRedo();
  }

  // --- still items and canvas ------------------------------------------

  // A still frame held for a while, taken from a video source.
  function addFreeze(sourceId, sourceTime, duration) {
    const source = sourceById(sourceId);
    if (!source) return false;
    const length = clamp(Number(duration) || 1, MIN_SEGMENT, 10);
    const at = clamp(Number(sourceTime) || 0, 0, Math.max(0, source.duration - 0.01));
    pushHistory();
    segments.push({
      id: makeId('seg'),
      type: 'freeze',
      sourceId,
      at,
      duration: length,
      speed: 1,
      volume: 1,
      muted: true,
      fit: 'fill',
      fadeIn: 0,
      fadeOut: 0,
      transform: defaultTransform(),
    });
    return true;
  }

  // A solid colour card, for titles.
  function addColorItem(color, duration) {
    const length = clamp(Number(duration) || 1, MIN_SEGMENT, 30);
    pushHistory();
    segments.push({
      id: makeId('seg'),
      type: 'color',
      color: typeof color === 'string' ? color : '#000000',
      duration: length,
      speed: 1,
      volume: 1,
      muted: true,
      fit: 'fill',
      fadeIn: 0,
      fadeOut: 0,
      transform: defaultTransform(),
    });
    return true;
  }

  function setCanvas(next) {
    if (!next) return false;
    pushHistory();
    if (next.aspect) canvas.aspect = next.aspect;
    if (next.background) canvas.background = next.background;
    return true;
  }

  function getCanvas() {
    return { ...canvas };
  }

  // --- LUTs ------------------------------------------------------------

  function addLut(info) {
    if (luts.length >= 3) return false;
    if (!info || !info.size || !Array.isArray(info.data)) return false;
    const number = luts.length + 1;
    const lut = {
      id: makeId('lut'),
      label: 'L' + number,
      name: String(info.name || 'LUT ' + number).slice(0, 60),
      size: Number(info.size),
      data: info.data.slice(),
    };
    pushHistory();
    luts.push(lut);
    return { label: lut.label, id: lut.id, name: lut.name, size: lut.size };
  }

  function getLuts() {
    return luts.map((lut) => ({ id: lut.id, label: lut.label, name: lut.name, size: lut.size }));
  }

  function lutByLabel(label) {
    const found = luts.find((lut) => lut.label === String(label).toUpperCase());
    return found ? { size: found.size, data: found.data.slice() } : null;
  }

  function getAdjustments() {
    return adjustments.map((entry) => ({ ...entry, grade: entry.grade ? { ...entry.grade } : null }));
  }

  function setAdjustments(list) {
    adjustments.length = 0;
    for (const entry of list || []) {
      if (!entry) continue;
      adjustments.push({
        id: entry.id || makeId('adj'),
        start: Number(entry.start) || 0,
        end: entry.end === 'end' ? 'end' : (entry.end === undefined ? 'end' : Number(entry.end)),
        grade: entry.grade ? { ...entry.grade } : null,
        fadeEdges: Number(entry.fadeEdges) || 0,
      });
    }
    return adjustments.length;
  }

  // Changes any fields of one item that a script asked for.
  function updateSegment(segmentId, changes) {
    const index = indexOfSegment(segmentId);
    if (index < 0) return false;
    const segment = segments[index];
    pushHistory();
    for (const [key, value] of Object.entries(changes || {})) {
      if (key === 'transform' && value && typeof value === 'object') {
        segment.transform = { ...(segment.transform || defaultTransform()), ...value };
      } else if (key === 'grade' && value && typeof value === 'object') {
        segment.grade = { ...value };
      } else if (key === 'effects' && Array.isArray(value)) {
        segment.effects = value.map((effect) => ({ ...effect }));
      } else if (key === 'mask') {
        segment.mask = value ? { ...value } : null;
      } else if (key === 'transition') {
        segment.transition = value ? { ...value } : null;
      } else if (['speed', 'fit', 'fadeIn', 'fadeOut', 'volume', 'muted', 'inPoint', 'outPoint', 'color'].includes(key)) {
        segment[key] = value;
      }
    }
    return true;
  }

  // --- time ------------------------------------------------------------

  function totalDuration() {
    let total = 0;
    for (let i = 0; i < segments.length; i++) total += durationOf(segments[i]);
    for (let i = 1; i < segments.length; i++) total -= overlapOf(i);
    return Math.max(0, total);
  }

  // Which segment is playing at this timeline time.
  function segmentAt(timelineTime) {
    if (!segments.length) return null;
    const total = totalDuration();
    let t = Number.isFinite(timelineTime) ? timelineTime : 0;
    t = clamp(t, 0, total);

    for (let i = 0; i < segments.length; i++) {
      const start = startOf(i);
      const length = durationOf(segments[i]);
      const isLast = i === segments.length - 1;
      if (t < start + length - 1e-9 || isLast) {
        return {
          segment: segments[i],
          index: i,
          offsetInSegment: clamp(t - start, 0, length),
          segmentStart: start,
        };
      }
    }
    return null;
  }

  // During a transition two clips are on screen: the one going out and the one
  // coming in. Returns null when no transition is running at this time.
  function transitionAt(timelineTime) {
    if (segments.length < 2) return null;
    const total = totalDuration();
    let t = Number.isFinite(timelineTime) ? timelineTime : 0;
    t = clamp(t, 0, total);

    for (let i = 1; i < segments.length; i++) {
      const overlap = overlapOf(i);
      if (overlap <= 0) continue;
      const start = startOf(i);
      if (t < start || t >= start + overlap) continue;

      const info = transitionOf(i);
      const fromIndex = i - 1;
      const fromStart = startOf(fromIndex);
      return {
        index: i,
        type: info.type,
        ease: info.ease,
        color: info.color,
        duration: overlap,
        progress: clamp((t - start) / overlap, 0, 1),
        from: {
          segment: segments[fromIndex],
          index: fromIndex,
          offsetInSegment: clamp(t - fromStart, 0, durationOf(segments[fromIndex])),
          segmentStart: fromStart,
        },
        to: {
          segment: segments[i],
          index: i,
          offsetInSegment: clamp(t - start, 0, durationOf(segments[i])),
          segmentStart: start,
        },
      };
    }
    return null;
  }

  // Where a time inside one clip sits on the whole timeline.
  function timelineTimeOf(segmentId, sourceTime) {
    const index = indexOfSegment(segmentId);
    if (index < 0) return null;
    const segment = segments[index];
    if (segment.type === 'freeze' || segment.type === 'color') return startOf(index);
    return startOf(index) + (sourceTime - segment.inPoint) / speedOf(segment);
  }

  // --- whole project ---------------------------------------------------

  function clearAll() {
    sources.length = 0;
    segments.length = 0;
    overlays.length = 0;
    history.clear(); // Clear all is not undoable, and it must leave nothing behind
    audio.originalVolume = 1;
    audio.originalMuted = false;
    audio.music = null;
    captions.cues = [];
    captions.signature = '';
    captions.style = { ...DEFAULT_CAPTION_STYLE };
    grouping = false;
    groupSnapshotTaken = false;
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
    getSegments: () => segments.map((s) => ({ ...s, transform: s.transform ? { ...s.transform } : undefined })),
    addFreeze,
    addColorItem,
    updateSegment,
    setCanvas,
    getCanvas,
    getAdjustments,
    setAdjustments,
    addLut,
    getLuts,
    lutByLabel,
    durationOf,
    overlapOf,
    transitionOf,
    transitionAt,
    setTransition,
    // overlays
    addOverlay,
    updateOverlay,
    deleteOverlay,
    getOverlays,
    overlaysAt,
    // audio
    setOriginalVolume,
    setOriginalMuted,
    setMusic,
    updateMusic,
    removeMusic,
    getAudio,
    recordScript,
    getScripts,
    clearScripts,
    videoLabels,
    audioLabels,
    sourceIdForLabel,
    labelForSourceId,
    updateSource,
    setGrading,
    getGrading,
    addAudioFile,
    audioFileByLabel,
    audioFileById,
    // captions
    setCaptions,
    updateCue,
    deleteCue,
    updateCaptionStyle,
    clearCaptions,
    getCaptions,
    cueAt,
    timelineSignature,
    currentSignature,
    // undo / redo
    undo,
    redo,
    canUndo,
    canRedo,
    beginUndoGroup,
    endUndoGroup,
    // time
    totalDuration,
    segmentAt,
    timelineTimeOf,
    // whole project
    clearAll,
    restoreProject,
    applyEdit,
  };
}
