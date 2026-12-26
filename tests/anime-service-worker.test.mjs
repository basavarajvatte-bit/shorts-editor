import assert from 'node:assert';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const list = sw.match(/const APP_FILES\s*=\s*\[([\s\S]*?)\];/)[1];
const files = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);

test('the precache list has no duplicate entries (addAll fails on duplicates)', () => {
  const seen = new Set();
  const dupes = [];
  for (const f of files) {
    if (seen.has(f)) dupes.push(f);
    seen.add(f);
  }
  assert.deepEqual(dupes, []);
});

test('every precached file exists on disk', () => {
  const missing = files.filter((f) => {
    const rel = f.startsWith('./') ? f.slice(2) : f;
    if (rel === '') return false;
    return !fs.existsSync(path.join(root, rel));
  });
  assert.deepEqual(missing, []);
});

test('the director page and its story modules are precached', () => {
  for (const f of ['./director.html', './js/anime/director/director-ui.js', './js/anime/director/story-understanding.js',
    './js/anime/director/story-director.js', './js/anime/dialogue/dialogue-engine.js', './js/anime/art/scene-export.js']) {
    assert.ok(files.includes(f), f);
  }
});

test('every page that can be opened offline registers the service worker', () => {
  for (const page of ['index.html', 'director.html', 'creator.html', 'convert.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.ok(html.includes('serviceWorker.register'), page);
  }
});
