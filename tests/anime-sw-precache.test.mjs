// tests/anime-sw-precache.test.mjs - the service worker's precache list and its
// upgrade behaviour (Anime Studio 2.0, Phase 1).
//
// The real sw.js is run in a small fake service-worker world (node:vm), so the
// install, activate and fetch handlers are tested as written, not copied.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const files = [...source.match(/const APP_FILES\s*=\s*\[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const version = source.match(/const CACHE_VERSION\s*=\s*'([^']+)'/)[1];
const appCache = 'shorts-editor-app-' + version;

// --- the import graph: every module a page loads must be precached ---------

function pageModules() {
  const pages = fs.readdirSync(root).filter((name) => name.endsWith('.html'));
  const queue = [];
  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    for (const match of html.matchAll(/src="(js\/[^"]+\.js)"/g)) queue.push(match[1]);
  }
  const seen = new Set();
  const importRe = /(?:from|import)\s*\(?\s*['"]([^'"]+\.js)['"]/g;
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    const full = path.join(root, file);
    if (!fs.existsSync(full)) continue;
    seen.add(file);
    for (const match of fs.readFileSync(full, 'utf8').matchAll(importRe)) {
      queue.push(path.posix.normalize(path.posix.join(path.posix.dirname(file), match[1])));
    }
  }
  return seen;
}

test('every module a page can load is precached', () => {
  const reachable = pageModules();
  const listed = new Set(files.map((f) => f.replace(/^\.\//, '')));
  const missing = [...reachable].filter((f) => !listed.has(f)).sort();
  assert.deepEqual(missing, []);
});

test('every precached path exists on disk', () => {
  const missing = files.filter((f) => f !== './' && !fs.existsSync(path.join(root, f.replace(/^\.\//, ''))));
  assert.deepEqual(missing, []);
});

test('the Phase 1 modules are precached', () => {
  for (const f of ['./js/anime/manifest.js', './js/anime/shot-spec.js', './js/anime/shot-graph.js']) {
    assert.ok(files.includes(f), f);
  }
});

test('the cache version was bumped past v136 and has the vN shape', () => {
  assert.match(version, /^v\d+$/);
  assert.ok(Number(version.slice(1)) > 136, version);
  assert.equal(appCache, 'shorts-editor-app-' + version);
});

// --- run the real sw.js in a fake service-worker world ----------------------

function loadWorker({ cacheNames = [], fetchImpl = null } = {}) {
  const listeners = {};
  const state = { added: [], deleted: [], put: [], claimed: false, fetched: [] };
  const store = new Map();
  const caches = {
    open: async () => ({
      addAll: async (list) => { state.added.push(...list); },
      put: async (request) => { state.put.push(request); },
    }),
    keys: async () => cacheNames.slice(),
    delete: async (name) => { state.deleted.push(name); return true; },
    match: async (request) => store.get(typeof request === 'string' ? request : request.url),
  };
  const sandbox = {
    self: {
      addEventListener: (type, fn) => { listeners[type] = fn; },
      skipWaiting: async () => {},
      clients: { claim: async () => { state.claimed = true; } },
      location: { origin: 'https://example.test' },
    },
    caches,
    URL,
    Response: { error: () => ({ error: true }) },
    fetch: fetchImpl || (async (request) => { state.fetched.push(request.url); throw new Error('offline'); }),
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  return { listeners, state, store };
}

test('install precaches every APP_FILES entry', async () => {
  const { listeners, state } = loadWorker();
  const waits = [];
  listeners.install({ waitUntil: (promise) => waits.push(promise) });
  await Promise.all(waits);
  assert.deepEqual(state.added, files);
});

test('activate deletes old app caches and the very old names, and keeps the current and vendor caches', async () => {
  const names = ['shorts-editor-app-v135', appCache, 'shorts-editor-vendor-v1', 'shorts-editor-v7', 'shorts-editor-v6', 'unrelated-cache'];
  const { listeners, state } = loadWorker({ cacheNames: names });
  const waits = [];
  listeners.activate({ waitUntil: (promise) => waits.push(promise) });
  await Promise.all(waits);
  assert.deepEqual(state.deleted.sort(), ['shorts-editor-app-v135', 'shorts-editor-v6', 'shorts-editor-v7']);
  assert.equal(state.claimed, true);
});

test('activate never deletes the vendor cache or the current app cache', async () => {
  const { listeners, state } = loadWorker({ cacheNames: [appCache, 'shorts-editor-vendor-v1'] });
  const waits = [];
  listeners.activate({ waitUntil: (promise) => waits.push(promise) });
  await Promise.all(waits);
  assert.deepEqual(state.deleted, []);
});

test('offline: a failed request falls back to the cached file, then to the cached index page', async () => {
  const { listeners, store } = loadWorker();
  store.set('./index.html', { ok: true, body: 'index' });
  const request = { method: 'GET', url: 'https://example.test/js/anime/manifest.js' };
  let response;
  listeners.fetch({ request, respondWith: (promise) => { response = promise; } });
  const result = await response;
  assert.equal(result.body, 'index');

  store.set(request.url, { ok: true, body: 'manifest' });
  listeners.fetch({ request, respondWith: (promise) => { response = promise; } });
  assert.equal((await response).body, 'manifest');
});

test('online: a successful request is answered and saved into the app cache', async () => {
  const fetched = [];
  const { listeners, state } = loadWorker({
    fetchImpl: async (request) => { fetched.push(request.url); return { ok: true, body: 'fresh', clone: () => ({ ok: true, body: 'copy' }) }; },
  });
  const request = { method: 'GET', url: 'https://example.test/js/anime/manifest.js' };
  let response;
  listeners.fetch({ request, respondWith: (promise) => { response = promise; } });
  const result = await response;
  assert.equal(result.body, 'fresh');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(state.put.length, 1);
});

test('a request to another origin is left alone', () => {
  const { listeners } = loadWorker();
  let called = false;
  listeners.fetch({
    request: { method: 'GET', url: 'https://other.example/x.js' },
    respondWith: () => { called = true; },
  });
  assert.equal(called, false);
});
