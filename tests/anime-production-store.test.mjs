// tests/anime-production-store.test.mjs - IndexedDB persistence for a
// production, with a fake database that behaves like the real one:
// one transaction commits everything or nothing, and an aborted transaction
// leaves no trace.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createProductionStore, friendlyStorageError, STORES } from '../js/anime/production-store.js';
import { productionFromPlan, markShot } from '../js/anime/production.js';
import { demoPlan } from '../js/anime/production-bridge.js';

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

// A fake IndexedDB: transactions stage their writes and commit them together
// on complete; abort throws the staged writes away.
function fakeDb(options = {}) {
  const names = ['manifests', 'manifestBackups', 'shotSpecs', 'shotGraphs', 'assets', 'checkpoints', 'renderChunks'];
  const stores = new Map(names.map((name) => [name, new Map()]));
  const db = {
    stores,
    transaction(storeNames, mode) {
      const list = Array.isArray(storeNames) ? storeNames : [storeNames];
      for (const name of list) if (!stores.has(name)) throw new Error('no store ' + name);
      const staged = new Map(list.map((name) => [name, new Map()]));
      const removed = new Map(list.map((name) => [name, new Set()]));
      let pending = 0;
      let aborted = false;
      let timer = null;
      const tx = { oncomplete: null, onerror: null, onabort: null, mode };
      const settle = () => {
        if (aborted || !tx.oncomplete) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          if (pending !== 0 || aborted) return;
          for (const [name, map] of staged) for (const [key, value] of map) stores.get(name).set(key, value);
          for (const [name, set] of removed) for (const key of set) stores.get(name).delete(key);
          tx.oncomplete();
        }, 0);
      };
      tx.abort = () => { aborted = true; if (tx.onabort) tx.onabort(); };
      tx.objectStore = (name) => ({
        get(key) {
          pending += 1;
          const req = {};
          setTimeout(() => {
            pending -= 1;
            req.result = clone(stores.get(name).get(key));
            if (req.onsuccess) req.onsuccess();
            settle();
          }, 0);
          return req;
        },
        getAll() {
          pending += 1;
          const req = {};
          setTimeout(() => {
            pending -= 1;
            req.result = [...stores.get(name).values()].map(clone);
            if (req.onsuccess) req.onsuccess();
            settle();
          }, 0);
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
          setTimeout(() => {
            pending -= 1;
            staged.get(name).set(key, clone(value));
            if (req.onsuccess) req.onsuccess();
            settle();
          }, 0);
          return req;
        },
        delete(key) {
          pending += 1;
          const req = {};
          setTimeout(() => {
            pending -= 1;
            removed.get(name).add(key);
            if (req.onsuccess) req.onsuccess();
            settle();
          }, 0);
          return req;
        },
      });
      return tx;
    },
  };
  return db;
}

function goodProduction() {
  return productionFromPlan(demoPlan(), { title: 'Demo', fps: 24 }).production;
}

test('a production is saved and loaded back whole', async () => {
  const db = fakeDb();
  const store = createProductionStore(db);
  const production = goodProduction();
  const saved = await store.saveProduction(production);
  assert.equal(saved.ok, true, JSON.stringify(saved.errors));
  const loaded = await store.loadProduction(production.projectId);
  assert.equal(loaded.ok, true, JSON.stringify(loaded.errors));
  assert.equal(loaded.recovered, false);
  assert.equal(loaded.record.manifest.project.title, 'Demo');
  assert.equal(loaded.record.graph.shots.length, 4);
  assert.equal(loaded.record.spec.scenes.length, 3);
  assert.equal(loaded.record.assets.assets.length, 2);
  assert.equal(loaded.record.execution.status, 'idle');
});

test('an unknown production is reported, not invented', async () => {
  const store = createProductionStore(fakeDb());
  const loaded = await store.loadProduction('P_nope');
  assert.equal(loaded.ok, false);
  assert.match(loaded.errors[0], /No saved production/);
});

test('an invalid production is refused before anything is written', async () => {
  const db = fakeDb();
  const store = createProductionStore(db);
  const production = goodProduction();
  production.manifest.project.title = '';
  const saved = await store.saveProduction(production);
  assert.equal(saved.ok, false);
  assert.ok(saved.errors.some((e) => /title/i.test(e)));
  assert.equal(db.stores.get('manifests').size, 0);
});

test('saving again keeps the previous manifest as a backup', async () => {
  const db = fakeDb();
  const store = createProductionStore(db);
  const production = goodProduction();
  await store.saveProduction(production);
  const second = JSON.parse(JSON.stringify(production));
  second.manifest.project.title = 'Second title';
  await store.saveProduction(second);
  const backup = db.stores.get('manifestBackups').get(production.projectId);
  assert.equal(backup.project.title, 'Demo');
  assert.equal(db.stores.get('manifests').get(production.projectId).project.title, 'Second title');
});

test('a corrupted manifest falls back to its backup', async () => {
  const db = fakeDb();
  const store = createProductionStore(db);
  const production = goodProduction();
  await store.saveProduction(production);
  await store.saveProduction(production); // the backup now holds the good manifest
  const broken = JSON.parse(JSON.stringify(production.manifest));
  broken.project.title = '';
  db.stores.get('manifests').set(production.projectId, broken);
  const loaded = await store.loadProduction(production.projectId);
  assert.equal(loaded.ok, true, JSON.stringify(loaded.errors));
  assert.equal(loaded.recovered, true);
  assert.equal(loaded.record.manifest.project.title, 'Demo');
});

test('when the manifest and its backup are both broken the load is refused', async () => {
  const db = fakeDb();
  const store = createProductionStore(db);
  const production = goodProduction();
  await store.saveProduction(production);
  const broken = JSON.parse(JSON.stringify(production.manifest));
  broken.project.title = '';
  db.stores.get('manifests').set(production.projectId, broken);
  db.stores.get('manifestBackups').set(production.projectId, broken);
  const loaded = await store.loadProduction(production.projectId);
  assert.equal(loaded.ok, false);
  assert.match(loaded.errors[0], /damaged/);
});

test('a checkpoint is saved and read back', async () => {
  const store = createProductionStore(fakeDb());
  const production = goodProduction();
  const next = markShot(production, 'S1A', 'done', { at: 5 }).production;
  assert.equal((await store.saveCheckpoint(production.projectId, next.execution)).ok, true);
  const checkpoint = await store.loadCheckpoint(production.projectId);
  assert.equal(checkpoint.shots.S1A.status, 'done');
  assert.equal(checkpoint.status, 'running');
});

test('shot chunks and the checkpoint are written together and read back', async () => {
  const db = fakeDb();
  const store = createProductionStore(db);
  const production = goodProduction();
  const next = markShot(production, 'S1A', 'done', { at: 5 }).production;
  const chunks = [{ type: 'key', timestamp: 0, duration: 41667, data: new Uint8Array([1, 2, 3]) }];
  const saved = await store.saveShotChunks(production.projectId, 'S1A', chunks, next.execution);
  assert.equal(saved.ok, true, JSON.stringify(saved.errors));
  const back = await store.loadShotChunks(production.projectId);
  assert.equal(back.S1A.length, 1);
  assert.equal(back.S1A[0].type, 'key');
  const checkpoint = await store.loadCheckpoint(production.projectId);
  assert.equal(checkpoint.shots.S1A.status, 'done');
  // and clearing removes them
  await store.clearShotChunks(production.projectId);
  assert.deepEqual(await store.loadShotChunks(production.projectId), {});
});

test('a failed write of the checkpoint writes no chunks either (one transaction)', async () => {
  const db = fakeDb({ failPut: 'checkpoints' });
  const store = createProductionStore(db);
  const production = goodProduction();
  const next = markShot(production, 'S1A', 'done', { at: 5 }).production;
  const saved = await store.saveShotChunks(production.projectId, 'S1A', [{ type: 'key', timestamp: 0, data: new Uint8Array([1]) }], next.execution);
  assert.equal(saved.ok, false);
  assert.match(saved.errors[0], /storage is full/i);
  assert.equal(db.stores.get('renderChunks').size, 0);
  assert.equal(db.stores.get('checkpoints').size, 0);
});

test('a shot specification is validated before it is saved', async () => {
  const store = createProductionStore(fakeDb());
  const production = goodProduction();
  const bad = JSON.parse(JSON.stringify(production.spec));
  bad.scenes[0].shots[0].characters[0].action = 'moonwalk';
  const refused = await store.saveSpec(production.projectId, bad);
  assert.equal(refused.ok, false);
  const saved = await store.saveSpec(production.projectId, production.spec);
  assert.equal(saved.ok, true);
  const back = await store.loadSpec(production.projectId);
  assert.equal(back.title, production.spec.title);
});

test('productions are listed and can be deleted whole', async () => {
  const db = fakeDb();
  const store = createProductionStore(db);
  const production = goodProduction();
  await store.saveProduction(production);
  const list = await store.listProductions();
  assert.equal(list.length, 1);
  assert.equal(list[0].projectId, production.projectId);
  assert.equal(list[0].title, 'Demo');
  await store.saveShotChunks(production.projectId, 'S1A', [{ type: 'key', timestamp: 0, data: new Uint8Array([1]) }], production.execution);
  const removed = await store.deleteProduction(production.projectId);
  assert.equal(removed.ok, true);
  assert.equal(db.stores.get('manifests').size, 0);
  assert.equal(db.stores.get('renderChunks').size, 0);
  assert.equal(db.stores.get('checkpoints').size, 0);
});

test('no database means a clear error, not a crash', async () => {
  const store = createProductionStore(null);
  assert.equal(store.available, false);
  const saved = await store.saveProduction(goodProduction());
  assert.equal(saved.ok, false);
  assert.match(saved.errors[0], /not available/);
  assert.equal((await store.loadProduction('P_1')).ok, false);
  assert.deepEqual(await store.loadShotChunks('P_1'), {});
});

test('a quota error is turned into a plain message', () => {
  assert.match(friendlyStorageError({ name: 'QuotaExceededError' }), /storage is full/i);
  assert.equal(friendlyStorageError({ message: 'boom' }), 'boom');
  assert.equal(STORES.chunks, 'renderChunks');
});
