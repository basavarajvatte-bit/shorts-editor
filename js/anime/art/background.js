// background.js - illustrated background engine with depth layers:
// sky, far, mid, near, foreground. Every layer takes `time` so a camera can
// scroll them at different speeds later.

export const BACKGROUND_VARIANTS = ['day', 'sunset', 'night', 'rainy', 'dawn'];

const PALETTES = {
  day: { sky: ['#2f7fd6', '#8fc8f5', '#d9f1ff'], sun: '#fff6c8', sunGlow: 'rgba(255,246,200,0.55)', far: '#7ea6c8', mid: '#4f8f6a', near: '#3f7a4a', cloud: '#ffffff' },
  sunset: { sky: ['#2a2a6a', '#c9486a', '#ffb347', '#ffd98a'], sun: '#fff1b8', sunGlow: 'rgba(255,170,80,0.55)', far: '#7a4a6a', mid: '#4a3a5a', near: '#2f2a3a', cloud: '#ffd0a0' },
  dawn: { sky: ['#3a3a7a', '#9a7ac0', '#ffb0a0', '#ffe0b0'], sun: '#fff2cc', sunGlow: 'rgba(255,190,150,0.5)', far: '#7a6a9a', mid: '#5a5a7a', near: '#3a3a5a', cloud: '#ffe0d0' },
  night: { sky: ['#050a1f', '#0e1a3a', '#1a2b55'], sun: '#e8f0ff', sunGlow: 'rgba(180,200,255,0.35)', far: '#16203a', mid: '#0f1a2c', near: '#080e1a', cloud: '#3a4a6a' },
  rainy: { sky: ['#3a4550', '#5a6a78', '#8a9aa8'], sun: '#c8d4e0', sunGlow: 'rgba(200,210,220,0.25)', far: '#4a5a68', mid: '#3a4a55', near: '#26323a', cloud: '#8a9aa8' },
};

function ridge(ctx, W, H, baseY, amp, offset, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 16) {
    const n = Math.sin((x + offset) * 0.006) * amp + Math.sin((x + offset) * 0.017) * amp * 0.45;
    ctx.lineTo(x, baseY + n);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

function cloud(ctx, x, y, s, colour, alpha) {
  ctx.fillStyle = colour;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.ellipse(x, y, 90 * s, 34 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 66 * s, y + 12 * s, 54 * s, 26 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 70 * s, y + 10 * s, 60 * s, 28 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 10 * s, y - 20 * s, 50 * s, 30 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function tree(ctx, x, y, s, trunk, leaf) {
  ctx.fillStyle = trunk;
  ctx.fillRect(x - 5 * s, y - 60 * s, 10 * s, 60 * s);
  ctx.fillStyle = leaf;
  ctx.beginPath();
  ctx.arc(x, y - 78 * s, 34 * s, 0, Math.PI * 2);
  ctx.arc(x - 26 * s, y - 60 * s, 24 * s, 0, Math.PI * 2);
  ctx.arc(x + 26 * s, y - 62 * s, 26 * s, 0, Math.PI * 2);
  ctx.fill();
}

// Draws one layer. `which` is sky | far | mid | near | foreground.
export function drawBackgroundLayer(ctx, which, options = {}) {
  const W = Number(options.width) || ctx.canvas.width;
  const H = Number(options.height) || ctx.canvas.height;
  const variant = BACKGROUND_VARIANTS.includes(options.variant) ? options.variant : 'day';
  const palette = PALETTES[variant];
  const time = Number(options.time) || 0;
  const scroll = Number(options.scroll) || 0;
  const s = H / 720;

  if (which === 'sky') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    palette.sky.forEach((c, i) => grad.addColorStop(i / Math.max(1, palette.sky.length - 1), c));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // stars at night
    if (variant === 'night') {
      for (let i = 0; i < 90; i += 1) {
        const sx = (i * 137.5 + scroll * 0.05) % W;
        const sy = (i * 71.3) % (H * 0.55);
        const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + 0.5 * tw) + ')';
        ctx.beginPath();
        ctx.arc(sx, sy, (1 + (i % 3) * 0.6) * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // sun / moon with glow
    const sx = W * 0.78 - scroll * 0.06;
    const sy = H * 0.24;
    const glow = ctx.createRadialGradient(sx, sy, 6 * s, sx, sy, 220 * s);
    glow.addColorStop(0, palette.sunGlow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sx, sy, 220 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = palette.sun;
    ctx.beginPath(); ctx.arc(sx, sy, 44 * s, 0, Math.PI * 2); ctx.fill();

    // painterly clouds: many soft blobs per cloud, slow drift
    for (let c = 0; c < 5; c += 1) {
      const depth = 0.3 + c * 0.12;
      const cx = ((c * 320 * s - scroll * depth * 0.5 - time * 8 * s * depth) % (W + 400 * s) + (W + 400 * s)) % (W + 400 * s) - 200 * s;
      const cy = H * (0.12 + (c % 3) * 0.10);
      cloud(ctx, cx, cy, (0.9 + depth) * s, palette.cloud, 0.55 + depth * 0.25);
    }
    return;
  }

  if (which === 'far') {
    ridge(ctx, W, H, H * 0.60, 46 * s, scroll * 0.10, palette.far);
    ridge(ctx, W, H, H * 0.66, 30 * s, scroll * 0.14 + 500, palette.mid);
    return;
  }

  if (which === 'mid') {
    ridge(ctx, W, H, H * 0.72, 22 * s, scroll * 0.22 + 900, palette.mid);
    // tree line
    for (let i = 0; i < 9; i += 1) {
      const tx = ((i * 190 * s - scroll * 0.3) % (W + 200 * s) + (W + 200 * s)) % (W + 200 * s) - 100 * s;
      tree(ctx, tx, H * 0.78, (0.8 + (i % 3) * 0.25) * s, palette.near, palette.mid);
    }
    return;
  }

  if (which === 'near') {
    ctx.fillStyle = palette.near;
    ctx.fillRect(0, H * 0.78, W, H * 0.22);
    // grass tufts
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 3 * s;
    for (let i = 0; i < 26; i += 1) {
      const gx = ((i * 90 * s - scroll * 0.5) % (W + 100 * s) + (W + 100 * s)) % (W + 100 * s) - 50 * s;
      const gy = H * (0.80 + (i % 4) * 0.04);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + 5 * s, gy - 12 * s, gx + 10 * s, gy - 16 * s);
      ctx.stroke();
    }
    return;
  }

  if (which === 'foreground') {
    // dark grass blades along the bottom edge, closest to the camera
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 30; i += 1) {
      const fx = ((i * 70 * s - scroll * 0.9) % (W + 80 * s) + (W + 80 * s)) % (W + 80 * s) - 40 * s;
      ctx.beginPath();
      ctx.moveTo(fx, H);
      ctx.quadraticCurveTo(fx + 8 * s, H - 40 * s, fx + 18 * s, H - 70 * s);
      ctx.quadraticCurveTo(fx + 22 * s, H - 30 * s, fx + 26 * s, H);
      ctx.closePath();
      ctx.fill();
    }
    // rain streaks for the rainy variant
    if (variant === 'rainy') {
      ctx.strokeStyle = 'rgba(220,235,255,0.55)';
      ctx.lineWidth = 2 * s;
      for (let i = 0; i < 70; i += 1) {
        const rx = (i * 53 + time * 400) % W;
        const ry = (i * 97 + time * 900) % H;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6 * s, ry + 26 * s);
        ctx.stroke();
      }
    }
  }
}

// The usual order: sky, far, mid, near, foreground.
export function drawAnimeBackground(ctx, options = {}) {
  for (const layer of ['sky', 'far', 'mid', 'near', 'foreground']) {
    drawBackgroundLayer(ctx, layer, options);
  }
}
