// environment-studio.js - the Phase 6 studio: pick an environment, lighting,
// weather, camera preset and parallax, and see the cinematic scene.
import { ENVIRONMENTS, WEATHERS, LIGHTINGS, drawEnvironment } from './environment.js';
import { CAMERA_PRESETS, SHOT_ZOOM, frameCharacters } from './camera.js';
import { CAST } from './character-store.js';
import { drawRigCharacter } from './rig-draw.js';

const canvas = document.getElementById('envCanvas');
const ctx = canvas.getContext('2d');
const envEl = document.getElementById('envPick');
const lightEl = document.getElementById('envLight');
const weatherEl = document.getElementById('envWeather');
const intensityEl = document.getElementById('envIntensity');
const camEl = document.getElementById('envCamera');
const panEl = document.getElementById('envPan');
const charsEl = document.getElementById('envChars');
const statusEl = document.getElementById('envStatus');
const layerBoxes = Array.from(document.querySelectorAll('[data-layer]'));

let time = 0;
let playing = false;
let last = 0;
let raf = 0;

for (const env of ENVIRONMENTS) {
  const option = document.createElement('option');
  option.value = env.id;
  option.textContent = env.name;
  envEl.appendChild(option);
}
for (const w of WEATHERS) {
  const option = document.createElement('option');
  option.value = w; option.textContent = w;
  weatherEl.appendChild(option);
}
for (const l of LIGHTINGS) {
  const option = document.createElement('option');
  option.value = l; option.textContent = l;
  lightEl.appendChild(option);
}
for (const p of CAMERA_PRESETS) {
  const option = document.createElement('option');
  option.value = p; option.textContent = p;
  camEl.appendChild(option);
}

function say(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!isError);
}

function draw() {
  const W = canvas.width;
  const H = canvas.height;
  const hiddenLayers = layerBoxes.filter((b) => !b.checked).map((b) => b.getAttribute('data-layer'));
  const pan = Number(panEl.value) || 0;
  const preset = camEl.value;
  const zoom = (SHOT_ZOOM[preset] || 1) * 0.85;

  ctx.clearRect(0, 0, W, H);
  drawEnvironment(ctx, {
    width: W, height: H,
    environment: envEl.value,
    time, cameraX: pan * 6, cameraY: 0, zoom: 1,
    lighting: lightEl.value, weather: weatherEl.value,
    intensity: Number(intensityEl.value),
    hiddenLayers,
  });

  // characters standing on the ground, framed by the chosen shot
  const count = Number(charsEl.value) || 0;
  const chars = CAST.slice(0, count);
  const groundY = H * 0.86;
  const height = H * 0.5 * zoom;
  const placed = chars.map((c, i) => ({
    profile: c,
    x: W * ((i + 1) / (count + 1)),
  }));
  if (count) {
    const framed = frameCharacters(placed.map((p) => ({ x: p.x, height })), { width: W, height: H });
    for (const p of placed) {
      const dx = (p.x - framed.x) * zoom + W / 2;
      if (dx < -80 || dx > W + 80) continue;
      drawRigCharacter(ctx, p.profile, {
        x: dx, y: groundY, height,
        pose: ['idle', 'wave', 'talk', 'walk'][p.profile ? placed.indexOf(p) % 4 : 0],
        time, view: 'front', showGround: false,
      });
    }
  }
  say('Environment: ' + envEl.value + ' · ' + lightEl.value + ' · ' + weatherEl.value + ' · camera ' + preset + (count ? ' · ' + count + ' character(s)' : ''));
}

function frame(now) {
  if (!playing) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;
  draw();
  raf = requestAnimationFrame(frame);
}

document.getElementById('envPlay').addEventListener('click', (e) => {
  playing = !playing;
  e.target.textContent = playing ? 'PAUSE' : 'PLAY';
  if (playing) { last = performance.now(); raf = requestAnimationFrame(frame); }
  else cancelAnimationFrame(raf);
});

for (const el of [envEl, lightEl, weatherEl, intensityEl, camEl, panEl, charsEl, ...layerBoxes]) {
  el.addEventListener('input', draw);
  el.addEventListener('change', draw);
}

draw();
window.envStudio = { draw, getTime: () => time, setTime: (t) => { time = t; draw(); } };
