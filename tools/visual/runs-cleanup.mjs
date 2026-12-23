// tools/visual/runs-cleanup.mjs - five consecutive RUNs through the real executor.
// Dev-only: needs puppeteer-core. Not part of `node tests/*`.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const URL_BASE = process.env.ANIME_URL || 'http://127.0.0.1:8899/shorts-editor/executor.html';

let failures = 0;
const check = (name, ok, detail) => {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : ' :: ' + JSON.stringify(detail)));
  if (!ok) failures++;
};

const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
  protocolTimeout: 120000,
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.setViewport({ width: 400, height: 760 });
await page.goto(URL_BASE + '?v=' + Date.now(), { waitUntil: 'networkidle0' });

const state = () => page.evaluate(() => {
  const video = document.getElementById('player');
  return {
    canvases: document.querySelectorAll('canvas').length,
    videos: document.querySelectorAll('video').length,
    src: video.src,
    enabled: !document.getElementById('download').disabled,
    status: document.getElementById('status').textContent.slice(0, 40),
  };
});

const before = await state();
check('one canvas and one video before any run', before.canvases === 1 && before.videos === 1, before);

let previousSrc = '';
for (let run = 1; run <= 5; run++) {
  await page.click('#run');
  await new Promise((r) => setTimeout(r, 14000));
  const now = await state();
  check('run ' + run + ' finished and enabled download', now.enabled, now.status);
  check('run ' + run + ' replaced the video, not reused it', now.src !== previousSrc && now.src.startsWith('blob:'), now.src.slice(0, 24));
  check('run ' + run + ' kept exactly one canvas and one video', now.canvases === 1 && now.videos === 1, { canvases: now.canvases, videos: now.videos });
  previousSrc = now.src;
}

// A failed run must not leave a stale downloadable video behind.
await page.evaluate(() => { document.getElementById('code').value = '{ not json'; });
await page.click('#run');
await new Promise((r) => setTimeout(r, 1200));
const failed = await page.evaluate(() => ({
  status: document.getElementById('status').textContent,
  isError: document.getElementById('status').className === 'error',
}));
check('invalid code shows a readable error', failed.isError && /valid JSON/i.test(failed.status), failed.status.slice(0, 60));
check('no page errors across five runs', errors.length === 0, errors.slice(0, 2));

await browser.close();
console.log(failures === 0 ? 'CLEANUP PASS' : 'CLEANUP FAIL ' + failures);
process.exit(failures === 0 ? 0 : 1);
