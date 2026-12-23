// tools/visual/record-e2e.mjs - records a real production through the executor,
// downloads the file, decodes it with ffmpeg and checks the characters travel.
// Dev-only: needs puppeteer-core and ffmpeg. Not part of `node tests/*`.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const URL_BASE = process.env.ANIME_URL || 'http://127.0.0.1:8899/shorts-editor/executor.html';
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'anime-e2e-'));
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
const client = await page.createCDPSession();
await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT });

// RUN without touching the preview first.
await page.click('#run');
await new Promise((r) => setTimeout(r, 18000));
const ready = await page.evaluate(() => !document.getElementById('download').disabled);
check('recording finished and download enabled', ready);
if (!ready) { console.log('errors:', JSON.stringify(errors)); await browser.close(); process.exit(1); }

await page.click('#download');
await new Promise((r) => setTimeout(r, 3000));
const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.webm'));
check('a webm file was downloaded', files.length === 1, files);
if (!files.length) { await browser.close(); process.exit(1); }
const file = path.join(OUT, files[0]);
const size = fs.statSync(file).size;
check('the file is not empty', size > 10000, size);

// Decode real frames with ffmpeg and measure the two characters.
const centroid = (png, kind) => {
  const out = execFileSync('python3', ['-c', `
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
`, png, kind]).toString().trim();
  return Number(out);
};

const at = (t, label) => {
  const png = path.join(OUT, label + '.png');
  execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `select='gte(t,${t})'`, '-frames:v', '1', png]);
  return { gabbar: centroid(png, 'dark'), veeru: centroid(png, 'red'), png };
};

const a = at(3.1, 'f31');
const b = at(4.5, 'f45');
const c = at(5.9, 'f59');
console.log('positions:', JSON.stringify({ a, b, c }));
check('both characters are visible at 3.1s', a.gabbar > 0 && a.veeru > 0, a);
check('gabbar moves right', c.gabbar > a.gabbar + 40, [a.gabbar, c.gabbar]);
check('veeru moves left', c.veeru < a.veeru - 40, [a.veeru, c.veeru]);
check('movement is gradual, not a jump', Math.abs(b.gabbar - a.gabbar) < 250 && Math.abs(c.gabbar - b.gabbar) < 250);
check('no page errors', errors.length === 0, errors.slice(0, 2));

await browser.close();
console.log(failures === 0 ? 'E2E PASS' : 'E2E FAIL ' + failures);
process.exit(failures === 0 ? 0 : 1);
