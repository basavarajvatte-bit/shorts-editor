// tools/visual/parity-e2e.mjs - same run: preview canvas vs decoded video frames.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const URL_BASE = process.env.ANIME_URL || 'http://127.0.0.1:8899/shorts-editor/executor.html';
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'anime-parity-'));
const TIMES = [3.1, 4.5, 5.9];
const TOLERANCE = 40; // px, covers encoder blur and centroid jitter
let failures = 0;
const check = (n, ok, d) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (d === undefined ? '' : ' :: ' + JSON.stringify(d))); if (!ok) failures++; };

const browser = await puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH, protocolTimeout: 120000, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 400, height: 760 });
await page.goto(URL_BASE + '?v=' + Date.now(), { waitUntil: 'networkidle0' });
const client = await page.createCDPSession();
await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT });

// Preview frames from the same page and the same plan, drawn at the same times.
const plan = await page.evaluate(() => document.getElementById('code').value);
const preview = await page.evaluate((text, times) => {
  const parsed = window.executor.parse(text);
  if (!parsed.ok) return { error: parsed.errors };
  const canvas = window.executor.canvas;
  return { frames: times.map((t) => { window.executor.drawFrame(parsed.plan, t); return canvas.toDataURL('image/png'); }) };
}, plan, TIMES);
if (preview.error) { console.log('ERROR', JSON.stringify(preview.error)); process.exit(1); }

await page.click('#run');
await new Promise((r) => setTimeout(r, 18000));
await page.click('#download');
await new Promise((r) => setTimeout(r, 3000));
const file = path.join(OUT, fs.readdirSync(OUT).find((f) => f.endsWith('.webm')));

const centroid = (png, kind) => Number(execFileSync('python3', ['-c', `
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); w,h = im.size; px = im.load()
sx=n=0
for y in range(0,h,2):
    for x in range(0,w,2):
        r,g,b = px[x,y]
        hit = (r>130 and g<90 and b<90) if sys.argv[2]=='red' else (r<60 and g<55 and b<70 and r+g+b>30)
        if hit: sx+=x; n+=1
print(round(sx/n) if n else -1)
`, png, kind]).toString().trim());

let worst = 0;
for (let i = 0; i < TIMES.length; i++) {
  const pv = path.join(OUT, 'pv-' + TIMES[i] + '.png');
  fs.writeFileSync(pv, Buffer.from(preview.frames[i].split(',')[1], 'base64'));
  const vf = path.join(OUT, 'vf-' + TIMES[i] + '.png');
  execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `select='gte(t,${TIMES[i]})'`, '-frames:v', '1', vf]);
  for (const kind of ['dark', 'red']) {
    const a = centroid(pv, kind);
    const b = centroid(vf, kind);
    const diff = Math.abs(a - b);
    worst = Math.max(worst, diff);
    check(`t=${TIMES[i]}s ${kind === 'dark' ? 'gabbar' : 'veeru'} preview vs video`, a > 0 && b > 0 && diff <= TOLERANCE, { preview: a, video: b, diff });
  }
}
check('worst difference within tolerance', worst <= TOLERANCE, { worst, tolerance: TOLERANCE });
await browser.close();
console.log(failures === 0 ? 'PARITY PASS' : 'PARITY FAIL ' + failures);
process.exit(failures === 0 ? 0 : 1);
