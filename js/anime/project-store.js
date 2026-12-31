// project-store.js - saving projects in IndexedDB. The database is passed in,
// so the whole thing can be tested in Node with a fake one.

export const STORE_VERSION = 4;      // 1 = characters, 2 = projects, 3 = production stores, 4 = character profiles + images

export const PROJECT_STORE = 'projects';
export const CHARACTER_STORE = 'characters';

// Added in version 3 (Anime Studio 2.0 Phase 2): the production records.
// One place each: the manifest, the shot specification, the shot graph,
// the asset registry, the render checkpoint and the encoded shot chunks.
export const PRODUCTION_STORES = ['manifests', 'manifestBackups', 'shotSpecs', 'shotGraphs', 'assets', 'checkpoints', 'renderChunks'];

// Added in version 4 (Anime Studio 2.0 Phase 3): the character library.
export const CHARACTER_LIBRARY_STORES = ['characterProfiles', 'characterImages'];

// Opens (and upgrades) the database. Resolves null when storage is not
// available, so the page can carry on without saving.
export function openProjectDb(factory, name = 'anime-studio', version = STORE_VERSION) {
  return new Promise((resolve) => {
    if (!factory || typeof factory.open !== 'function') {
      resolve(null);
      return;
    }
    try {
      const request = factory.open(name, version);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(CHARACTER_STORE)) db.createObjectStore(CHARACTER_STORE);
        if (!db.objectStoreNames.contains(PROJECT_STORE)) db.createObjectStore(PROJECT_STORE);
        for (const store of PRODUCTION_STORES) {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
        }
        for (const store of CHARACTER_LIBRARY_STORES) {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch (err) {
      resolve(null);
    }
  });
}

function run(db, storeName, mode, work) {
  return new Promise((resolve, reject) => {
    if (!db) {
      reject(new Error('Saving is not available in this browser.'));
      return;
    }
    try {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = work(store);
      transaction.onerror = () => reject(new Error('The project could not be saved.'));
      if (!request) {
        transaction.oncomplete = () => resolve(true);
        return;
      }
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error('The project could not be saved.'));
    } catch (err) {
      reject(new Error('The project could not be saved.'));
    }
  });
}

// Brings an old record up to the current version without losing anything.
export function migrate(record) {
  if (!record || typeof record !== 'object') return null;
  let out = { ...record };
  if (!out.version) out.version = 1;
  if (out.version < 2) {
    out.version = 2;
    out.storyboard = out.storyboard || null;
    out.mappings = out.mappings || {};
    out.settings = out.settings || { fps: 30, aspect: '9:16' };
  }
  // Version 3 added the production stores and version 4 the character library.
  // A project record needs nothing new, it only moves to the current number.
  if (out.version < 3) out.version = 3;
  if (out.version < 4) out.version = 4;
  return out;
}

export function createProjectStore(db) {
  async function save(project) {
    const record = migrate({ ...project, version: STORE_VERSION, updatedAt: Date.now() });
    if (!record || !record.id) throw new Error('A project needs an id before it can be saved.');
    await run(db, PROJECT_STORE, 'readwrite', (store) => store.put(record, record.id));
    return record;
  }

  async function load(id) {
    const record = await run(db, PROJECT_STORE, 'readonly', (store) => store.get(id));
    return migrate(record);
  }

  async function list() {
    const all = await run(db, PROJECT_STORE, 'readonly', (store) => store.getAll());
    return (all || [])
      .map(migrate)
      .filter(Boolean)
      .map((record) => ({
        id: record.id,
        title: record.title || 'Untitled',
        updatedAt: record.updatedAt || 0,
        scenes: record.storyboard && record.storyboard.scenes ? record.storyboard.scenes.length : 0,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async function remove(id) {
    await run(db, PROJECT_STORE, 'readwrite', (store) => store.delete(id));
    return true;
  }

  async function rename(id, title) {
    const record = await load(id);
    if (!record) throw new Error('That project is not saved on this phone.');
    record.title = String(title || 'Untitled');
    return save(record);
  }

  async function duplicate(id) {
    const record = await load(id);
    if (!record) throw new Error('That project is not saved on this phone.');
    const copy = {
      ...record,
      id: 'P_' + (Date.now() % 1000000),
      title: (record.title || 'Untitled') + ' (copy)',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    return save(copy);
  }

  // Characters live in their own store and are never overwritten by a project.
  async function saveCharacters(registryJson) {
    await run(db, CHARACTER_STORE, 'readwrite', (store) => store.put(registryJson, 'registry'));
    return true;
  }

  async function loadCharacters() {
    return run(db, CHARACTER_STORE, 'readonly', (store) => store.get('registry'));
  }

  return { save, load, list, remove, rename, duplicate, saveCharacters, loadCharacters, available: !!db };
}

// Saving more than once a second is wasteful; this holds the latest value.
export function debounce(fn, wait = 1000) {
  let timer = null;
  let lastArgs = null;
  function wrapped(...args) {
    lastArgs = args;
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      const args2 = lastArgs;
      lastArgs = null;
      fn(...args2);
    }, wait);
  }
  wrapped.flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
      if (lastArgs) fn(...lastArgs);
    }
  };
  wrapped.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    lastArgs = null;
  };
  return wrapped;
}
