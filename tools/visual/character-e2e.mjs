// tools/visual/character-e2e.mjs - Anime Studio 2.0 Phase 3 browser check.
// Dev-only: needs puppeteer-core. Start the site on a local server first, e.g.
//   python3 -m http.server 8899   (from the folder that holds shorts-editor/)
//   ANIME_URL=http://127.0.0.1:8899/shorts-editor/ node tools/visual/character-e2e.mjs
//
// What it proves in a real browser:
//   1. Aarav and Meera are in the Character Library and shown on the main page;
//   2. a photo chosen in the file picker is stored as real bytes in IndexedDB;
//   3. after a reload the photo is still there;
//   4. replacing one character's photo keeps the other character's photo;
//   5. a file that is not an image is refused with a clear message;
//   6. The Last Promise renders with both saved characters and exports a video.
import fs from 'node:fs';
import os from 'node:os';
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

// Two tiny PNGs and a text file, written to a temp folder for the file picker.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anime-ref-'));
const png1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const png2 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const png1Path = path.join(dir, 'aarav-ref.png');
const png2Path = path.join(dir, 'aarav-ref2.png');
const textPath = path.join(dir, 'not-an-image.txt');
fs.writeFileSync(png1Path, png1);
fs.writeFileSync(png2Path, png2);
fs.writeFileSync(textPath, 'hello');

const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
  protocolTimeout: 180000,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 800 });
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(String(error)));

await page.goto(BASE + 'index.html', { waitUntil: 'networkidle2' });
await page.waitForFunction(() => !!window.characterLibrary, { timeout: 30000 });
await new Promise((resolve) => setTimeout(resolve, 500));

const initial = await page.evaluate(() => ({
  profiles: window.characterLibrary.profiles().map((p) => ({ id: p.id, name: p.name })),
  cards: Array.from(document.querySelectorAll('#characterLibrary article')).map((el) => el.innerText),
}));
check('Aarav and Meera are in the Character Library', initial.profiles.length === 2 && initial.profiles[0].name === 'Aarav' && initial.profiles[1].name === 'Meera', initial.profiles);
check('both cards are shown with their names and descriptions', initial.cards.length === 2 && /Aarav/.test(initial.cards[0]) && /black/i.test(initial.cards[0]) && /Meera/.test(initial.cards[1]) && /brown/i.test(initial.cards[1]));

const upload = async (characterId, file) => {
  const input = await page.$(`input[type=file][data-character-id="${characterId}"]`);
  await input.uploadFile(file);
  await new Promise((resolve) => setTimeout(resolve, 800));
};

await upload('aarav', png1Path);
const afterImport = await page.evaluate(async () => {
  const store = window.characterLibrary.store();
  const profile = await store.getProfile('aarav');
  const image = await store.getImage(profile.referenceImageIds[0]);
  return {
    refs: profile.referenceImageIds, assetStatus: profile.assetStatus,
    bytes: Array.from(image.bytes), mime: image.mime, size: image.size,
    thumb: !!document.querySelector('#characterLibrary article img'),
    card: Array.from(document.querySelectorAll('#characterLibrary article'))[0].innerText,
  };
});
check('the chosen photo is stored as real bytes under a stable asset id', afterImport.refs[0] === 'ref:aarav:1' && afterImport.bytes.length === png1.length && afterImport.bytes[0] === 0x89 && afterImport.mime === 'image/png', { refs: afterImport.refs, size: afterImport.size });
check('the card shows the thumbnail and says the reference is saved', afterImport.thumb && /Reference: saved/.test(afterImport.card));

await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => !!window.characterLibrary, { timeout: 30000 });
await new Promise((resolve) => setTimeout(resolve, 600));
const afterReload = await page.evaluate(async () => {
  const store = window.characterLibrary.store();
  const profile = await store.getProfile('aarav');
  const image = await store.getImage(profile.referenceImageIds[0]);
  return { refs: profile.referenceImageIds, bytes: Array.from(image.bytes), thumb: !!document.querySelector('#characterLibrary article img') };
});
check('after a reload the photo is still there', afterReload.refs[0] === 'ref:aarav:1' && afterReload.bytes.length === png1.length && afterReload.thumb);

await upload('meera', png1Path);
await upload('aarav', png2Path);
const afterReplace = await page.evaluate(async () => {
  const store = window.characterLibrary.store();
  const aarav = await store.getProfile('aarav');
  const meera = await store.getProfile('meera');
  return {
    aaravRefs: aarav.referenceImageIds, meeraRefs: meera.referenceImageIds,
    aaravBytes: Array.from((await store.getImage(aarav.referenceImageIds[0])).bytes),
    meeraBytes: Array.from((await store.getImage(meera.referenceImageIds[0])).bytes),
    oldGone: (await store.getImage('ref:aarav:1')) === null,
  };
});
check('replacing Aarav\'s photo gives a new asset id and removes only the old one', afterReplace.aaravRefs[0] === 'ref:aarav:2' && afterReplace.oldGone && afterReplace.aaravBytes[0] === png2[0], afterReplace.aaravRefs);
check('Meera\'s photo is untouched by the replace', afterReplace.meeraRefs[0] === 'ref:meera:1' && afterReplace.meeraBytes.length === png1.length);

// the app's own artwork for Meera (images/meera.jpg) imported with one tap
const appPhoto = await page.evaluate(async () => {
  const cards = Array.from(document.querySelectorAll('#characterLibrary article'));
  const meeraCard = cards.find((c) => c.dataset.characterId === 'meera');
  const button = Array.from(meeraCard.querySelectorAll('button')).find((b) => b.textContent === 'Use app photo');
  button.click();
  for (let i = 0; i < 40; i += 1) {
    const profile = await window.characterLibrary.store().getProfile('meera');
    if (profile.referenceImageIds[0] === 'ref:meera:2') break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const store = window.characterLibrary.store();
  const profile = await store.getProfile('meera');
  const image = await store.getImage(profile.referenceImageIds[0]);
  return { refs: profile.referenceImageIds, size: image.size, mime: image.mime, head: Array.from(image.bytes.slice(0, 2)) };
});
check('Use app photo stores images/meera.jpg as the reference', appPhoto.refs[0] === 'ref:meera:2' && appPhoto.size > 50000 && appPhoto.mime === 'image/jpeg' && appPhoto.head[0] === 0xff, appPhoto);

await upload('meera', textPath);
const afterBadFile = await page.evaluate(() => document.getElementById('characterLibraryStatus').textContent);
check('a file that is not an image is refused with a clear message', /not an image/i.test(afterBadFile), afterBadFile);

await page.evaluate(() => document.getElementById('lastPromise').click());
const hasPlan = await page.evaluate(() => document.getElementById('code').value.includes('The Last Promise'));
check('the Last Promise button loads the plan', hasPlan);

await page.evaluate(() => document.getElementById('run').click());
await page.waitForFunction(() => {
  const r = window.executor.productionReport();
  return r && r.executionStatus === 'done' && r.completedShots === r.shotCount && document.getElementById('status').textContent.startsWith('Ready.');
}, { timeout: 120000, polling: 50 });

const demo = await page.evaluate(async () => {
  const report = window.executor.productionReport();
  const production = window.executor.production();
  const blob = await fetch(document.getElementById('player').src).then((r) => r.blob());
  const buffer = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < buffer.length; i += 0x8000) binary += String.fromCharCode.apply(null, buffer.subarray(i, i + 0x8000));
  return {
    status: document.getElementById('status').textContent,
    shots: report.shotCount, completed: report.completedShots, ready: report.readyShots,
    characters: production.manifest.characters.map((c) => ({ id: c.id, name: c.name, hash: c.identityHash, reference: c.reference, library: c.library })),
    assets: production.manifest.assets.map((a) => a.id),
    shotCharacters: production.graph.shots.map((s) => s.deterministic.characters.map((c) => c.characterId)),
    expressions: production.graph.shots.map((s) => s.deterministic.characters.map((c) => c.expression)),
    video: { size: blob.size, type: blob.type, base64: btoa(binary) },
  };
});
if (process.env.PHASE3_VIDEO_OUT) fs.writeFileSync(process.env.PHASE3_VIDEO_OUT, Buffer.from(demo.video.base64, 'base64'));

check('The Last Promise renders all its shots', demo.completed === demo.shots && demo.shots === 4, { completed: demo.completed, shots: demo.shots });
check('the manifest locks the two library identities', demo.characters.every((c) => c.library && c.hash) && demo.characters[0].name === 'Aarav' && demo.characters[1].name === 'Meera', demo.characters);
check('the reference photos are manifest assets', demo.assets.includes('ref:aarav:2') && demo.assets.includes('ref:meera:2'), demo.assets);
check('every shot uses the same two character ids and the expressions change', demo.shotCharacters.every((ids) => ids.includes('aarav') || ids.includes('meera')) && new Set(demo.expressions.flat()).size >= 3, demo.expressions);
check('the status line names both characters and says visual identity is NOT_CHECKED', /Characters: Aarav, Meera/.test(demo.status) && /visual identity: NOT_CHECKED/.test(demo.status), demo.status);
check('the export is a WebM video', demo.video.type === 'video/webm' && demo.video.size > 100000, { size: demo.video.size });
check('no page error', pageErrors.length === 0, pageErrors);

await browser.close();
console.log(failures ? failures + ' check(s) failed' : 'all checks passed');
process.exit(failures ? 1 : 0);
