// rig-gallery.js - the Phase 5 visual gallery: 16 scenes drawn by the
// production rig (front/side/three-quarter gait, jump, chair, gestures,
// hair, clothing, and a two-character interaction).
import { CAST } from './character-store.js';
import { drawRigCharacter } from './rig-draw.js';
import { drawAnimeBackground } from './background.js';

export const SCENES = [
  { label: 'front walk', pose: 'walk', t: 0.25, view: 'front' },
  { label: 'side walk', pose: 'walk', t: 0.25, view: 'side' },
  { label: '3/4 walk', pose: 'walk', t: 0.25, view: 'three-quarter' },
  { label: 'front run', pose: 'run', t: 0.2, view: 'front' },
  { label: 'side run', pose: 'run', t: 0.2, view: 'side' },
  { label: 'jump crouch', pose: 'jump', t: 0.05, view: 'side' },
  { label: 'jump air', pose: 'jump', t: 0.5, view: 'side' },
  { label: 'landing', pose: 'jump', t: 0.92, view: 'side' },
  { label: 'chair sit', pose: 'sitChair', t: 0.3, view: 'side' },
  { label: 'stand up', pose: 'standUp', t: 0.5, view: 'side' },
  { label: 'waving', pose: 'wave', t: 0.3, view: 'front' },
  { label: 'pointing', pose: 'point', t: 0.3, view: 'front' },
  { label: 'arms crossed', pose: 'armsCrossed', t: 0.3, view: 'front' },
  { label: 'long hair', pose: 'walk', t: 0.4, view: 'side' },
  { label: 'clothing', pose: 'run', t: 0.6, view: 'side' },
  { label: 'two characters', pair: true, t: 0.3, view: 'front' },
];

const canvas = document.getElementById('rigGallery');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('rigGalleryStatus');

export function draw() {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#141821';
  ctx.fillRect(0, 0, W, H);
  const cols = 4;
  const rows = 4;
  const cellW = W / cols;
  const cellH = H / rows;
  SCENES.forEach((scene, i) => {
    const cx = cellW * (i % cols);
    const cy = cellH * Math.floor(i / cols);
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx, cy, cellW, cellH);
    ctx.clip();
    ctx.translate(cx, cy);
    drawAnimeBackground(ctx, { width: cellW, height: cellH, variant: i % 3 === 0 ? 'sunset' : 'day', time: scene.t, scroll: 60 });
    if (scene.pair) {
      // one character waves, the other listens
      drawRigCharacter(ctx, CAST[0], { x: cellW * 0.30, y: cellH * 0.86, height: cellH * 0.70, pose: 'wave', time: scene.t, view: 'front' });
      drawRigCharacter(ctx, CAST[1], { x: cellW * 0.70, y: cellH * 0.86, height: cellH * 0.70, pose: 'listen', time: scene.t, view: 'front' });
    } else {
      drawRigCharacter(ctx, CAST[i % CAST.length], {
        x: cellW * 0.5, y: cellH * 0.86, height: cellH * 0.70,
        pose: scene.pose, time: scene.t, view: scene.view, speed: 1,
        showGround: true, chair: scene.pose === 'sitChair' || scene.pose === 'standUp',
      });
    }
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, cellH - 26, cellW, 26);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(scene.label, 8, cellH - 13);
    ctx.restore();
  });
}

draw();
statusEl.textContent = SCENES.length + ' rig scenes drawn (procedural rig, no image model).';
window.rigGallery = { SCENES, draw };
