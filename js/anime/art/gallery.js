// gallery.js - the Phase 1 anime art test scene: close-up, full body,
// character in a landscape, and different lighting.
import { drawAnimeFace } from './face.js';
import { drawAnimeCharacter, drawAnimePortrait } from './character.js';
import { drawAnimeBackground } from './background.js';
import { defaultRegistry } from './provider.js';

const canvas = document.getElementById('art');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('artStatus');
const providerEl = document.getElementById('artProviders');

let current = 'closeup';

function say(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', !!isError);
}

export function drawScene(name, time = 0) {
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  if (name === 'closeup') {
    drawAnimeBackground(ctx, { width: W, height: H, variant: 'sunset', time, scroll: 60 });
    // a big head-and-shoulders portrait
    drawAnimePortrait(ctx, {
      x: W * 0.5, y: H * 0.44, r: H * 0.20,
      expression: 'smile', hair: '#3a2a22', shirt: '#3f6df0', iris: '#2f7fd6',
    });
    return;
  }

  if (name === 'fullbody') {
    drawAnimeBackground(ctx, { width: W, height: H, variant: 'day', time, scroll: 40 });
    drawAnimeCharacter(ctx, {
      x: W * 0.5, y: H * 0.94, height: H * 0.84, hairStyle: 'ponytail',
      expression: 'happy', hair: '#4a2f22', shirt: '#e8556d', skirt: '#2c3e50', iris: '#7a4ad0',
    });
    return;
  }

  if (name === 'landscape') {
    drawAnimeBackground(ctx, { width: W, height: H, variant: 'sunset', time, scroll: 120 });
    drawAnimeCharacter(ctx, {
      x: W * 0.32, y: H * 0.88, height: H * 0.55, hairStyle: 'short',
      expression: 'calm', hair: '#22222a', shirt: '#2f8f6a', skirt: '#33384a', iris: '#3b7dd8',
    });
    return;
  }

  if (name === 'night') {
    drawAnimeBackground(ctx, { width: W, height: H, variant: 'night', time, scroll: 80 });
    drawAnimeCharacter(ctx, {
      x: W * 0.6, y: H * 0.90, height: H * 0.62, hairStyle: 'long',
      expression: 'calm', hair: '#1a1a22', shirt: '#4a5ab5', skirt: '#22283a', iris: '#8fd0ff',
    });
    return;
  }

  if (name === 'rainy') {
    drawAnimeBackground(ctx, { width: W, height: H, variant: 'rainy', time, scroll: 100 });
    drawAnimeCharacter(ctx, {
      x: W * 0.42, y: H * 0.90, height: H * 0.60, hairStyle: 'spiky',
      expression: 'sad', hair: '#2a2a33', shirt: '#5a6a78', skirt: '#2c3440', iris: '#4a7a9a',
    });
    return;
  }

  if (name === 'face') {
    // expression sheet: the same face in every expression
    ctx.fillStyle = '#20242e';
    ctx.fillRect(0, 0, W, H);
    const list = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'scared', 'crying', 'calm'];
    list.forEach((expression, i) => {
      const cx = W * (0.13 + (i % 4) * 0.25);
      const cy = H * (0.30 + Math.floor(i / 4) * 0.44);
      drawAnimeFace(ctx, { x: cx, y: cy, r: Math.min(W, H) * 0.085, expression, iris: '#3b7dd8' });
      ctx.fillStyle = '#c9d2e0';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(expression, cx, cy + Math.min(W, H) * 0.16);
    });
  }
}

const buttons = document.querySelectorAll('[data-scene]');
buttons.forEach((button) => {
  button.addEventListener('click', () => {
    current = button.getAttribute('data-scene');
    try {
      drawScene(current, 0);
      say('Scene: ' + current);
    } catch (error) {
      say('Could not draw: ' + error.message, true);
    }
  });
});

// The provider list is shown so the app says honestly what can draw.
const registry = defaultRegistry();
providerEl.innerHTML = '';
for (const provider of registry.list()) {
  const line = document.createElement('li');
  line.textContent = provider.name + ' — ' + (provider.available ? 'available' : 'not available') + '. ' + provider.note;
  providerEl.appendChild(line);
}

try {
  drawScene(current, 0);
  say('Scene: ' + current + ' (procedural Canvas art, no image model)');
} catch (error) {
  say('Could not draw: ' + error.message, true);
}

window.artGallery = { drawScene, registry, canvas };
