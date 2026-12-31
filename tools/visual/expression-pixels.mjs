// tools/visual/expression-pixels.mjs - the pixel check behind the capability
// table in js/anime/character-expressions.js.
// Dev-only: needs puppeteer-core and a local server (see production-e2e.mjs).
//
// It draws the same shot twice in the real plan renderer, once with the
// expression (or action) and once without, and counts the pixels that changed.
// A count of 0 means the value is accepted by the schema but nothing is drawn.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const BASE = process.env.ANIME_URL || 'http://127.0.0.1:8899/shorts-editor/';

const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.goto(BASE + 'index.html', { waitUntil: 'networkidle2' });
await page.waitForFunction(() => !!window.executor, { timeout: 30000 });

const result = await page.evaluate(async () => {
  const main = await import('./js/anime/main.js');
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const plan = (expression, action) => ({
    version: 1,
    characters: [{ id: 'CHAR_GABBAR', name: 'Jai', hair: 'black', outfit: 'blue kurta', skin: 'tan', eye: 'brown' }],
    scenes: [{ id: 'S1', background: 'village', shots: [{ id: 'S1A', shot: 'medium', duration: 1, characters: [{ characterId: 'CHAR_GABBAR', action, expression, start: 0, duration: 1 }] }] }],
  });
  const grab = (expression, action) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const r = main.renderPlanFrame(plan(expression, action), 0.5, ctx);
    return { ok: r.ok, data: new Uint8ClampedArray(ctx.getImageData(0, 0, canvas.width, canvas.height).data) };
  };
  const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n += 1; return n; };
  const base = grab('neutral', 'idle');
  const expressions = {};
  for (const e of ['neutral', 'happy', 'sad', 'angry', 'surprised', 'worried', 'laugh', 'crying']) {
    const r = grab(e, 'idle');
    expressions[e] = r.ok ? diff(base.data, r.data) : 'INVALID';
  }
  const poses = {};
  for (const a of ['idle', 'walk', 'run', 'sit', 'turn', 'look_left', 'look_right', 'gesture', 'talk', 'stand_up']) {
    const r = grab('neutral', a);
    poses[a] = r.ok ? diff(base.data, r.data) : 'INVALID';
  }
  return { expressions, poses };
});
console.log(JSON.stringify(result, null, 2));
await browser.close();
