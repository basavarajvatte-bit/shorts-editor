// rig-gallery.js - the Phase 4 visual gallery: ten animation scenes drawn by
// the production rig.
import { CAST } from './character-store.js';
import { drawRigCharacter } from './rig-draw.js';
import { drawAnimeBackground } from './background.js';

const SCENES = [
  { label: 'idle', pose: 'idle', t: 0.2, view: 'front' },
  { label: 'walk 1', pose: 'walk', t: 0.25, view: 'side' },
  { label: 'walk 2', pose: 'walk', t: 0.75, view: 'side' },
  { label: 'run 1', pose: 'run', t: 0.2, view: 'side' },
  { label: 'run 2', pose: 'run', t: 0.7, view: 'side' },
  { label: 'sit on chair', pose: 'sitChair', t: 0.3, view: 'side' },
  { label: 'sit on floor', pose: 'sitFloor', t: 0.3, view: 'side' },
  { label: 'turn', pose: 'turnRight', t: 0.3, view: 'three-quarter' },
  { label: 'wave', pose: 'wave', t: 0.3, view: 'front' },
  { label: 'jump', pose: 'jump', t: 0.35, view: 'side' },
];

const canvas = document.getElementById('rigGallery');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('rigGalleryStatus');

function draw() {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#141821';
  ctx.fillRect(0, 0, W, H);
  const cols = 5;
  const rows = 2;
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
    drawRigCharacter(ctx, CAST[i % CAST.length], {
      x: cellW * 0.5, y: cellH * 0.86, height: cellH * 0.72,
      pose: scene.pose, time: scene.t, view: scene.view, speed: 1,
      showGround: true,
    });
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, cellH - 28, cellW, 28);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(scene.label + ' · ' + CAST[i % CAST.length].name, 8, cellH - 14);
    ctx.restore();
  });
}

draw();
statusEl.textContent = SCENES.length + ' rig scenes drawn (procedural rig, no image model).';
window.rigGallery = { SCENES, draw };
