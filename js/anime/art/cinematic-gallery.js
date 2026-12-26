// cinematic-gallery.js - the Phase 6 gallery: 20 production-rendered cinematic
// scenes (environments, lighting, weather, camera shots, characters).
import { drawEnvironment } from './environment.js';
import { CAST } from './character-store.js';
import { drawRigCharacter } from './rig-draw.js';
import { SHOT_ZOOM } from './camera.js';

export const SCENES = [
  { label: 'mountain sunrise', env: 'mountainSunrise', light: 'sunset' },
  { label: 'japanese street', env: 'japanStreet', light: 'day' },
  { label: 'school exterior', env: 'school', light: 'morning' },
  { label: 'classroom', env: 'classroom', light: 'warmIndoor' },
  { label: 'forest parallax', env: 'forest', light: 'morning', weather: 'sunRays', cam: 260 },
  { label: 'river depth', env: 'river', light: 'day', cam: 200 },
  { label: 'sunset two characters', env: 'sunset', light: 'sunset', chars: 2, poses: ['talk', 'listen'] },
  { label: 'night city', env: 'skyline', light: 'night', chars: 1 },
  { label: 'rainy street', env: 'japanStreet', light: 'coolIndoor', weather: 'rain', chars: 1 },
  { label: 'snow', env: 'mountains', light: 'noon', weather: 'snow' },
  { label: 'foggy forest', env: 'forest', light: 'morning', weather: 'fog' },
  { label: 'indian village', env: 'indianVillage', light: 'goldenHour' },
  { label: 'indian city street', env: 'indianCity', light: 'day' },
  { label: 'warm indoor', env: 'livingRoom', light: 'warmIndoor', chars: 1 },
  { label: 'wide establishing', env: 'countryside', light: 'day', preset: 'wide' },
  { label: 'character close-up', env: 'mountains', light: 'goldenHour', chars: 1, preset: 'closeup' },
  { label: 'two-character talk', env: 'school', light: 'day', chars: 2, poses: ['talk', 'listen'], preset: 'twoCharacter' },
  { label: 'running tracking', env: 'countryside', light: 'day', chars: 1, poses: ['run'], cam: 180 },
  { label: 'jump tracking', env: 'mountains', light: 'sunrise', chars: 1, poses: ['jump'] },
  { label: 'cinematic transition', env: 'festival', light: 'night', chars: 2, poses: ['wave', 'idle'], fade: true },
];

const canvas = document.getElementById('cinematic');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('cinematicStatus');

export function draw() {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#141821';
  ctx.fillRect(0, 0, W, H);
  const cols = 4;
  const rows = 5;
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
    const t = 0.4 + (i % 5) * 0.3;
    const zoom = (SHOT_ZOOM[scene.preset] || 1) * 0.9;
    drawEnvironment(ctx, {
      width: cellW, height: cellH,
      environment: scene.env, lighting: scene.light,
      weather: scene.weather || 'none', intensity: 0.6,
      time: t, cameraX: scene.cam || 0, zoom: 1,
    });
    const count = scene.chars || 0;
    for (let c = 0; c < count; c += 1) {
      const profile = CAST[(i + c) % CAST.length];
      const x = cellW * (count === 1 ? 0.5 : (c + 1) / (count + 1));
      drawRigCharacter(ctx, profile, {
        x, y: cellH * 0.88,
        height: cellH * 0.52 * zoom,
        pose: (scene.poses && scene.poses[c]) || 'idle',
        time: t, view: 'front', showGround: false,
      });
    }
    if (scene.fade) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, cellW, cellH);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('fade', cellW / 2, cellH / 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(0, cellH - 24, cellW, 24);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(scene.label, 8, cellH - 12);
    ctx.restore();
  });
}

draw();
statusEl.textContent = SCENES.length + ' cinematic scenes drawn (procedural environment, no image model).';
window.cinematicGallery = { SCENES, draw };
