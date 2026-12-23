// Renders the real anime page in headless Chromium, writes PNGs to docs/visual
// and prints pixel measurements. Dev-only tool: it needs puppeteer-core, which
// is not a runtime dependency and is never precached.
// Usage: node tools/visual/render.mjs   (with a static server on ANIME_URL)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const OUT = path.resolve('docs/visual');
const BASE = process.env.ANIME_URL || 'http://127.0.0.1:8899/shorts-editor/anime.html';

const avg = (d, w, x0, y0, x1, y1) => {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = Math.max(0, y0); y < y1; y++) for (let x = Math.max(0, x0); x < x1; x++) {
    const i = (y * w + x) * 4;
    if (d[i + 3] < 10) continue;
    r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
  }
  return n ? { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n), n } : null;
};

// The "?" marker uses #f0c000, which nothing else on the stage uses.
const findMarker = (d, w, h) => {
  let sx = 0, sy = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (Math.abs(d[i] - 240) < 26 && Math.abs(d[i + 1] - 192) < 26 && d[i + 2] < 70) { sx += x; sy += y; n++; }
  }
  return n ? { x: Math.round(sx / n), y: Math.round(sy / n), n } : null;
};

// Skin is the lightest warm blob; use it to find the head band of each character.
const headBand = (d, w, cx, top, bottom) => {
  let sum = 0, n = 0;
  for (let y = top; y < bottom; y++) for (let x = cx - 60; x < cx + 60; x++) {
    if (x < 0 || x >= w) continue;
    const i = (y * w + x) * 4;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (r > 120 && r - b > 25 && g > 70) { sum += y; n++; }
  }
  return n ? { y: Math.round(sum / n), n } : null;
};

const run = async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
    protocolTimeout: 90000,
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.setViewport({ width: 400, height: 760, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 1800));

  const result = await page.evaluate(async () => {
    const avg = (d, w, x0, y0, x1, y1) => {
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = Math.max(0, y0); y < y1; y++) for (let x = Math.max(0, x0); x < x1; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] < 10) continue;
        r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
      }
      return n ? { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n), n } : null;
    };
    const findMarker = (d, w, h) => {
      let sx = 0, sy = 0, n = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (Math.abs(d[i] - 240) < 26 && Math.abs(d[i + 1] - 192) < 26 && d[i + 2] < 70) { sx += x; sy += y; n++; }
      }
      return n ? { x: Math.round(sx / n), y: Math.round(sy / n), n } : null;
    };
    const headBand = (d, w, cx, top, bottom) => {
      let sum = 0, n = 0;
      for (let y = top; y < bottom; y++) for (let x = cx - 60; x < cx + 60; x++) {
        if (x < 0 || x >= w) continue;
        const i = (y * w + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (r > 120 && r - b > 25 && g > 70) { sum += y; n++; }
      }
      return n ? { y: Math.round(sum / n), n } : null;
    };
    const cases = [
      { name: 'word-design-black-blue', name2: 'Jai', words: 'HAIR: black\nCLOTHING: blue kurta' },
      { name: 'word-design-red-green', name2: 'Birbal', words: 'HAIR: red\nCLOTHING: green kurta' },
      { name: 'missing-design-standing', name2: 'Kaalia', words: '' },
      { name: 'missing-design-sitting', name2: 'Kaalia', words: '', pose: 'sitting' },
      { name: 'missing-design-walk', name2: 'Kaalia', words: '', pose: 'walking', time: 0.4 },
      { name: 'saved-design', name2: 'Gabbar', words: '' },
    ];
    const canvas = document.getElementById('stage');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const W = canvas.width, H = canvas.height;
    const out = { cases: {}, counts: {} };
    const sel = document.getElementById('animPose');

    const shot = (name, words, pose, time) => {
      window.__anime.clearBodyBlend();
      window.__anime.setTime(time || 0);
      sel.value = pose || 'standing_neutral';
      window.__anime.setExpression('neutral');
      const d = ctx.getImageData(0, 0, W, H).data;
      const f = window.__anime.frame();
      return { name, words, png: canvas.toDataURL('image/png'), data: d, drawn: f.drawn.map((p) => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), scale: p.scale })) };
    };

    for (const c of cases) {
      window.__anime.clearBodyBlend();
      window.__anime.registry.update('CHAR_GABBAR', { aliases: ['Gabbar'] });
      // rebuild the cast for each case: Gabbar plus one described character
      const list = window.__anime.registry.list();
      for (const ch of list) if (ch.id !== 'CHAR_GABBAR') window.__anime.registry.remove(ch.id);
      if (c.name2 !== 'Gabbar') {
        document.getElementById('characterText').value = 'NAME: ' + c.name2 + (c.words ? '\n' + c.words : '');
        document.getElementById('addCharacterBtn').click();
      }
      document.getElementById('simpleStory').value = c.name2 === 'Gabbar'
        ? 'Gabbar stands on a rocky mountain at evening.'
        : 'Gabbar stands on a rocky mountain at evening. ' + c.name2 + ' approaches him.';
      window.__anime.setTime(1);
      await window.__anime.createAnime();
      const one = shot(c.name, c.words, c.pose, c.time);
      const target = one.drawn.find((p) => p.id !== 'CHAR_GABBAR') || one.drawn[0];
      const s = target.scale || 1;
      const hair = avg(one.data, W, target.x - 40 * s, Math.round(target.y - 190 * s), target.x + 40 * s, Math.round(target.y - 155 * s));
      const cloth = avg(one.data, W, target.x - 45 * s, Math.round(target.y - 120 * s), target.x + 45 * s, Math.round(target.y - 70 * s));
      const marker = findMarker(one.data, W, H);
      const head = headBand(one.data, W, target.x, Math.round(target.y - 200 * s), Math.round(target.y - 120 * s));
      out.cases[c.name] = {
        hair, cloth, marker, head, drawn: one.drawn.length,
        markerDx: marker && head ? marker.x - target.x : null,
        markerAboveHead: marker && head ? head.y - marker.y : null,
      };
      out.cases[c.name].png = one.png;
    }

    // composition counts
    for (const count of [1, 2, 3, 4, 5, 6]) {
      const names = ['Jai', 'Birbal', 'Kaalia', 'Sambha', 'Dharam'];
      const list = window.__anime.registry.list();
      for (const ch of list) if (ch.id !== 'CHAR_GABBAR') window.__anime.registry.remove(ch.id);
      let story = 'Gabbar stands on a rocky mountain at evening.';
      for (let i = 0; i < count - 1; i++) {
        document.getElementById('characterText').value = 'NAME: ' + names[i] + '\nHAIR: ' + ['black', 'red', 'green', 'blue', 'brown'][i] + '\nCLOTHING: ' + ['white', 'yellow', 'orange', 'purple', 'grey'][i] + ' kurta';
        document.getElementById('addCharacterBtn').click();
        story += ' ' + names[i] + ' approaches him.';
      }
      document.getElementById('simpleStory').value = story;
      window.__anime.setTime(1);
      await window.__anime.createAnime();
      const s = shot('composition-' + count);
      const d = s.data;
      // bounding box of everything that is not background
      let minX = W, maxX = 0, minY = H, maxY = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const sky = b > 170 && g > 180;
        const hill = Math.abs(r - g) < 40 && b > 90 && b < 190;
        if (!sky && !hill) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
      out.counts[count] = { drawn: s.drawn.length, box: [minX, maxX, minY, maxY], png: s.png };
    }
    return out;
  });

  for (const [name, info] of Object.entries(result.cases)) {
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(info.png.split(',')[1], 'base64'));
    delete info.png;
  }
  for (const [count, info] of Object.entries(result.counts)) {
    fs.writeFileSync(path.join(OUT, 'composition-' + count + '.png'), Buffer.from(info.png.split(',')[1], 'base64'));
    delete info.png;
  }
  fs.writeFileSync(path.join(OUT, 'measurements.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
  await browser.close();
};

run().catch((e) => { console.log('CRASH', e.message); process.exit(1); });
