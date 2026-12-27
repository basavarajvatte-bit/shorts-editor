// environment.js - the Phase 6 cinematic environment engine: environment
// presets, layered drawing, depth-based parallax, weather and lighting.
// Everything is drawn from time + camera, so a frame is always the same.

export const ENVIRONMENTS = [
  { id: 'countryside', name: 'Green countryside', category: 'nature', sky: ['#2f7fd6', '#8fc8f5', '#d9f1ff'], sun: '#fff6c8', features: ['clouds', 'hills', 'trees', 'grass'] },
  { id: 'mountains', name: 'Mountains', category: 'nature', sky: ['#3a6ab0', '#9fd0f0', '#e8f4ff'], sun: '#fff6c8', features: ['clouds', 'mountains', 'grass'] },
  { id: 'mountainSunrise', name: 'Mountain sunrise', category: 'nature', sky: ['#2a3a6a', '#ff9a6a', '#ffd89b'], sun: '#fff3c4', sunY: 0.42, features: ['mountains', 'clouds', 'grass', 'sunRays'] },
  { id: 'forest', name: 'Forest', category: 'nature', sky: ['#7fd0a0', '#c8f0d8', '#e8f8e8'], sun: '#fff8d0', features: ['forest', 'grass', 'sunRays'] },
  { id: 'river', name: 'River', category: 'nature', sky: ['#3a7fc8', '#9fd8f5', '#e0f4ff'], sun: '#fff6c8', features: ['hills', 'river', 'trees', 'grass'] },
  { id: 'lake', name: 'Lake', category: 'nature', sky: ['#4a8fd8', '#a8d8f8', '#e8f6ff'], sun: '#fff6c8', features: ['mountains', 'lake', 'clouds'] },
  { id: 'flowerField', name: 'Flower field', category: 'nature', sky: ['#5aa0e8', '#b8e0f8', '#f0faff'], sun: '#fff8d0', features: ['hills', 'flowers', 'clouds'] },
  { id: 'sunset', name: 'Sunset landscape', category: 'nature', sky: ['#2a2a6a', '#c9486a', '#ffb347', '#ffd98a'], sun: '#fff1b8', sunY: 0.62, features: ['hills', 'clouds', 'grass'] },
  { id: 'sunrise', name: 'Sunrise landscape', category: 'nature', sky: ['#3a3a7a', '#9a7ac0', '#ffb0a0', '#ffe0b0'], sun: '#fff2cc', sunY: 0.6, features: ['mountains', 'clouds', 'grass'] },
  { id: 'japanStreet', name: 'Japanese city street', category: 'urban', sky: ['#7ab8e8', '#c8e4f8', '#f0f8ff'], sun: '#fff8e0', features: ['buildings', 'street', 'lamps', 'clouds'] },
  { id: 'school', name: 'School exterior', category: 'urban', sky: ['#6ab0e8', '#b8dcf8', '#eaf6ff'], sun: '#fff8e0', features: ['school', 'trees', 'grass', 'clouds'] },
  { id: 'railway', name: 'Railway station', category: 'urban', sky: ['#8ab8d8', '#c8e0f0', '#f0f8ff'], sun: '#fff8e0', features: ['station', 'clouds'] },
  { id: 'skyline', name: 'City skyline', category: 'urban', sky: ['#1a2a55', '#3a4a8a', '#6a6aa8'], sun: '#e8f0ff', sunY: 0.25, features: ['skyline', 'stars', 'lamps'] },
  { id: 'classroom', name: 'School classroom', category: 'indoor', indoor: true, wall: '#e8dfc8', floor: '#b88a5a', features: ['classroom'] },
  { id: 'livingRoom', name: 'Living room', category: 'indoor', indoor: true, wall: '#e8d8c0', floor: '#9a7a5a', features: ['livingRoom'] },
  { id: 'bedroom', name: 'Bedroom', category: 'indoor', indoor: true, wall: '#d8d0e0', floor: '#a08060', features: ['bedroom'] },
  { id: 'temple', name: 'Ancient temple', category: 'fantasy', sky: ['#2a2a4a', '#6a4a7a', '#c98a6a'], sun: '#ffe0a0', sunY: 0.5, features: ['temple', 'hills', 'lamps'] },
  { id: 'castle', name: 'Castle', category: 'fantasy', sky: ['#3a5a9a', '#8ab0e0', '#d8ecff'], sun: '#fff8e0', features: ['castle', 'mountains', 'clouds'] },
  { id: 'magicForest', name: 'Magical forest', category: 'fantasy', sky: ['#1a2a4a', '#3a5a7a', '#6a9a8a'], sun: '#a0ffd0', features: ['forest', 'stars', 'sparkles'] },
  { id: 'indianVillage', name: 'Indian village', category: 'india', sky: ['#5aa0e8', '#a8d8f8', '#f0e8d0'], sun: '#fff4c0', features: ['village', 'trees', 'grass'] },
  { id: 'indianCity', name: 'Indian city street', category: 'india', sky: ['#6ab0e8', '#b8dcf8', '#f0e8d8'], sun: '#fff4c0', features: ['buildings', 'street', 'lamps', 'clouds'] },
  { id: 'festival', name: 'Festival night', category: 'india', sky: ['#1a1230', '#3a2050', '#6a3a6a'], sun: '#ffd070', features: ['village', 'stars', 'lamps'] },
];

export const WEATHERS = ['none', 'rain', 'heavyRain', 'snow', 'fog', 'wind', 'leaves', 'petals', 'dust', 'sunRays', 'sparkles'];
export const LIGHTINGS = ['day', 'morning', 'noon', 'goldenHour', 'sunset', 'night', 'moonlight', 'warmIndoor', 'coolIndoor', 'backlight'];

const LIGHT_TINT = {
  day: null,
  morning: 'rgba(255,220,150,0.10)',
  noon: 'rgba(255,255,240,0.06)',
  goldenHour: 'rgba(255,170,60,0.18)',
  sunset: 'rgba(255,120,60,0.22)',
  night: 'rgba(20,30,80,0.42)',
  moonlight: 'rgba(90,120,200,0.30)',
  warmIndoor: 'rgba(255,190,110,0.20)',
  coolIndoor: 'rgba(150,190,255,0.18)',
  backlight: 'rgba(255,240,200,0.14)',
};

export function environmentById(id) {
  return ENVIRONMENTS.find((env) => env.id === id) || null;
}

// ---- layer helpers ----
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

function clouds(ctx, W, H, time, scroll, colour) {
  for (let c = 0; c < 5; c += 1) {
    const depth = 0.3 + c * 0.12;
    const cx = ((c * 320 - scroll * depth * 0.5 - time * 8 * depth) % (W + 400) + (W + 400)) % (W + 400) - 200;
    const cy = H * (0.12 + (c % 3) * 0.10);
    const s = (H / 720) * (0.9 + depth);
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.55 + depth * 0.25;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 90 * s, 34 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 66 * s, cy + 12 * s, 54 * s, 26 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 70 * s, cy + 10 * s, 60 * s, 28 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function buildings(ctx, W, H, scroll, time, lit) {
  const baseY = H * 0.74;
  for (let i = 0; i < 12; i += 1) {
    const bw = 60 + (i % 3) * 30;
    const bh = 120 + ((i * 37) % 5) * 60;
    const bx = ((i * 150 - scroll * 0.35) % (W + 200) + (W + 200)) % (W + 200) - 100;
    ctx.fillStyle = i % 2 ? '#3a4a6a' : '#2f3d58';
    ctx.fillRect(bx, baseY - bh, bw, bh);
    ctx.fillStyle = lit ? 'rgba(255,230,150,0.85)' : 'rgba(160,200,240,0.5)';
    for (let wy = 0; wy < Math.floor(bh / 40); wy += 1) {
      for (let wx = 0; wx < 2; wx += 1) {
        ctx.fillRect(bx + 10 + wx * 26, baseY - bh + 14 + wy * 40, 14, 18);
      }
    }
  }
}

function skyline(ctx, W, H, scroll) {
  const baseY = H * 0.76;
  for (let i = 0; i < 20; i += 1) {
    const bw = 40 + (i % 4) * 20;
    const bh = 80 + ((i * 53) % 7) * 55;
    const bx = ((i * 110 - scroll * 0.25) % (W + 160) + (W + 160)) % (W + 160) - 80;
    ctx.fillStyle = 'rgba(20,28,55,0.9)';
    ctx.fillRect(bx, baseY - bh, bw, bh);
    ctx.fillStyle = 'rgba(255,220,120,0.75)';
    for (let wy = 0; wy < Math.floor(bh / 30); wy += 1) {
      ctx.fillRect(bx + 8, baseY - bh + 10 + wy * 30, 6, 10);
      ctx.fillRect(bx + 20, baseY - bh + 10 + wy * 30, 6, 10);
    }
  }
}

function trees(ctx, W, H, scroll, count, groundY) {
  for (let i = 0; i < count; i += 1) {
    const tx = ((i * 170 - scroll * 0.45) % (W + 200) + (W + 200)) % (W + 200) - 100;
    const s = 0.8 + (i % 3) * 0.25;

    // A soft shadow on the grass under the tree.
    ctx.fillStyle = 'rgba(22, 48, 26, 0.20)';
    ctx.beginPath();
    ctx.ellipse(tx, groundY + 3 * s, 44 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk: a tapered shape with a shaded right side.
    ctx.fillStyle = '#5a3a22';
    ctx.beginPath();
    ctx.moveTo(tx - 7 * s, groundY);
    ctx.lineTo(tx - 4 * s, groundY - 62 * s);
    ctx.lineTo(tx + 4 * s, groundY - 62 * s);
    ctx.lineTo(tx + 7 * s, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(30, 16, 8, 0.28)';
    ctx.beginPath();
    ctx.moveTo(tx + 1 * s, groundY);
    ctx.lineTo(tx + 1 * s, groundY - 62 * s);
    ctx.lineTo(tx + 4 * s, groundY - 62 * s);
    ctx.lineTo(tx + 7 * s, groundY);
    ctx.closePath();
    ctx.fill();

    // Foliage in three tones: dark base, mid clumps, light top.
    ctx.fillStyle = '#1f5c3a';
    ctx.beginPath();
    ctx.arc(tx, groundY - 74 * s, 38 * s, 0, Math.PI * 2);
    ctx.arc(tx - 28 * s, groundY - 56 * s, 26 * s, 0, Math.PI * 2);
    ctx.arc(tx + 28 * s, groundY - 58 * s, 28 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f7a4a';
    ctx.beginPath();
    ctx.arc(tx - 4 * s, groundY - 84 * s, 30 * s, 0, Math.PI * 2);
    ctx.arc(tx - 26 * s, groundY - 64 * s, 20 * s, 0, Math.PI * 2);
    ctx.arc(tx + 22 * s, groundY - 68 * s, 22 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4aa25e';
    ctx.beginPath();
    ctx.arc(tx - 10 * s, groundY - 96 * s, 18 * s, 0, Math.PI * 2);
    ctx.arc(tx + 12 * s, groundY - 90 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    // A small sunlit highlight on the top-left of the crown.
    ctx.fillStyle = 'rgba(190, 240, 170, 0.35)';
    ctx.beginPath();
    ctx.ellipse(tx - 14 * s, groundY - 104 * s, 12 * s, 6 * s, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function houses(ctx, W, H, scroll) {
  const baseY = H * 0.76;
  for (let i = 0; i < 6; i += 1) {
    const hx = ((i * 230 - scroll * 0.4) % (W + 240) + (W + 240)) % (W + 240) - 120;
    const hw = 120;
    const hh = 90;
    ctx.fillStyle = '#d8b48a';
    ctx.fillRect(hx, baseY - hh, hw, hh);
    ctx.fillStyle = '#8a4a2a';
    ctx.beginPath();
    ctx.moveTo(hx - 12, baseY - hh);
    ctx.lineTo(hx + hw / 2, baseY - hh - 50);
    ctx.lineTo(hx + hw + 12, baseY - hh);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(hx + 44, baseY - 52, 32, 52);
    ctx.fillStyle = 'rgba(90,200,255,0.6)';
    ctx.fillRect(hx + 14, baseY - 72, 24, 24);
    ctx.fillRect(hx + hw - 38, baseY - 72, 24, 24);
  }
}

function temple(ctx, W, H, scroll) {
  const baseY = H * 0.78;
  ctx.fillStyle = '#7a5a3a';
  ctx.fillRect(W * 0.3, baseY - 260, W * 0.4, 260);
  ctx.fillStyle = '#8a6a4a';
  for (let i = 0; i < 5; i += 1) {
    ctx.fillRect(W * 0.3 + i * (W * 0.4 / 4) - 10, baseY - 260, 20, 260);
  }
  ctx.fillStyle = '#a0522d';
  ctx.beginPath();
  ctx.moveTo(W * 0.22, baseY - 260);
  ctx.lineTo(W * 0.5, baseY - 400);
  ctx.lineTo(W * 0.78, baseY - 260);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd54a';
  ctx.beginPath(); ctx.arc(W * 0.5, baseY - 270, 18, 0, Math.PI * 2); ctx.fill();
}

function castle(ctx, W, H) {
  const baseY = H * 0.78;
  ctx.fillStyle = '#9aa8c0';
  ctx.fillRect(W * 0.32, baseY - 280, W * 0.36, 280);
  for (let i = 0; i < 4; i += 1) {
    const tx = W * 0.32 + i * (W * 0.36 / 3) - 18;
    ctx.fillRect(tx, baseY - 340, 36, 80);
    ctx.fillStyle = '#b03a2e';
    ctx.beginPath(); ctx.moveTo(tx - 6, baseY - 340); ctx.lineTo(tx + 18, baseY - 380); ctx.lineTo(tx + 42, baseY - 340); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9aa8c0';
  }
}

function riverOrLake(ctx, W, H, kind, time) {
  const top = H * 0.74;
  ctx.fillStyle = kind === 'lake' ? '#3a7fc8' : '#4a9ad8';
  ctx.fillRect(0, top, W, H - top);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i += 1) {
    const y = top + 14 + i * ((H - top) / 12);
    const off = Math.sin(time * 1.5 + i) * 20;
    ctx.beginPath();
    ctx.moveTo(off + i * 40, y);
    ctx.lineTo(off + i * 40 + 60, y);
    ctx.stroke();
  }
}

function street(ctx, W, H, time, lit) {
  ctx.fillStyle = '#5a5a66';
  ctx.fillRect(0, H * 0.78, W, H * 0.22);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 6;
  ctx.setLineDash([40, 40]);
  ctx.beginPath();
  ctx.moveTo(0, H * 0.90);
  ctx.lineTo(W, H * 0.90);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 5; i += 1) {
    const lx = i * (W / 5) + 60;
    ctx.fillStyle = '#44444e';
    ctx.fillRect(lx, H * 0.70, 8, H * 0.10);
    ctx.fillStyle = lit ? '#ffe9a0' : '#d8d8e0';
    ctx.beginPath(); ctx.arc(lx + 4, H * 0.69, 14, 0, Math.PI * 2); ctx.fill();
  }
}

function classroom(ctx, W, H) {
  ctx.fillStyle = '#e8dfc8';
  ctx.fillRect(0, 0, W, H * 0.72);
  ctx.fillStyle = '#b88a5a';
  ctx.fillRect(0, H * 0.72, W, H * 0.28);
  ctx.fillStyle = '#2f5a3a';
  ctx.fillRect(W * 0.12, H * 0.16, W * 0.42, H * 0.34);
  ctx.strokeStyle = '#c8a060';
  ctx.lineWidth = 8;
  ctx.strokeRect(W * 0.12, H * 0.16, W * 0.42, H * 0.34);
  ctx.fillStyle = '#8ec8f0';
  ctx.fillRect(W * 0.62, H * 0.14, W * 0.26, H * 0.30);
  ctx.strokeStyle = '#a08050';
  ctx.lineWidth = 6;
  ctx.strokeRect(W * 0.62, H * 0.14, W * 0.26, H * 0.30);
  ctx.beginPath(); ctx.moveTo(W * 0.75, H * 0.14); ctx.lineTo(W * 0.75, H * 0.44); ctx.stroke();
}

function classroomDesks(ctx, W, H) {
  for (let i = 0; i < 3; i += 1) {
    const dx = W * 0.12 + i * W * 0.28;
    ctx.fillStyle = '#c8a070';
    ctx.fillRect(dx, H * 0.78, W * 0.2, 14);
    ctx.fillRect(dx + 8, H * 0.80, 10, H * 0.10);
    ctx.fillRect(dx + W * 0.2 - 18, H * 0.80, 10, H * 0.10);
    ctx.fillStyle = '#8a6a4a';
    ctx.fillRect(dx + 10, H * 0.73, 26, 40);
  }
}

function livingRoom(ctx, W, H) {
  const floorY = H * 0.70;
  // wall with a soft gradient, and a baseboard
  const wall = ctx.createLinearGradient(0, 0, 0, floorY);
  wall.addColorStop(0, '#efe2cd'); wall.addColorStop(1, '#e2d0b6');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, W, floorY);
  ctx.fillStyle = '#c8b69c'; ctx.fillRect(0, floorY - 10, W, 10);
  // wooden floor with plank lines
  ctx.fillStyle = '#9a7a5a'; ctx.fillRect(0, floorY, W, H - floorY);
  ctx.strokeStyle = 'rgba(70,50,30,0.25)'; ctx.lineWidth = 1.5;
  for (let i = 1; i < 8; i += 1) {
    const y = floorY + (H - floorY) * Math.pow(i / 8, 1.6);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  // a rug under the sofa
  ctx.fillStyle = 'rgba(150,90,80,0.55)';
  ctx.beginPath(); ctx.ellipse(W * 0.42, H * 0.86, W * 0.28, H * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(190,130,110,0.5)';
  ctx.beginPath(); ctx.ellipse(W * 0.42, H * 0.86, W * 0.2, H * 0.045, 0, 0, Math.PI * 2); ctx.fill();

  // window: frame, glass, cross bars, curtains and a light shaft
  const wx = W * 0.55, wy = H * 0.18, ww = W * 0.24, wh = H * 0.30;
  ctx.fillStyle = '#f5efe2'; ctx.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
  const glass = ctx.createLinearGradient(0, wy, 0, wy + wh);
  glass.addColorStop(0, '#a9d8f5'); glass.addColorStop(1, '#dff1fb');
  ctx.fillStyle = glass; ctx.fillRect(wx, wy, ww, wh);
  ctx.strokeStyle = '#e6dccb'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2); ctx.stroke();
  ctx.fillStyle = '#c98f7a';
  ctx.beginPath(); ctx.moveTo(wx - 14, wy - 14); ctx.lineTo(wx + 10, wy - 14);
  ctx.quadraticCurveTo(wx - 4, wy + wh * 0.6, wx - 12, wy + wh + 12); ctx.lineTo(wx - 22, wy + wh + 12);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(wx + ww + 14, wy - 14); ctx.lineTo(wx + ww - 10, wy - 14);
  ctx.quadraticCurveTo(wx + ww + 4, wy + wh * 0.6, wx + ww + 12, wy + wh + 12); ctx.lineTo(wx + ww + 22, wy + wh + 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,250,220,0.18)';
  ctx.beginPath(); ctx.moveTo(wx, wy + wh); ctx.lineTo(wx + ww, wy + wh);
  ctx.lineTo(wx + ww * 1.5, floorY + 20); ctx.lineTo(wx - ww * 0.2, floorY + 20); ctx.closePath(); ctx.fill();

  // a framed picture on the wall
  ctx.fillStyle = '#8a6a4a'; ctx.fillRect(W * 0.20, H * 0.14, W * 0.14, H * 0.16);
  ctx.fillStyle = '#bfe0c8'; ctx.fillRect(W * 0.215, H * 0.155, W * 0.11, H * 0.13);
  ctx.fillStyle = '#6ea86a';
  ctx.beginPath(); ctx.moveTo(W * 0.215, H * 0.285); ctx.lineTo(W * 0.27, H * 0.21); ctx.lineTo(W * 0.325, H * 0.285); ctx.closePath(); ctx.fill();

  // sofa: shadow, backrest, seat, armrests, legs
  const sx = W * 0.08, sy = H * 0.50, sw = W * 0.34, sh = H * 0.20;
  ctx.fillStyle = 'rgba(60,40,30,0.18)';
  ctx.beginPath(); ctx.ellipse(sx + sw / 2, sy + sh + 8, sw * 0.55, H * 0.02, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6a5a8a'; ctx.fillRect(sx, sy, sw, sh * 0.55);
  ctx.fillStyle = '#7d6ba2'; ctx.fillRect(sx + sw * 0.04, sy + sh * 0.55, sw * 0.92, sh * 0.45);
  ctx.fillStyle = '#5b4b78'; ctx.fillRect(sx - sw * 0.03, sy + sh * 0.30, sw * 0.07, sh * 0.7);
  ctx.fillRect(sx + sw * 0.96, sy + sh * 0.30, sw * 0.07, sh * 0.7);
  ctx.strokeStyle = 'rgba(40,30,60,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(sx + sw * 0.5, sy + sh * 0.56); ctx.lineTo(sx + sw * 0.5, sy + sh); ctx.stroke();
  ctx.fillStyle = '#3a2f4f';
  ctx.fillRect(sx + sw * 0.06, sy + sh, sw * 0.06, sh * 0.12);
  ctx.fillRect(sx + sw * 0.88, sy + sh, sw * 0.06, sh * 0.12);

  // floor lamp with a shade and a warm glow
  ctx.fillStyle = 'rgba(255,235,170,0.25)';
  ctx.beginPath(); ctx.arc(W * 0.925, H * 0.25, 60, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d8b060';
  ctx.beginPath(); ctx.moveTo(W * 0.90, H * 0.20); ctx.lineTo(W * 0.95, H * 0.20);
  ctx.lineTo(W * 0.945, H * 0.30); ctx.lineTo(W * 0.905, H * 0.30); ctx.closePath(); ctx.fill();
  ctx.fillRect(W * 0.923, H * 0.30, 5, H * 0.40);

  // a potted plant in the corner
  ctx.fillStyle = '#a05a3a'; ctx.fillRect(W * 0.035, H * 0.60, W * 0.05, H * 0.08);
  ctx.fillStyle = '#4a9a5a';
  for (let i = 0; i < 5; i += 1) {
    const a = -1.6 + i * 0.55;
    ctx.beginPath();
    ctx.ellipse(W * 0.06 + Math.cos(a) * 18, H * 0.58 + Math.sin(a) * 16, 9, 20, a, 0, Math.PI * 2);
    ctx.fill();
  }
}

function bedroom(ctx, W, H) {
  ctx.fillStyle = '#d8d0e0';
  ctx.fillRect(0, 0, W, H * 0.70);
  ctx.fillStyle = '#a08060';
  ctx.fillRect(0, H * 0.70, W, H * 0.30);
  ctx.fillStyle = '#c8b8d8';
  ctx.fillRect(W * 0.08, H * 0.52, W * 0.42, H * 0.16);
  ctx.fillStyle = '#f0f0f8';
  ctx.fillRect(W * 0.10, H * 0.44, W * 0.16, H * 0.10);
  ctx.fillStyle = '#8ec8f0';
  ctx.fillRect(W * 0.62, H * 0.16, W * 0.24, H * 0.28);
  ctx.strokeStyle = '#a08050';
  ctx.lineWidth = 6;
  ctx.strokeRect(W * 0.62, H * 0.16, W * 0.24, H * 0.28);
}

function schoolBuilding(ctx, W, H) {
  ctx.fillStyle = '#d8d0c0';
  ctx.fillRect(W * 0.12, H * 0.34, W * 0.76, H * 0.40);
  ctx.fillStyle = '#8a8a9a';
  ctx.fillRect(W * 0.12, H * 0.34, W * 0.76, 16);
  ctx.fillStyle = 'rgba(140,200,240,0.8)';
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      ctx.fillRect(W * 0.16 + c * (W * 0.09), H * 0.40 + r * (H * 0.10), W * 0.06, H * 0.07);
    }
  }
  ctx.fillStyle = '#6a5a4a';
  ctx.fillRect(W * 0.46, H * 0.60, W * 0.08, H * 0.14);
}

function station(ctx, W, H) {
  ctx.fillStyle = '#8a9aa8';
  ctx.fillRect(0, H * 0.40, W, H * 0.22);
  ctx.fillStyle = '#5a6a7a';
  ctx.fillRect(0, H * 0.58, W, 12);
  ctx.fillStyle = '#2f3d48';
  ctx.fillRect(0, H * 0.76, W, H * 0.24);
  ctx.strokeStyle = '#8a8a94';
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(0, H * 0.86); ctx.lineTo(W, H * 0.86); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, H * 0.92); ctx.lineTo(W, H * 0.92); ctx.stroke();
  ctx.fillStyle = '#e8e8f0';
  ctx.fillRect(W * 0.55, H * 0.66, W * 0.34, H * 0.14);
  ctx.fillStyle = '#3a6fd0';
  ctx.fillRect(W * 0.55, H * 0.76, W * 0.34, 8);
}

function inside(rects, x, y) {
  if (!Array.isArray(rects)) return false;
  for (const r of rects) {
    if (!r) continue;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
  }
  return false;
}

// Snow flakes for one frame: two depth bands (far small, near big). Any flake
// that would land on a protected rect (a face) is left out. Pure + deterministic.
export function snowPoints(time, width, height, intensity, protect) {
  const amount = Math.round(30 + intensity * 70);
  const out = [];
  for (let band = 0; band < 2; band += 1) {
    const far = band === 0;
    const count = far ? amount : Math.round(amount * 0.45);
    const speed = far ? 60 : 120;
    for (let i = 0; i < count; i += 1) {
      const x = (i * 71 + Math.sin(time * (far ? 1 : 1.6) + i) * 30) % width;
      const y = (i * 113 + time * speed) % height;
      if (inside(protect, x, y)) continue;
      out.push({ x, y, r: far ? 1.6 : 3 + (i % 2), far });
    }
  }
  return out;
}

function particles(ctx, W, H, kind, time, intensity, protect) {
  const amount = Math.round(30 + intensity * 70);
  if (kind === 'rain' || kind === 'heavyRain') {
    const count = kind === 'heavyRain' ? amount * 2 : amount;
    ctx.strokeStyle = 'rgba(200,225,255,0.6)';
    ctx.lineWidth = 2;
    for (let i = 0; i < count; i += 1) {
      const x = (i * 53 + time * 320) % W;
      const y = (i * 97 + time * 900) % H;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 24); ctx.stroke();
    }
  } else if (kind === 'snow') {
    for (const flake of snowPoints(time, W, H, intensity, protect)) {
      ctx.fillStyle = flake.far ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'leaves' || kind === 'petals') {
    ctx.fillStyle = kind === 'petals' ? 'rgba(255,190,220,0.9)' : 'rgba(220,150,60,0.9)';
    for (let i = 0; i < amount; i += 1) {
      const x = (i * 89 + time * 60 + Math.sin(time * 2 + i) * 30) % W;
      const y = (i * 131 + time * 120) % H;
      ctx.beginPath(); ctx.ellipse(x, y, 5, 3, time + i, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'dust' || kind === 'sparkles') {
    ctx.fillStyle = kind === 'sparkles' ? 'rgba(160,255,220,0.9)' : 'rgba(255,240,200,0.6)';
    for (let i = 0; i < amount; i += 1) {
      const x = (i * 137 + time * 20) % W;
      const y = H * 0.2 + ((i * 73 + time * 30) % (H * 0.6));
      const r = kind === 'sparkles' ? 2 + 2 * Math.abs(Math.sin(time * 3 + i)) : 1.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'fog') {
    ctx.fillStyle = 'rgba(230,240,250,' + (0.12 + 0.2 * intensity) + ')';
    for (let i = 0; i < 4; i += 1) {
      const y = H * (0.55 + i * 0.1);
      ctx.beginPath();
      ctx.ellipse((time * 30 + i * 300) % (W + 400) - 200, y, W * 0.5, 40, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'sunRays') {
    ctx.fillStyle = 'rgba(255,245,200,' + (0.10 + 0.12 * intensity) + ')';
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(W * 0.8, 0);
      ctx.lineTo(W * 0.8 - 90 - i * 40, H);
      ctx.lineTo(W * 0.8 - 60 - i * 40, H);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'wind') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const y = H * (0.2 + i * 0.08);
      const x = (time * 400 + i * 200) % (W + 200) - 100;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 60, y - 12, x + 120, y);
      ctx.stroke();
    }
  }
}

// Draws one environment with the camera + lighting + weather applied.
export function drawEnvironment(ctx, options = {}) {
  const W = Number(options.width) || ctx.canvas.width;
  const H = Number(options.height) || ctx.canvas.height;
  const env = environmentById(options.environment) || ENVIRONMENTS[0];
  const time = Number(options.time) || 0;
  const cameraX = Number(options.cameraX) || 0;   // world scroll in pixels
  const cameraY = Number(options.cameraY) || 0;
  const zoom = Number(options.zoom) || 1;
  const lighting = LIGHTINGS.includes(options.lighting) ? options.lighting : 'day';
  const weather = WEATHERS.includes(options.weather) ? options.weather : 'none';
  const intensity = options.intensity === undefined ? 0.5 : Math.max(0, Math.min(1, Number(options.intensity)));
  const hidden = Array.isArray(options.hiddenLayers) ? options.hiddenLayers : [];
  const s = H / 720;
  const px = (depth) => -cameraX * depth;

  ctx.save();
  // camera: zoom around the centre, pan with cameraY
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-W / 2, -H / 2 + cameraY * 0.2);

  // ---- sky / wall ----
  if (!hidden.includes('sky')) {
    if (env.indoor) {
      ctx.fillStyle = env.wall;
      ctx.fillRect(-W, -H, W * 3, H * 3);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      env.sky.forEach((c, i) => sky.addColorStop(i / Math.max(1, env.sky.length - 1), c));
      ctx.fillStyle = sky;
      ctx.fillRect(-W, -H, W * 3, H * 3);
      if (env.features.includes('stars')) {
        for (let i = 0; i < 80; i += 1) {
          const sx = ((i * 137.5 + px(0.05)) % W + W) % W;
          const sy = (i * 71.3) % (H * 0.5);
          ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + 0.5 * Math.abs(Math.sin(time * 2 + i))) + ')';
          ctx.beginPath(); ctx.arc(sx, sy, 1.2 * s, 0, Math.PI * 2); ctx.fill();
        }
      }
      // sun / moon
      const sx = W * 0.78 - cameraX * 0.05;
      const sy = H * (env.sunY || 0.24);
      const glow = ctx.createRadialGradient(sx, sy, 6 * s, sx, sy, 220 * s);
      glow.addColorStop(0, 'rgba(255,240,200,0.55)');
      glow.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(sx, sy, 220 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = env.sun || '#fff6c8';
      ctx.beginPath(); ctx.arc(sx, sy, 44 * s, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ---- far layer ----
  if (!hidden.includes('far')) {
    const off = px(0.10);
    if (env.features.includes('mountains')) {
      ridge(ctx, W, H, H * 0.60, 46 * s, off, 'rgba(120,140,180,0.75)');
      ridge(ctx, W, H, H * 0.66, 30 * s, off + 500, 'rgba(100,120,160,0.85)');
    }
    if (env.features.includes('skyline')) skyline(ctx, W, H, -off);
    if (env.features.includes('clouds')) clouds(ctx, W, H, time, cameraX, '#ffffff');
  }

  // ---- mid layer ----
  if (!hidden.includes('mid')) {
    const off = px(0.3);
    if (env.features.includes('hills')) ridge(ctx, W, H, H * 0.70, 26 * s, off, '#4f8f6a');
    if (env.features.includes('trees') || env.features.includes('forest')) trees(ctx, W, H, -off, env.features.includes('forest') ? 9 : 6, H * 0.76);
    if (env.features.includes('buildings')) buildings(ctx, W, H, -off, time, lighting === 'night' || lighting === 'moonlight');
    if (env.features.includes('village')) houses(ctx, W, H, -off);
    if (env.features.includes('temple')) temple(ctx, W, H, -off);
    if (env.features.includes('castle')) castle(ctx, W, H);
    if (env.features.includes('school')) schoolBuilding(ctx, W, H);
    if (env.features.includes('station')) station(ctx, W, H);
    if (env.features.includes('classroom')) classroom(ctx, W, H);
    if (env.features.includes('livingRoom')) livingRoom(ctx, W, H);
    if (env.features.includes('bedroom')) bedroom(ctx, W, H);
  }

  // ---- ground / water ----
  if (!hidden.includes('ground')) {
    if (env.indoor) {
      // floor with a clear edge, perspective lines and a baseboard
      const floorY = H * 0.70;
      const floor = ctx.createLinearGradient(0, floorY, 0, H);
      floor.addColorStop(0, env.floor);
      floor.addColorStop(1, 'rgba(60,40,25,0.55)');
      ctx.fillStyle = floor;
      ctx.fillRect(-W, floorY, W * 3, H * 0.30 + H);
      // perspective lines running to a vanishing point
      ctx.strokeStyle = 'rgba(0,0,0,0.10)';
      ctx.lineWidth = 2;
      for (let i = -5; i <= 5; i += 1) {
        const bx = W / 2 + i * (W * 0.16);
        ctx.beginPath();
        ctx.moveTo(W / 2 + i * (W * 0.02), floorY);
        ctx.lineTo(bx, H * 1.3);
        ctx.stroke();
      }
      // baseboard: the wall/floor separation
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(-W, floorY - 10, W * 3, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(-W, floorY, W * 3, 4);
      if (env.features.includes('classroom')) classroomDesks(ctx, W, H);
    }
    if (env.features.includes('river')) riverOrLake(ctx, W, H, 'river', time);
    else if (env.features.includes('lake')) riverOrLake(ctx, W, H, 'lake', time);
    else if (env.features.includes('street')) street(ctx, W, H, time, lighting === 'night');
    else if (!env.indoor) {
      ctx.fillStyle = '#6ab04c';
      ctx.fillRect(-W, H * 0.78, W * 3, H * 0.22);
    }
    if (env.features.includes('flowers')) {
      for (let i = 0; i < 40; i += 1) {
        const fx = ((i * 60 - cameraX * 0.5) % (W + 60) + (W + 60)) % (W + 60) - 30;
        const fy = H * (0.80 + (i % 4) * 0.04);
        ctx.fillStyle = i % 3 === 0 ? '#ff7aa8' : i % 3 === 1 ? '#ffe066' : '#ffffff';
        ctx.beginPath(); ctx.arc(fx, fy, 4 * s, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // ---- foreground (fast parallax, never over the faces: kept low) ----
  if (!hidden.includes('foreground')) {
    const off = px(0.9);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let i = 0; i < 22; i += 1) {
      const fx = ((i * 90 - off) % (W + 120) + (W + 120)) % (W + 120) - 60;
      ctx.beginPath();
      ctx.moveTo(fx, H);
      ctx.quadraticCurveTo(fx + 8 * s, H - 34 * s, fx + 16 * s, H - 60 * s);
      ctx.quadraticCurveTo(fx + 22 * s, H - 26 * s, fx + 26 * s, H);
      ctx.closePath();
      ctx.fill();
    }
  }

  // ---- weather ----
  if (!hidden.includes('particles') && weather !== 'none') {
    particles(ctx, W, H, weather, time, intensity, options.protect);
  }

  ctx.restore();

  // ---- lighting tint ----
  const tint = LIGHT_TINT[lighting];
  if (tint) {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, W, H);
  }
  return env;
}
