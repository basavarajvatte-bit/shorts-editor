// character-store.js - IndexedDB persistence for character profiles and their
// reference images (Anime Studio 2.0 Phase 3).
//
// The database is passed in (openProjectDb, version 4), so this runs in Node
// with a fake one and in the page with the real IndexedDB.
//
// Stores used:  characterProfiles  key = character id
//               characterImages    key = asset id (the image bytes are stored,
//                                  not a file name and not a URL)

import { validateCharacterProfile, migrateCharacterProfile, initialProfiles } from './character-profile.js';
import { friendlyStorageError } from './production-store.js';

export const CHARACTER_STORE_VERSION = 1;
export const PROFILE_STORE = 'characterProfiles';
export const IMAGE_STORE = 'characterImages';

export const IMAGE_LIMITS = {
  maxBytes: 12 * 1024 * 1024,   // one reference image
  maxTotalBytes: 64 * 1024 * 1024,
};

const isText = (value) => typeof value === 'string' && value.trim() !== '';

// A small stable hash of the bytes, so a replaced or damaged file is noticed.
export function imageHash(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < view.length; i += 1) {
    h1 = Math.imul(h1 ^ view[i], 0x01000193) >>> 0;
    h2 = Math.imul(h2 + view[i], 0x85ebca6b) >>> 0;
  }
  return view.length.toString(16).padStart(8, '0') + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

// Checks what the file picker gave us. Returns { ok, errors }.
export function validateImageInput(input) {
  const errors = [];
  const mime = String(input && input.mime || '');
  const bytes = input && input.bytes;
  const size = bytes && (bytes.byteLength !== undefined ? bytes.byteLength : bytes.length) || 0;
  if (!bytes || !size) errors.push('The image is empty.');
  if (!/^image\//.test(mime)) errors.push('That file is not an image (' + (mime || 'no type') + ').');
  if (size > IMAGE_LIMITS.maxBytes) errors.push('The image is too large (' + Math.round(size / 1024) + ' KB, the limit is ' + Math.round(IMAGE_LIMITS.maxBytes / 1024) + ' KB).');
  return { ok: errors.length === 0, errors };
}

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('The request failed.'));
  });
}

function withTransaction(db, stores, mode, work) {
  return new Promise((resolve, reject) => {
    if (!db) { reject(new Error('Saving is not available in this browser.')); return; }
    let tx;
    try {
      tx = db.transaction(stores, mode);
    } catch (error) {
      reject(new Error(friendlyStorageError(error)));
      return;
    }
    let result;
    let failed = null;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(new Error(friendlyStorageError(failed || tx.error)));
    tx.onabort = () => reject(new Error(friendlyStorageError(failed || tx.error)));
    Promise.resolve()
      .then(() => work(tx))
      .then((value) => { result = value; })
      .catch((error) => {
        failed = error;
        try { tx.abort(); } catch (err) { /* already finished */ }
        reject(new Error(friendlyStorageError(error)));
      });
  });
}

export function createCharacterStore(db) {
  const available = !!db;

  async function listProfiles() {
    try {
      const all = await withTransaction(db, [PROFILE_STORE], 'readonly', (tx) => request(tx.objectStore(PROFILE_STORE).getAll()));
      return (all || []).slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
    } catch (error) {
      return [];
    }
  }

  async function getProfile(id) {
    try {
      return (await withTransaction(db, [PROFILE_STORE], 'readonly', (tx) => request(tx.objectStore(PROFILE_STORE).get(id)))) || null;
    } catch (error) {
      return null;
    }
  }

  async function saveProfile(profile) {
    const check = validateCharacterProfile(profile);
    if (!check.ok) return { ok: false, errors: check.errors };
    try {
      await withTransaction(db, [PROFILE_STORE], 'readwrite', async (tx) => {
        tx.objectStore(PROFILE_STORE).put(profile, profile.id);
        return true;
      });
      return { ok: true, errors: [] };
    } catch (error) {
      return { ok: false, errors: [friendlyStorageError(error)] };
    }
  }

  async function listImages(characterId) {
    try {
      const all = await withTransaction(db, [IMAGE_STORE], 'readonly', (tx) => request(tx.objectStore(IMAGE_STORE).getAll()));
      return (all || [])
        .filter((image) => !characterId || image.characterId === characterId)
        .map((image) => ({ assetId: image.assetId, characterId: image.characterId, name: image.name, mime: image.mime, size: image.size, hash: image.hash, createdAt: image.createdAt }));
    } catch (error) {
      return [];
    }
  }

  async function getImage(assetId) {
    try {
      return (await withTransaction(db, [IMAGE_STORE], 'readonly', (tx) => request(tx.objectStore(IMAGE_STORE).get(assetId)))) || null;
    } catch (error) {
      return null;
    }
  }

  // The image state for one asset id: available / missing / invalid.
  async function imageStatus(assetId) {
    const image = await getImage(assetId);
    if (!image) return 'missing';
    if (!image.bytes || !image.bytes.byteLength || !/^image\//.test(String(image.mime || ''))) return 'invalid';
    if (image.hash && image.hash !== imageHash(image.bytes)) return 'invalid';
    return 'available';
  }

  async function saveImage(characterId, assetId, input) {
    const check = validateImageInput(input);
    if (!check.ok) return { ok: false, errors: check.errors };
    if (!isText(characterId) || !isText(assetId)) return { ok: false, errors: ['An image needs a character id and an asset id.'] };
    const bytes = input.bytes instanceof Uint8Array ? input.bytes : new Uint8Array(input.bytes);
    const record = {
      assetId, characterId, kind: 'reference', name: String(input.name || ''),
      mime: input.mime, size: bytes.byteLength, hash: imageHash(bytes), bytes,
      createdAt: input.createdAt || Date.now(),
    };
    try {
      await withTransaction(db, [IMAGE_STORE], 'readwrite', async (tx) => {
        tx.objectStore(IMAGE_STORE).put(record, assetId);
        return true;
      });
      return { ok: true, record: { assetId, characterId, mime: record.mime, size: record.size, hash: record.hash }, errors: [] };
    } catch (error) {
      return { ok: false, errors: [friendlyStorageError(error)] };
    }
  }

  async function deleteImage(assetId) {
    try {
      await withTransaction(db, [IMAGE_STORE], 'readwrite', async (tx) => { tx.objectStore(IMAGE_STORE).delete(assetId); return true; });
      return { ok: true, errors: [] };
    } catch (error) {
      return { ok: false, errors: [friendlyStorageError(error)] };
    }
  }

  // Replaces one character's reference image. In ONE transaction: the new image
  // is written, the profile points at it, and the character's previous
  // reference images are removed. Other characters' images are never touched.
  async function replaceReferenceImage(characterId, input, options = {}) {
    const check = validateImageInput(input);
    if (!check.ok) return { ok: false, profile: null, assetId: null, errors: check.errors };
    const now = options.now || Date.now();
    try {
      const result = await withTransaction(db, [PROFILE_STORE, IMAGE_STORE], 'readwrite', async (tx) => {
        const profiles = tx.objectStore(PROFILE_STORE);
        const images = tx.objectStore(IMAGE_STORE);
        const profile = await request(profiles.get(characterId));
        if (!profile) throw new Error('There is no saved character "' + characterId + '".');
        const all = (await request(images.getAll())) || [];
        const mine = all.filter((image) => image && image.characterId === characterId);
        let n = 1;
        for (const image of mine) {
          const found = /:(\d+)$/.exec(String(image.assetId));
          if (found) n = Math.max(n, Number(found[1]) + 1);
        }
        const assetId = 'ref:' + characterId + ':' + n;
        const bytes = input.bytes instanceof Uint8Array ? input.bytes : new Uint8Array(input.bytes);
        images.put({
          assetId, characterId, kind: 'reference', name: String(input.name || ''),
          mime: input.mime, size: bytes.byteLength, hash: imageHash(bytes), bytes, createdAt: now,
        }, assetId);
        for (const image of mine) images.delete(image.assetId);
        const next = Object.assign({}, profile, {
          referenceImageIds: [assetId],
          assetStatus: 'available',
          updatedAt: now,
        });
        profiles.put(next, characterId);
        return { profile: next, assetId, replaced: mine.map((image) => image.assetId) };
      });
      return { ok: true, profile: result.profile, assetId: result.assetId, replaced: result.replaced, errors: [] };
    } catch (error) {
      return { ok: false, profile: null, assetId: null, errors: [friendlyStorageError(error)] };
    }
  }

  // Removes a character's reference images and marks the profile 'missing'.
  async function clearReference(characterId, options = {}) {
    const now = options.now || Date.now();
    try {
      const result = await withTransaction(db, [PROFILE_STORE, IMAGE_STORE], 'readwrite', async (tx) => {
        const profiles = tx.objectStore(PROFILE_STORE);
        const images = tx.objectStore(IMAGE_STORE);
        const profile = await request(profiles.get(characterId));
        if (!profile) throw new Error('There is no saved character "' + characterId + '".');
        const all = (await request(images.getAll())) || [];
        for (const image of all) if (image && image.characterId === characterId) images.delete(image.assetId);
        const next = Object.assign({}, profile, { referenceImageIds: [], assetStatus: 'missing', updatedAt: now });
        profiles.put(next, characterId);
        return { profile: next };
      });
      return { ok: true, profile: result.profile, errors: [] };
    } catch (error) {
      return { ok: false, profile: null, errors: [friendlyStorageError(error)] };
    }
  }

  // Deletes a character: its profile and its own images only.
  async function deleteProfile(id) {
    try {
      await withTransaction(db, [PROFILE_STORE, IMAGE_STORE], 'readwrite', async (tx) => {
        const images = tx.objectStore(IMAGE_STORE);
        const all = (await request(images.getAll())) || [];
        for (const image of all) if (image && image.characterId === id) images.delete(image.assetId);
        tx.objectStore(PROFILE_STORE).delete(id);
        return true;
      });
      return { ok: true, errors: [] };
    } catch (error) {
      return { ok: false, errors: [friendlyStorageError(error)] };
    }
  }

  // Writes Aarav and Meera the first time the store is empty. An existing
  // profile is never overwritten here.
  async function ensureInitialProfiles(options = {}) {
    const existing = await listProfiles();
    const have = new Set(existing.map((profile) => profile.id));
    const added = [];
    for (const profile of initialProfiles(options)) {
      if (have.has(profile.id)) continue;
      const saved = await saveProfile(profile);
      if (saved.ok) added.push(profile.id);
    }
    return { ok: true, added, errors: [] };
  }

  // Brings the old localStorage character records into the profile store.
  // A profile that already exists is left alone.
  async function importLegacyRecords(records, options = {}) {
    const imported = [];
    const errors = [];
    if (!Array.isArray(records)) return { ok: true, imported, errors };
    const existing = new Set((await listProfiles()).map((profile) => profile.id));
    for (const raw of records) {
      const migrated = migrateCharacterProfile(raw, options);
      if (!migrated.ok) { errors.push(...migrated.errors); continue; }
      if (existing.has(migrated.profile.id)) continue;
      const saved = await saveProfile(migrated.profile);
      if (saved.ok) imported.push(migrated.profile.id); else errors.push(...saved.errors);
    }
    return { ok: errors.length === 0, imported, errors };
  }

  return {
    available, listProfiles, getProfile, saveProfile, deleteProfile,
    listImages, getImage, imageStatus, saveImage, deleteImage,
    replaceReferenceImage, clearReference, ensureInitialProfiles, importLegacyRecords,
  };
}
