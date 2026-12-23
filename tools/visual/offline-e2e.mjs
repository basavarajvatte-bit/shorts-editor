// tools/visual/offline-e2e.mjs - real service worker install, cache contents,
// and an offline reload of the executor. Dev-only: needs puppeteer-core.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const BASE = process.env.ANIME_URL || 'http://127.0.0.1:8899/shorts-editor/';
let failures = 0;
const check = (n, ok, d) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (d === undefined ? '' : ' :: ' + JSON.stringify(d))); if (!ok) failures++; };

const browser = await puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH, protocolTimeout: 120000, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 400, height: 760 });

// 1. fresh online load, let the worker install
await page.goto(BASE + 'executor.html', { waitUntil: 'networkidle0' });
await page.evaluate(() => Promise.race([
  navigator.serviceWorker.ready,
  new Promise((r) => setTimeout(r, 8000)),
]));
const info = await page.evaluate(async () => {
  const names = await caches.keys();
  const cached = [];
  for (const name of names) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) cached.push(request.url.split('/').pop());
  }
  return { names, cached };
});
check('a cache was installed', info.names.length > 0, info.names);
check('executor.js is cached', info.cached.includes('executor.js'), info.cached.filter((f) => f.includes('executor')));
check('the renderer is cached', info.cached.includes('main.js') && info.cached.includes('production-bridge.js'));
check('only one cache is active', info.names.length === 1, info.names);

// 2. go offline and reload the app shell
await page.setOfflineMode(true);
await page.reload({ waitUntil: 'domcontentloaded' });
const offline = await page.evaluate(() => ({
  hasTextarea: !!document.getElementById('code'),
  hasRun: !!document.getElementById('run'),
  hasDownload: !!document.getElementById('download'),
  hasPlayer: !!document.getElementById('player'),
}));
check('offline reload keeps all four elements', offline.hasTextarea && offline.hasRun && offline.hasDownload && offline.hasPlayer, offline);

// 3. run a plan while offline
const ran = await page.evaluate(async () => {
  const parsed = window.executor && window.executor.parse(document.getElementById('code').value);
  if (!parsed || !parsed.ok) return { ok: false, errors: parsed ? parsed.errors : ['no executor hook'] };
  const canvas = window.executor.canvas;
  window.executor.drawFrame(parsed.plan, 4.5);
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let painted = 0;
  for (let i = 0; i < data.length; i += 4 * 101) if (data[i] + data[i + 1] + data[i + 2] > 60) painted++;
  return { ok: true, painted, duration: parsed.duration };
});
check('the plan validates offline', ran.ok, ran.errors);
check('the renderer paints frames offline', ran.ok && ran.painted > 500, ran);

await page.setOfflineMode(false);
await browser.close();
console.log(failures === 0 ? 'OFFLINE PASS' : 'OFFLINE FAIL ' + failures);
process.exit(failures === 0 ? 0 : 1);
