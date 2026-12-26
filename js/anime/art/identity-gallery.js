// identity-gallery.js - the Phase 2 consistency gallery: five characters,
// each in 10 variations, plus one scene with all five.
import { drawProfileCharacter } from './character.js';
import { drawAnimeBackground } from './background.js';
import { CAST, createCharacterStore } from './character-store.js';
import { applyOverrides, validateIdentity, lockIdentity } from './identity.js';

const canvas = document.getElementById('gallery');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('idStatus');
const sheet = document.getElementById('sheet');
const picker = document.getElementById('pick');
const store = createCharacterStore();

let characters = [];
let current = 'meera';

function say(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!isError);
}

function loadCast() {
  const saved = store.load();
  characters = saved.length ? saved : CAST.slice();
  if (!saved.length) for (const profile of CAST) store.save(profile);
  return characters;
}

function find(id) {
  return characters.find((c) => c.id === id) || characters[0];
}

const VARIANTS = [
  { key: 'neutral', label: 'front neutral', expression: 'neutral', view: 'front' },
  { key: 'happy', label: 'front happy', expression: 'happy', view: 'front' },
  { key: 'angry', label: 'front angry', expression: 'angry', view: 'front' },
  { key: 'crying', label: 'front crying', expression: 'crying', view: 'front' },
  { key: 'three', label: 'three-quarter', expression: 'neutral', view: 'three-quarter' },
  { key: 'side', label: 'side view', expression: 'neutral', view: 'side' },
  { key: 'back', label: 'back view', expression: 'neutral', view: 'back' },
  { key: 'full', label: 'full body', expression: 'smile', view: 'front' },
  { key: 'bg', label: 'other background', expression: 'neutral', view: 'front', variant: 'night' },
  { key: 'light', label: 'other lighting', expression: 'happy', view: 'front', variant: 'sunset' },
];

function drawSheet(profile) {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const cols = 5;
  const rows = 2;
  const cellW = W / cols;
  const cellH = H / rows;
  VARIANTS.forEach((variant, i) => {
    const cx = cellW * (i % cols);
    const cy = cellH * Math.floor(i / cols);
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy, cellW, cellH);
    ctx.clip();
    ctx.translate(cx, cy);
    const inner = { width: cellW, height: cellH };
    const bgVariant = variant.variant || 'day';
    drawAnimeBackground(ctx, { width: cellW, height: cellH, variant: bgVariant, time: 0, scroll: 40 });
    drawProfileCharacter(ctx, profile, {
      x: cellW / 2,
      y: cellH * 0.93,
      height: cellH * 0.82,
      expression: variant.expression,
      view: variant.view,
    });
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, cellH - 26, cellW, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(variant.label, 8, cellH - 13);
    ctx.restore();
  });
}

function drawCrowd() {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  drawAnimeBackground(ctx, { width: W, height: H, variant: 'sunset', time: 0, scroll: 80 });
  const n = characters.length;
  characters.forEach((profile, i) => {
    const x = W * ((i + 0.5) / n);
    drawProfileCharacter(ctx, profile, {
      x,
      y: H * 0.92,
      height: H * 0.72,
      expression: ['neutral', 'happy', 'sad', 'angry', 'surprised'][i % 5],
      view: i % 2 === 0 ? 'front' : 'three-quarter',
    });
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 70, H - 42, 140, 28);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(profile.name, x, H - 27);
  });
}

function runIdentityCheck(profile) {
  // Compare what a scene asks for (overrides only) against the locked profile.
  const locked = lockIdentity(profile);
  const { profile: sceneProfile, overrides } = applyOverrides(locked, { expression: 'happy', view: 'three-quarter', lighting: 'sunset' });
  const check = validateIdentity(locked, sceneProfile);
  return { ok: check.ok, diffs: check.diffs, overrides };
}

function refresh() {
  const profile = find(current);
  drawSheet(profile);
  const check = runIdentityCheck(profile);
  say(check.ok
    ? 'Identity check: PASS — expression/view/lighting overrides did not change ' + profile.name + "'s design (hash " + profile.hash + ').'
    : 'Identity check: FAIL — ' + check.diffs.map((d) => d.field).join(', '), !check.ok);
}

function buildPicker() {
  picker.innerHTML = '';
  for (const profile of characters) {
    const button = document.createElement('button');
    button.textContent = profile.name;
    button.setAttribute('data-char', profile.id);
    if (profile.id === current) button.className = 'on';
    button.addEventListener('click', () => {
      current = profile.id;
      buildPicker();
      refresh();
    });
    picker.appendChild(button);
  }
}

document.getElementById('crowd').addEventListener('click', () => {
  drawCrowd();
  say('Scene: all ' + characters.length + ' characters together.');
});

document.getElementById('save').addEventListener('click', () => {
  const profile = find(current);
  const result = store.save(profile);
  if (!result.ok) { say(result.error, true); return; }
  say('Saved ' + profile.name + ' on this phone. Reload the page to check it comes back.');
});

document.getElementById('dup').addEventListener('click', () => {
  const profile = find(current);
  const newId = profile.id + '-copy';
  const result = store.duplicate(profile.id, newId);
  if (!result.ok) { say(result.error, true); return; }
  characters.push(result.profile);
  current = newId;
  buildPicker();
  refresh();
  say('Duplicated as ' + newId + ' with a new identity id.');
});

document.getElementById('del').addEventListener('click', () => {
  const profile = find(current);
  if (characters.length <= 1) { say('Keep at least one character.', true); return; }
  store.remove(profile.id);
  characters = characters.filter((c) => c.id !== profile.id);
  current = characters[0].id;
  buildPicker();
  refresh();
  say('Deleted ' + profile.name + '.');
});

loadCast();
buildPicker();
refresh();
window.identityGallery = { characters, store, drawSheet, drawCrowd, runIdentityCheck };
