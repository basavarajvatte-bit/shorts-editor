// storage.js - autosave and restore.
//
// The project data (clips list, trims, text, captions, audio settings) is small
// and is saved on every edit. The video and music FILES are big and are saved
// once each, keyed by their id, never again on later edits.
//
// serialiseProject() and deserialiseProject() are pure so they can be tested
// in Node; everything else here talks to IndexedDB.

export const STORAGE_VERSION = 2;
export const DB_NAME = 'shorts-editor';
const DB_VERSION = 1;
const PROJECT_STORE = 'project';
const FILE_STORE = 'files';
const PROJECT_KEY = 'current';

// --- pure serialisation ------------------------------------------------

// input: { sources, segments, overlays, captions, audio, storedFiles, savedAt }
// storedFiles: ids whose file blob is already saved.
export function serialiseProject(input) {
  const data = input || {};
  const stored = new Set(Array.isArray(data.storedFiles) ? data.storedFiles : []);

  const sources = (data.sources || []).map((source) => ({
    id: source.id,
    name: source.file && source.file.name ? source.file.name : (source.name || 'clip'),
    type: source.file && source.file.type ? source.file.type : (source.type || ''),
    size: Number(source.file && source.file.size ? source.file.size : (source.size || 0)),
    duration: Number(source.duration) || 0,
    width: Number(source.width) || 0,
    height: Number(source.height) || 0,
    hasFile: stored.has(source.id),
  }));

  const audio = data.audio || {};
  const music = audio.music
    ? {
      id: audio.music.id,
      name: audio.music.name,
      duration: Number(audio.music.duration) || 0,
      startAt: Number(audio.music.startAt) || 0,
      fromSecond: Number(audio.music.fromSecond) || 0,
      volume: Number(audio.music.volume) || 0,
      loop: !!audio.music.loop,
      fadeOut: Number(audio.music.fadeOut) || 0,
      hasFile: stored.has(audio.music.id),
    }
    : null;

  return {
    version: STORAGE_VERSION,
    savedAt: Number(data.savedAt) || Date.now(),
    scripts: {
      log: (data.scripts && data.scripts.log ? data.scripts.log : []).slice(0, 20).map((entry) => ({ ...entry })),
      texts: (data.scripts && data.scripts.texts ? data.scripts.texts : []).slice(0, 5).map((entry) => ({ ...entry })),
    },
    sources,
    canvas: {
      aspect: (data.canvas && data.canvas.aspect) || '9:16',
      background: (data.canvas && data.canvas.background) || '#000000',
    },
    adjustments: (data.adjustments || []).map((entry) => ({ ...entry })),
    luts: (data.luts || []).map((lut) => ({ ...lut })),
    segments: (data.segments || []).map((segment) => ({
      id: segment.id,
      type: segment.type || 'clip',
      sourceId: segment.sourceId,
      inPoint: Number(segment.inPoint) || 0,
      outPoint: Number(segment.outPoint) || 0,
      at: Number(segment.at) || 0,
      duration: segment.duration === undefined ? undefined : Number(segment.duration),
      color: segment.color || undefined,
      speed: segment.speed === undefined ? 1 : Number(segment.speed),
      volume: segment.volume === undefined ? 1 : Number(segment.volume),
      muted: !!segment.muted,
      fit: segment.fit || 'fill',
      fadeIn: Number(segment.fadeIn) || 0,
      fadeOut: Number(segment.fadeOut) || 0,
      transform: segment.transform ? { ...segment.transform } : undefined,
      grade: segment.grade ? { ...segment.grade } : null,
      effects: Array.isArray(segment.effects) ? segment.effects.map((e) => ({ ...e })) : [],
      mask: segment.mask ? { ...segment.mask } : null,
      transition: segment.transition ? { ...segment.transition } : null,
    })),
    overlays: (data.overlays || []).map((overlay) => ({ ...overlay })),
    captions: {
      cues: ((data.captions && data.captions.cues) || []).map((cue) => ({ ...cue })),
      style: { ...((data.captions && data.captions.style) || {}) },
      signature: (data.captions && data.captions.signature) || '',
    },
    audio: {
      originalVolume: audio.originalVolume === undefined ? 1 : Number(audio.originalVolume),
      originalMuted: !!audio.originalMuted,
      files: (data.audio && data.audio.files ? data.audio.files : []).map((file) => ({ ...file })),
      music,
    },
  };
}

// Returns the plain data, or null when the saved data cannot be used.
export function deserialiseProject(raw) {
  if (!raw || typeof raw !== 'object') return null;
  // Version 1 saves (Phases 3 to 7) are migrated: they simply have no audio
  // library and no script log yet.
  const version = Number(raw.version);
  if (version !== 1 && version !== STORAGE_VERSION) return null;
  if (!Array.isArray(raw.sources) || !Array.isArray(raw.segments)) return null;

  const sources = raw.sources
      .filter((source) => source && source.id)
      .map((source) => ({
        id: source.id,
        name: String(source.name || 'clip'),
        type: String(source.type || ''),
        size: Number(source.size) || 0,
        duration: Number(source.duration) || 0,
        width: Number(source.width) || 0,
        height: Number(source.height) || 0,
        hasFile: !!source.hasFile,
      }));

  // A segment whose clip is gone is no use to anyone.
  const knownSources = new Set(sources.map((source) => source.id));

  return {
    version: STORAGE_VERSION,
    savedAt: Number(raw.savedAt) || 0,
    canvas: {
      aspect: (raw.canvas && raw.canvas.aspect) || '9:16',
      background: (raw.canvas && raw.canvas.background) || '#000000',
    },
    adjustments: (Array.isArray(raw.adjustments) ? raw.adjustments : []).map((entry) => ({ ...entry })),
    luts: (Array.isArray(raw.luts) ? raw.luts : [])
      .filter((lut) => lut && lut.label && lut.size && Array.isArray(lut.data))
      .map((lut) => ({ ...lut, data: lut.data.slice() })),
    // Old saves (version 1) simply have no script log.
    scripts: {
      log: (raw.scripts && Array.isArray(raw.scripts.log) ? raw.scripts.log : []).slice(0, 20).map((entry) => ({ ...entry })),
      texts: (raw.scripts && Array.isArray(raw.scripts.texts) ? raw.scripts.texts : []).slice(0, 5).map((entry) => ({ ...entry })),
    },
    sources,
    segments: raw.segments
      .filter((segment) => segment && segment.id && segment.sourceId)
      .filter((segment) => knownSources.has(segment.sourceId))
      .map((segment) => ({
        id: segment.id,
        type: segment.type === 'freeze' || segment.type === 'color' ? segment.type : 'clip',
        sourceId: segment.sourceId,
        inPoint: Number(segment.inPoint) || 0,
        outPoint: Number(segment.outPoint) || 0,
        at: Number(segment.at) || 0,
        duration: segment.duration === undefined ? undefined : Number(segment.duration),
        color: segment.color || undefined,
        speed: Number.isFinite(Number(segment.speed)) && Number(segment.speed) > 0 ? Number(segment.speed) : 1,
        volume: segment.volume === undefined ? 1 : Number(segment.volume),
        muted: !!segment.muted,
        fit: segment.fit || 'fill',
        fadeIn: Number(segment.fadeIn) || 0,
        fadeOut: Number(segment.fadeOut) || 0,
        transform: segment.transform && typeof segment.transform === 'object' ? { ...segment.transform } : undefined,
        grade: segment.grade && typeof segment.grade === 'object' ? { ...segment.grade } : null,
        effects: Array.isArray(segment.effects) ? segment.effects.map((e) => ({ ...e })) : [],
        mask: segment.mask && typeof segment.mask === 'object' ? { ...segment.mask } : null,
        transition: segment.transition && typeof segment.transition === 'object' ? { ...segment.transition } : null,
      }))
      .filter((segment) => segment.outPoint > segment.inPoint),
    overlays: Array.isArray(raw.overlays) ? raw.overlays.filter((o) => o && o.id).map((o) => ({ ...o })) : [],
    captions: {
      cues: (raw.captions && Array.isArray(raw.captions.cues))
        ? raw.captions.cues.filter((c) => c && c.id).map((c) => ({ ...c }))
        : [],
      style: { ...((raw.captions && raw.captions.style) || {}) },
      signature: (raw.captions && raw.captions.signature) || '',
    },
    audio: {
      files: (raw.audio && Array.isArray(raw.audio.files) ? raw.audio.files : [])
        .filter((file) => file && file.id && file.label)
        .map((file) => ({ ...file })),
      originalVolume: raw.audio && Number.isFinite(Number(raw.audio.originalVolume))
        ? Number(raw.audio.originalVolume)
        : 1,
      originalMuted: !!(raw.audio && raw.audio.originalMuted),
      music: raw.audio && raw.audio.music && raw.audio.music.id
        ? {
          id: raw.audio.music.id,
          name: String(raw.audio.music.name || 'Music'),
          duration: Number(raw.audio.music.duration) || 0,
          startAt: Number(raw.audio.music.startAt) || 0,
          fromSecond: Number(raw.audio.music.fromSecond) || 0,
          volume: raw.audio.music.volume === undefined ? 0.6 : Number(raw.audio.music.volume),
          loop: raw.audio.music.loop !== false,
          fadeOut: Number(raw.audio.music.fadeOut) || 0,
          hasFile: !!raw.audio.music.hasFile,
        }
        : null,
    },
  };
}

// True when there is nothing worth asking the user about.
export function isEmptyProject(data) {
  if (!data) return true;
  const music = data.audio && data.audio.music;
  const cues = data.captions && data.captions.cues;
  return !(data.sources && data.sources.length)
    && !(data.segments && data.segments.length)
    && !(data.overlays && data.overlays.length)
    && !(cues && cues.length)
    && !music;
}

// --- IndexedDB ---------------------------------------------------------

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no-indexeddb'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECT_STORE)) db.createObjectStore(PROJECT_STORE);
      if (!db.objectStoreNames.contains(FILE_STORE)) db.createObjectStore(FILE_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('db-open-failed'));
    request.onblocked = () => reject(new Error('db-blocked'));
  });
}

function read(storeName, key) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const request = tx.objectStore(storeName).get(key);
    request.onsuccess = () => { db.close(); resolve(request.result); };
    request.onerror = () => { db.close(); reject(request.error || new Error('read-failed')); };
  }));
}

function write(storeName, key, value) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value, key);
    tx.oncomplete = () => { db.close(); resolve(true); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('write-failed')); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('write-aborted')); };
  }));
}

function removeFrom(storeName, key) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => { db.close(); resolve(true); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('delete-failed')); };
  }));
}

function allKeys(storeName) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const request = tx.objectStore(storeName).getAllKeys();
    request.onsuccess = () => { db.close(); resolve(request.result || []); };
    request.onerror = () => { db.close(); reject(request.error || new Error('keys-failed')); };
  }));
}

export function saveProjectData(data) {
  return write(PROJECT_STORE, PROJECT_KEY, data);
}

export function loadProjectData() {
  return read(PROJECT_STORE, PROJECT_KEY).catch(() => null);
}

export function saveFileBlob(key, blob, name, type) {
  return write(FILE_STORE, key, { blob, name, type });
}

export function loadFileBlob(key) {
  return read(FILE_STORE, key).catch(() => null);
}

export async function savedFileKeys() {
  try {
    return await allKeys(FILE_STORE);
  } catch (err) {
    return [];
  }
}

export async function deleteSavedProject() {
  try {
    await removeFrom(PROJECT_STORE, PROJECT_KEY);
  } catch (err) {
    // nothing saved
  }
  try {
    const keys = await allKeys(FILE_STORE);
    for (const key of keys) {
      try { await removeFrom(FILE_STORE, key); } catch (err) { /* keep going */ }
    }
  } catch (err) {
    // nothing saved
  }
  return true;
}

// How much room is left, and how much this app is using.
export async function storageStatus() {
  if (!navigator.storage || !navigator.storage.estimate) {
    return { quota: 0, usage: 0, free: 0 };
  }
  try {
    const estimate = await navigator.storage.estimate();
    const quota = Number(estimate.quota) || 0;
    const usage = Number(estimate.usage) || 0;
    return { quota, usage, free: Math.max(0, quota - usage) };
  } catch (err) {
    return { quota: 0, usage: 0, free: 0 };
  }
}

// Ask the browser to keep our data when the phone is low on space.
export async function requestPersistentStorage() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch (err) {
    // not supported, nothing to do
  }
  return false;
}

export function isQuotaError(error) {
  if (!error) return false;
  return error.name === 'QuotaExceededError'
    || error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
    || /quota/i.test(String(error.message || ''));
}
