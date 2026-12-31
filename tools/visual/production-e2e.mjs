// tools/visual/production-e2e.mjs - Anime Studio 2.0 Phase 2 browser check.
// Dev-only: needs puppeteer-core. Start the site on a local server first, e.g.
//   python3 -m http.server 8899   (from the folder that holds shorts-editor/)
//   ANIME_URL=http://127.0.0.1:8899/shorts-editor/ node tools/visual/production-e2e.mjs
//
// What it proves, in a real browser:
//   1. a JSON plan runs through the production layer and writes its manifest,
//      shot spec, shot graph, assets and checkpoint into IndexedDB;
//   2. a run stopped in the middle keeps the finished shots;
//   3. after a page reload the unfinished production is found and resumed;
//   4. the finished video is a WebM file of the whole timeline.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const BASE = process.env.ANIME_URL || 'http://127.0.0.1:8899/shorts-editor/';
let failures = 0;
const check = (name, ok, detail) => {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : ' :: ' + JSON.stringify(detail)));
  if (!ok) failures += 1;
};

const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
  protocolTimeout: 180000,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(String(error)));

await page.goto(BASE + 'index.html', { waitUntil: 'networkidle2' });
await page.waitForFunction(() => !!window.executor, { timeout: 30000 });

const demoPlanText = await page.evaluate(async () => {
  const { demoPlan } = await import('./js/anime/production-bridge.js');
  return JSON.stringify(demoPlan());
});
const longPlanText = await page.evaluate(async () => {
  const { demoPlan } = await import('./js/anime/production-bridge.js');
  const p = demoPlan();
  const scenes = [];
  let clock = 0;
  for (let k = 0; k < 3; k += 1) {
    for (const scene of p.scenes) {
      const duration = scene.shots.reduce((sum, shot) => sum + shot.duration, 0);
      scenes.push({ ...scene, id: scene.id + '_' + k, start: clock, shots: scene.shots.map((shot) => ({ ...shot, id: shot.id + '_' + k })) });
      clock += duration;
    }
  }
  return JSON.stringify({ ...p, scenes });
});

const runPlan = (text) => page.evaluate((value) => {
  document.getElementById('code').value = value;
  document.getElementById('run').click();
}, text);
const waitDone = (timeout) => page.waitForFunction(() => {
  const r = window.executor.productionReport();
  return r && r.executionStatus === 'done' && r.completedShots === r.shotCount
    && document.getElementById('status').textContent.startsWith('Ready.');
}, { timeout, polling: 50 });
const report = () => page.evaluate(() => window.executor.productionReport());

// 1. a normal run of the legacy demo plan
await runPlan(demoPlanText);
await waitDone(120000);
const first = await report();
const video = await page.evaluate(async () => {
  const blob = await fetch(document.getElementById('player').src).then((r) => r.blob());
  const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  return { size: blob.size, type: blob.type, head: Array.from(head).map((b) => b.toString(16).padStart(2, '0')).join('') };
});
check('the demo plan runs to the end', first.executionStatus === 'done' && first.completedShots === first.shotCount, { completed: first.completedShots, shots: first.shotCount });
check('every shot was ready in the graph', first.readyShots === first.shotCount && first.blockedShots === 0);
check('the export is a WebM file', video.type === 'video/webm' && video.head === '1a45dfa3', video);

const db = await page.evaluate(async () => {
  const open = () => new Promise((resolve, reject) => { const r = indexedDB.open('anime-studio'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const database = await open();
  const read = (store) => new Promise((resolve) => { const tx = database.transaction(store, 'readonly'); const req = tx.objectStore(store).getAll(); req.onsuccess = () => resolve(req.result); });
  const out = {
    version: database.version,
    stores: Array.from(database.objectStoreNames).sort(),
    manifests: (await read('manifests')).length,
    graphs: (await read('shotGraphs')).length,
    specs: (await read('shotSpecs')).length,
    assets: (await read('assets')).length,
    checkpoints: (await read('checkpoints')).length,
    chunksLeft: (await read('renderChunks')).length,
  };
  database.close();
  return out;
});
check('the database is version 4 with the production and character stores', db.version === 4
  && ['manifests', 'shotSpecs', 'shotGraphs', 'assets', 'checkpoints', 'renderChunks', 'characterProfiles', 'characterImages'].every((s) => db.stores.includes(s)), db.stores);
check('manifest, spec, graph, assets and checkpoint are saved', db.manifests === 1 && db.graphs === 1 && db.specs === 1 && db.assets === 1 && db.checkpoints === 1, db);
check('the chunks are cleared after a finished production', db.chunksLeft === 0);

// 2. interrupt a longer plan
await runPlan(longPlanText);
await page.waitForFunction(() => {
  const r = window.executor.productionReport();
  return r && r.completedShots >= 2 && r.executionStatus === 'running';
}, { timeout: 60000, polling: 20 });
await page.evaluate(() => document.getElementById('stop').click());
await page.waitForFunction(() => window.executor.productionReport().executionStatus === 'interrupted', { timeout: 60000, polling: 50 });
const stopped = await report();
const saved = await page.evaluate(async () => {
  const database = await new Promise((resolve, reject) => { const r = indexedDB.open('anime-studio'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const read = (store) => new Promise((resolve) => { const tx = database.transaction(store, 'readonly'); const req = tx.objectStore(store).getAll(); req.onsuccess = () => resolve(req.result); });
  const chunks = await read('renderChunks');
  database.close();
  return { shots: chunks.map((c) => c.shotId), chunkCounts: chunks.map((c) => c.chunks.length) };
});
check('a stopped production keeps the shots that finished', stopped.completedShots >= 2 && stopped.checkpoint.nextShotId, { completed: stopped.completedShots, next: stopped.checkpoint.nextShotId });
check('the finished shots have saved chunks', saved.shots.length === stopped.completedShots && saved.chunkCounts.every((n) => n > 0), saved);

// 3. reload, the unfinished production is found, then resumed
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => !!window.executor, { timeout: 30000 });
await new Promise((resolve) => setTimeout(resolve, 800));
const afterReload = await page.evaluate(() => document.getElementById('status').textContent);
check('after a reload the page says which shot is next', /Unfinished production/.test(afterReload), afterReload);

await runPlan(longPlanText);
await waitDone(180000);
const resumed = await report();
const lastRun = await page.evaluate(() => window.executor.lastRun());
const finalVideo = await page.evaluate(async () => {
  const blob = await fetch(document.getElementById('player').src).then((r) => r.blob());
  const buffer = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < buffer.length; i += 0x8000) binary += String.fromCharCode.apply(null, buffer.subarray(i, i + 0x8000));
  return { size: blob.size, base64: btoa(binary) };
});
if (process.env.PHASE2_VIDEO_OUT) fs.writeFileSync(process.env.PHASE2_VIDEO_OUT, Buffer.from(finalVideo.base64, 'base64'));
check('the resumed production finishes every shot', resumed.executionStatus === 'done' && resumed.completedShots === resumed.shotCount, { completed: resumed.completedShots, shots: resumed.shotCount });
check('the saved chunks were put back instead of re-rendering those shots', lastRun && lastRun.restored && lastRun.restored.shots.length === saved.shots.length && lastRun.restored.chunks > 0, lastRun && lastRun.restored);
check('no page error', pageErrors.length === 0, pageErrors);

await browser.close();
console.log(failures ? failures + ' check(s) failed' : 'all checks passed');
process.exit(failures ? 1 : 0);
