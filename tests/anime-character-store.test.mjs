// tests/anime-character-store.test.mjs - character profiles and reference
// images in IndexedDB, with a fake database that commits or aborts a whole
// transaction.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCharacterStore, validateImageInput, imageHash, PROFILE_STORE, IMAGE_STORE, IMAGE_LIMITS,
} from '../js/anime/character-store.js';
import { initialProfiles, createCharacterProfile } from '../js/anime/character-profile.js';

const clone = (value) => {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (Array.isArray(value)) return value.map(clone);
  const out = {};
  for (const key of Object.keys(value)) out[key] = clone(value[key]);
  return out;
};

function fakeDb(options = {}) {
  const names = [PROFILE_STORE, IMAGE_STORE];
  const stores = new Map(names.map((name) => [name, new Map()]));
  const db = {
    stores,
    transaction(storeNames) {
      const list = Array.isArray(storeNames) ? storeNames : [storeNames];
      for (const name of list) if (!stores.has(name)) throw new Error('no store ' + name);
      const staged = new Map(list.map((name) => [name, new Map()]));
      const removed = new Map(list.map((name) => [name, new Set()]));
      let pending = 0;
      let aborted = false;
      let timer = null;
      const tx = { oncomplete: null, onerror: null, onabort: null };
      const settle = () => {
        if (aborted || !tx.oncomplete) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          if (pending !== 0 || aborted) return;
          for (const [name, map] of staged) for (const [key, value] of map) stores.get(name).set(key, clone(value));
          for (const [name, set] of removed) for (const key of set) stores.get(name).delete(key);
          tx.oncomplete();
        }, 0);
      };
      tx.abort = () => { aborted = true; if (tx.onabort) tx.onabort(); };
      tx.objectStore = (name) => ({
        get(key) {
          pending += 1;
          const req = {};
          setTimeout(() => { pending -= 1; req.result = clone(stores.get(name).get(key)); if (req.onsuccess) req.onsuccess(); settle(); }, 0);
          return req;
        },
        getAll() {
          pending += 1;
          const req = {};
          setTimeout(() => { pending -= 1; req.result = [...stores.get(name).values()].map(clone); if (req.onsuccess) req.onsuccess(); settle(); }, 0);
          return req;
        },
        put(value, key) {
          if (options.failPut === name) {
            const error = new Error('QuotaExceededError');
            error.name = 'QuotaExceededError';
            throw error;
          }
          pending += 1;
          const req = {};
          setTimeout(() => { pending -= 1; staged.get(name).set(key, clone(value)); if (req.onsuccess) req.onsuccess(); settle(); }, 0);
          return req;
        },
        delete(key) {
          pending += 1;
          const req = {};
          setTimeout(() => { pending -= 1; removed.get(name).add(key); if (req.onsuccess) req.onsuccess(); settle(); }, 0);
          return req;
        },
      });
      return tx;
    },
  };
  return db;
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6, 7, 8]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9, 9]);

async function seeded() {
  const db = fakeDb();
  const store = createCharacterStore(db);
  const added = await store.ensureInitialProfiles({ now: 1000 });
  return { db, store, added };
}

test('the first run writes Aarav and Meera, and a second run adds nothing', async () => {
  const { store, added } = await seeded();
  assert.deepEqual(added.added, ['aarav', 'meera']);
  const again = await store.ensureInitialProfiles({ now: 2000 });
  assert.deepEqual(again.added, []);
  const list = await store.listProfiles();
  assert.deepEqual(list.map((p) => p.name), ['Aarav', 'Meera']);
  assert.equal(list[0].createdAt, 1000, 'an existing profile is not overwritten');
});

test('a profile can be saved, loaded and deleted', async () => {
  const { store } = await seeded();
  const profile = createCharacterProfile({ id: 'yuki', name: 'Yuki' }, { now: 5 });
  assert.equal((await store.saveProfile(profile)).ok, true);
  const loaded = await store.getProfile('yuki');
  assert.equal(loaded.name, 'Yuki');
  assert.equal((await store.listProfiles()).length, 3);
  assert.equal((await store.deleteProfile('yuki')).ok, true);
  assert.equal(await store.getProfile('yuki'), null);
  assert.equal((await store.listProfiles()).length, 2);
});

test('an invalid profile is refused before it is written', async () => {
  const { store, db } = await seeded();
  const bad = { ...createCharacterProfile({ id: 'x', name: 'X' }), name: '' };
  const saved = await store.saveProfile(bad);
  assert.equal(saved.ok, false);
  assert.equal(db.stores.get(PROFILE_STORE).has('x'), false);
});

test('a reference image is stored as real bytes under a stable asset id', async () => {
  const { store } = await seeded();
  const result = await store.replaceReferenceImage('aarav', { bytes: PNG, mime: 'image/png', name: 'aarav.png' }, { now: 10 });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.assetId, 'ref:aarav:1');
  const image = await store.getImage('ref:aarav:1');
  assert.deepEqual(Array.from(image.bytes), Array.from(PNG));
  assert.equal(image.mime, 'image/png');
  assert.equal(image.size, PNG.length);
  assert.equal(image.hash, imageHash(PNG));
  assert.equal(await store.imageStatus('ref:aarav:1'), 'available');
  const profile = await store.getProfile('aarav');
  assert.deepEqual(profile.referenceImageIds, ['ref:aarav:1']);
  assert.equal(profile.assetStatus, 'available');
  assert.equal(profile.updatedAt, 10);
});

test('replacing Aarav\'s image keeps Meera\'s image and removes only Aarav\'s old one', async () => {
  const { store } = await seeded();
  await store.replaceReferenceImage('aarav', { bytes: PNG, mime: 'image/png' }, { now: 10 });
  await store.replaceReferenceImage('meera', { bytes: JPG, mime: 'image/jpeg' }, { now: 11 });
  const second = await store.replaceReferenceImage('aarav', { bytes: JPG, mime: 'image/jpeg', name: 'new.jpg' }, { now: 12 });
  assert.equal(second.ok, true, JSON.stringify(second.errors));
  assert.equal(second.assetId, 'ref:aarav:2');
  assert.deepEqual(second.replaced, ['ref:aarav:1']);
  assert.equal(await store.getImage('ref:aarav:1'), null);
  const meera = await store.getImage('ref:meera:1');
  assert.deepEqual(Array.from(meera.bytes), Array.from(JPG));
  assert.equal(await store.imageStatus('ref:meera:1'), 'available');
  const aarav = await store.getProfile('aarav');
  assert.deepEqual(aarav.referenceImageIds, ['ref:aarav:2']);
  assert.equal(aarav.identityVersion, 1, 'a new photo does not change the identity');
});

test('an image that is not an image, is empty, or is too large is refused with a clear reason', () => {
  assert.equal(validateImageInput({ bytes: PNG, mime: 'image/png' }).ok, true);
  assert.match(validateImageInput({ bytes: new Uint8Array(0), mime: 'image/png' }).errors[0], /empty/i);
  assert.match(validateImageInput({ bytes: PNG, mime: 'text/plain' }).errors[0], /not an image/i);
  const big = new Uint8Array(IMAGE_LIMITS.maxBytes + 1);
  assert.match(validateImageInput({ bytes: big, mime: 'image/png' }).errors[0], /too large/i);
});

test('a refused image writes nothing and leaves the profile as it was', async () => {
  const { store, db } = await seeded();
  const result = await store.replaceReferenceImage('aarav', { bytes: PNG, mime: 'text/plain' });
  assert.equal(result.ok, false);
  assert.equal(db.stores.get(IMAGE_STORE).size, 0);
  assert.deepEqual((await store.getProfile('aarav')).referenceImageIds, []);
});

test('a replaced image of an unknown character is refused', async () => {
  const { store } = await seeded();
  const result = await store.replaceReferenceImage('ghost', { bytes: PNG, mime: 'image/png' });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /no saved character/i);
});

test('an image whose bytes changed under it is reported invalid', async () => {
  const { store, db } = await seeded();
  await store.replaceReferenceImage('aarav', { bytes: PNG, mime: 'image/png' }, { now: 10 });
  const record = db.stores.get(IMAGE_STORE).get('ref:aarav:1');
  db.stores.get(IMAGE_STORE).set('ref:aarav:1', { ...record, bytes: new Uint8Array([1, 2, 3]) });
  assert.equal(await store.imageStatus('ref:aarav:1'), 'invalid');
  assert.equal(await store.imageStatus('ref:nope:1'), 'missing');
});

test('clearing the reference removes the images and marks the profile missing', async () => {
  const { store } = await seeded();
  await store.replaceReferenceImage('aarav', { bytes: PNG, mime: 'image/png' }, { now: 10 });
  await store.replaceReferenceImage('meera', { bytes: JPG, mime: 'image/jpeg' }, { now: 10 });
  const cleared = await store.clearReference('aarav', { now: 20 });
  assert.equal(cleared.ok, true);
  assert.deepEqual(cleared.profile.referenceImageIds, []);
  assert.equal(cleared.profile.assetStatus, 'missing');
  assert.equal(await store.getImage('ref:meera:1') === null, false, 'Meera is untouched');
});

test('deleting a character removes its profile and its own images only', async () => {
  const { store, db } = await seeded();
  await store.replaceReferenceImage('aarav', { bytes: PNG, mime: 'image/png' }, { now: 10 });
  await store.replaceReferenceImage('meera', { bytes: JPG, mime: 'image/jpeg' }, { now: 10 });
  await store.deleteProfile('aarav');
  assert.equal(db.stores.get(PROFILE_STORE).has('aarav'), false);
  assert.equal(db.stores.get(IMAGE_STORE).has('ref:aarav:1'), false);
  assert.equal(db.stores.get(IMAGE_STORE).has('ref:meera:1'), true);
});

test('old localStorage records are imported once and an existing profile is not overwritten', async () => {
  const { store } = await seeded();
  const legacy = [{ id: 'aarav', name: 'Old Aarav', look: 'black hair' }, { id: 'ravi', name: 'Ravi', look: 'red shirt' }];
  const imported = await store.importLegacyRecords(legacy, { now: 50 });
  assert.equal(imported.ok, true);
  assert.deepEqual(imported.imported, ['ravi']);
  assert.equal((await store.getProfile('aarav')).name, 'Aarav');
  assert.equal((await store.getProfile('ravi')).name, 'Ravi');
});

test('a full disk is reported in plain words and writes nothing', async () => {
  const db = fakeDb({ failPut: IMAGE_STORE });
  const store = createCharacterStore(db);
  await store.ensureInitialProfiles({ now: 1 });
  const result = await store.replaceReferenceImage('aarav', { bytes: PNG, mime: 'image/png' });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /storage is full/i);
  assert.deepEqual((await store.getProfile('aarav')).referenceImageIds, []);
});

test('no database means a clear error, not a crash', async () => {
  const store = createCharacterStore(null);
  assert.equal(store.available, false);
  assert.deepEqual(await store.listProfiles(), []);
  assert.equal((await store.saveProfile(initialProfiles()[0])).ok, false);
  assert.deepEqual(await store.listImages(), []);
  assert.equal(await store.imageStatus('ref:aarav:1'), 'missing');
});
