// tests/anime-project-store.test.mjs - saving projects, with a fake IndexedDB.
// Run with: node tests/anime-project-store.test.mjs

import assert from 'node:assert/strict';
import {
  createProjectStore, openProjectDb, migrate, debounce, STORE_VERSION,
} from '../js/anime/project-store.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}
async function testAsync(name, fn) {
  await fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// A small fake of the parts of IndexedDB this code uses.
function fakeDb(options = {}) {
  const stores = { projects: new Map(), characters: new Map() };
  const db = {
    objectStoreNames: { contains: (name) => name in stores },
    transaction(storeName) {
      const map = stores[storeName];
      const store = {
        put: (value, key) => {
          map.set(key, JSON.parse(JSON.stringify(value)));
          // A real request answers later, never at once.
          const request = { onsuccess: null, onerror: null };
          setTimeout(() => { if (request.onsuccess) request.onsuccess(); }, 0);
          return request;
        },
        get: (key) => {
          const request = { onsuccess: null, onerror: null, result: map.get(key) };
          setTimeout(() => { if (request.onsuccess) request.onsuccess(); }, 0);
          return request;
        },
        getAll: () => {
          const request = { onsuccess: null, onerror: null, result: [...map.values()] };
          setTimeout(() => { if (request.onsuccess) request.onsuccess(); }, 0);
          return request;
        },
        delete: (key) => {
          map.delete(key);
          const request = { onsuccess: null, onerror: null };
          setTimeout(() => { if (request.onsuccess) request.onsuccess(); }, 0);
          return request;
        },
      };
      const transaction = { objectStore: () => store, onerror: null, oncomplete: null };
      if (options.fail) {
        setTimeout(() => { if (transaction.onerror) transaction.onerror(); }, 0);
      }
      return transaction;
    },
  };
  return { db, stores };
}

const PROJECT = {
  id: 'P_1',
  title: 'My film',
  storyboard: { scenes: [{ id: 'SC_1' }, { id: 'SC_2' }] },
  mappings: { c1: 'CHAR_001' },
};

await testAsync('a project can be saved and loaded', async () => {
  const { db } = fakeDb();
  const store = createProjectStore(db);
  await store.save(PROJECT);
  const back = await store.load('P_1');
  assert.equal(back.title, 'My film');
  assert.equal(back.storyboard.scenes.length, 2);
});

await testAsync('a project needs an id', async () => {
  const { db } = fakeDb();
  const store = createProjectStore(db);
  await assert.rejects(() => store.save({ title: 'no id' }), /needs an id/);
});

await testAsync('the bridge mappings are saved with the project', async () => {
  const { db } = fakeDb();
  const store = createProjectStore(db);
  await store.save(PROJECT);
  const back = await store.load('P_1');
  assert.deepEqual(back.mappings, { c1: 'CHAR_001' });
});

await testAsync('projects are listed newest first', async () => {
  const { db } = fakeDb();
  const store = createProjectStore(db);
  await store.save({ ...PROJECT, id: 'P_1', updatedAt: 1 });
  await store.save({ ...PROJECT, id: 'P_2', title: 'Second', updatedAt: 5000 });
  const list = await store.list();
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'P_2');
  assert.equal(list[0].scenes, 2);
});

await testAsync('a project can be renamed', async () => {
  const { db } = fakeDb();
  const store = createProjectStore(db);
  await store.save(PROJECT);
  await store.rename('P_1', 'New name');
  assert.equal((await store.load('P_1')).title, 'New name');
});

await testAsync('renaming a project that is not there is refused', async () => {
  const { db } = fakeDb();
  const store = createProjectStore(db);
  await assert.rejects(() => store.rename('P_404', 'x'), /not saved/);
});

await testAsync('a project can be duplicated with a new id', async () => {
  const { db } = fakeDb();
  const store = createProjectStore(db);
  await store.save(PROJECT);
  const copy = await store.duplicate('P_1');
  assert.notEqual(copy.id, 'P_1');
  assert.ok(/copy/.test(copy.title), copy.title);
  assert.equal((await store.list()).length, 2);
});

await testAsync('a project can be deleted', async () => {
  const { db } = fakeDb();
  const store = createProjectStore(db);
  await store.save(PROJECT);
  await store.remove('P_1');
  assert.equal(await store.load('P_1'), null);
});

await testAsync('characters live in their own store and survive a project save', async () => {
  const { db, stores } = fakeDb();
  const store = createProjectStore(db);
  await store.saveCharacters({ characters: [{ id: 'CHAR_001', name: 'Ravi' }] });
  await store.save(PROJECT);
  const characters = await store.loadCharacters();
  assert.equal(characters.characters[0].name, 'Ravi');
  assert.equal(stores.characters.size, 1);
});

await testAsync('a save error is reported, not swallowed', async () => {
  const { db } = fakeDb({ fail: true });
  const store = createProjectStore(db);
  await assert.rejects(() => store.save(PROJECT), /could not be saved/);
});

await testAsync('no database means a clear error, not a crash', async () => {
  const store = createProjectStore(null);
  assert.equal(store.available, false);
  await assert.rejects(() => store.save(PROJECT), /not available/);
});

test('an old record is migrated without losing data', () => {
  const old = { id: 'P_0', title: 'Old', storyboard: { scenes: [{ id: 'SC_1' }] } };
  const fresh = migrate(old);
  assert.equal(fresh.version, STORE_VERSION);
  assert.equal(fresh.storyboard.scenes.length, 1);
  assert.deepEqual(fresh.mappings, {});
});

test('migrating rubbish gives nothing, not a crash', () => {
  assert.equal(migrate(null), null);
  assert.equal(migrate('text'), null);
});

test('a broken record is skipped when listing', async () => {
  const { db, stores } = fakeDb();
  const store = createProjectStore(db);
  await store.save(PROJECT);
  stores.projects.set('bad', null);
  const list = await store.list();
  assert.equal(list.length, 1);
});

test('opening with no factory resolves null', async () => {
  assert.equal(await openProjectDb(null), null);
});

test('a debounce waits, then saves the last value once', async () => {
  const seen = [];
  const save = debounce((value) => seen.push(value), 60);
  save('a');
  save('b');
  save('c');
  assert.equal(seen.length, 0);
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.deepEqual(seen, ['c']);
});

test('a debounce can be flushed at once', () => {
  const seen = [];
  const save = debounce((value) => seen.push(value), 5000);
  save('x');
  save.flush();
  assert.deepEqual(seen, ['x']);
});

console.log('\n' + count + ' tests passed');
