// design-studio.js - describe a character in Hindi/Hinglish/English, see the
// design, change hair/eyes/clothes, and save it. Procedural art only.
import { parseCharacterDescription, profileFromDescription } from './design-parser.js';
import { drawProfileCharacter, drawAnimePortrait } from './character.js';
import { FACE_EXPRESSIONS, EXPRESSION_INTENSITY } from './face.js';
import { createCharacterStore } from './character-store.js';
import { createProfile } from './identity.js';

const canvas = document.getElementById('design');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('designStatus');
const descEl = document.getElementById('desc');
const exprEl = document.getElementById('expression');
const intensityEl = document.getElementById('intensity');
const hairEl = document.getElementById('hairStyle');
const eyeEl = document.getElementById('eyeColour');
const clothEl = document.getElementById('clothColour');
const store = createCharacterStore();

let profile = null;

function say(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!isError);
}

for (const expression of FACE_EXPRESSIONS) {
  const option = document.createElement('option');
  option.value = expression;
  option.textContent = expression;
  exprEl.appendChild(option);
}
for (const level of EXPRESSION_INTENSITY) {
  const option = document.createElement('option');
  option.value = level;
  option.textContent = level;
  if (level === 'medium') option.selected = true;
  intensityEl.appendChild(option);
}

function draw() {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#1a1d26';
  ctx.fillRect(0, 0, W, H);
  if (!profile) return;
  // left: full body
  drawProfileCharacter(ctx, profile, {
    x: W * 0.25, y: H * 0.93, height: H * 0.80,
    expression: exprEl.value, intensity: intensityEl.value, view: 'front',
  });
  // right: close-up
  drawAnimePortrait(ctx, {
    x: W * 0.68, y: H * 0.46, r: H * 0.17,
    expression: exprEl.value, intensity: intensityEl.value,
    hairStyle: profile.hair.style, hair: profile.hair.color, hairDark: profile.hair.dark,
    skin: profile.face.skin, iris: profile.face.iris, shirt: profile.clothing.shirt,
  });
  ctx.fillStyle = '#c9d2e0';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(profile.name + ' · ' + exprEl.value + ' (' + intensityEl.value + ')', W * 0.5, H - 16);
}

document.getElementById('generate').addEventListener('click', () => {
  const text = descEl.value.trim();
  if (!text) { say('Write a character description first.', true); return; }
  const id = 'design-' + (store.list().length + 1);
  const result = profileFromDescription(text, { id });
  profile = result.profile;
  // keep the pickers in step with what the parser found
  if (profile.hair.style) hairEl.value = profile.hair.style;
  if (profile.face.iris) eyeEl.value = profile.face.iris;
  if (profile.clothing.shirt) clothEl.value = profile.clothing.shirt;
  draw();
  const found = Object.keys(result.parsed.matched).length;
  say('Design ready: ' + found + ' details read from the description. ' + (result.parsed.notes[0] || ''));
});

for (const el of [exprEl, intensityEl, hairEl, eyeEl, clothEl]) {
  el.addEventListener('change', () => {
    if (!profile) return;
    profile = createProfile({
      ...profile,
      hair: { ...profile.hair, style: hairEl.value },
      face: { ...profile.face, iris: eyeEl.value },
      clothing: { ...profile.clothing, shirt: clothEl.value },
    });
    draw();
  });
}

document.getElementById('save').addEventListener('click', () => {
  if (!profile) { say('Generate a design first.', true); return; }
  const result = store.save(profile);
  if (!result.ok) { say(result.error, true); return; }
  say('Saved ' + profile.name + ' on this phone.');
});

document.getElementById('dup').addEventListener('click', () => {
  if (!profile) { say('Generate a design first.', true); return; }
  const result = store.duplicate(profile.id, profile.id + '-copy');
  if (!result.ok) { say(result.error, true); return; }
  profile = result.profile;
  draw();
  say('Duplicated as ' + profile.id + ' (new identity id, same design).');
});

document.getElementById('reset').addEventListener('click', () => {
  descEl.value = '';
  profile = null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  say('Cleared.');
});

descEl.value = 'Ek 25 saal ka Indian male anime character banao, black medium hair, expressive brown eyes, blue jacket, realistic Japanese anime face.';
document.getElementById('generate').click();
window.designStudio = { getProfile: () => profile, draw, store };
