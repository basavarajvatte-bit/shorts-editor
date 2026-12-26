// quality-gallery.js - eight distinct character designs built from written
// descriptions, each drawn as a close-up and a full body.
import { profileFromDescription } from './design-parser.js';
import { drawProfileCharacter, drawAnimePortrait } from './character.js';

export const QUALITY_DESCRIPTIONS = [
  { id: 'schoolgirl', text: 'Ek Japanese anime school girl banao, long black hair, blue eyes, white dress.' },
  { id: 'hero', text: 'Ek Indian young male anime hero banao, medium black hair, brown eyes, muscular body, dark blue jacket.' },
  { id: 'youngwoman', text: 'Ek young female anime character banao, red hair, green eyes, purple hoodie.' },
  { id: 'oldman', text: 'Ek elderly Indian man banao, white beard, glasses, traditional kurta.' },
  { id: 'oldwoman', text: 'Ek elderly Indian woman banao, white hair, glasses, saree.' },
  { id: 'fantasy', text: 'Ek fantasy anime warrior banao, spiky silver hair, golden eyes, armor, crown.' },
  { id: 'traditional', text: 'Ek Indian traditional girl banao, long black hair, brown eyes, orange saree, earrings.' },
  { id: 'semi', text: 'Ek semi-realistic anime boy banao, short brown hair, grey eyes, black jacket.' },
];

const canvas = document.getElementById('quality');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('qualityStatus');

export function buildCast() {
  return QUALITY_DESCRIPTIONS.map((entry) => profileFromDescription(entry.text, { id: entry.id, name: entry.id }));
}

export function drawGallery(cast) {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#141821';
  ctx.fillRect(0, 0, W, H);
  const cols = 4;
  const rows = Math.ceil(cast.length / cols);
  const cellW = W / cols;
  const cellH = H / rows;
  cast.forEach((item, i) => {
    const cx = cellW * (i % cols);
    const cy = cellH * Math.floor(i / cols);
    const profile = item.profile;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy, cellW, cellH);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#1b2130';
    ctx.fillRect(0, 0, cellW, cellH);
    // full body on the left, close-up on the right
    drawProfileCharacter(ctx, profile, {
      x: cellW * 0.30, y: cellH * 0.94, height: cellH * 0.78,
      expression: ['neutral', 'happy', 'angry', 'crying'][i % 4], view: 'front',
    });
    drawAnimePortrait(ctx, {
      x: cellW * 0.72, y: cellH * 0.40, r: cellH * 0.15,
      expression: ['neutral', 'happy', 'angry', 'crying'][i % 4],
      hairStyle: profile.hair.style, hair: profile.hair.color, hairDark: profile.hair.dark,
      skin: profile.face.skin, iris: profile.face.iris, shirt: profile.clothing.shirt,
    });
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, cellH - 30, cellW, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(profile.name + ' · ' + profile.hair.style + ' · age ' + profile.face.age, 8, cellH - 15);
    ctx.restore();
  });
}

const cast = buildCast();
drawGallery(cast);
statusEl.textContent = cast.length + ' character designs drawn (procedural Canvas art, no image model).';
window.qualityGallery = { cast, drawGallery };
