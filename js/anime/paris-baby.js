// paris-baby.js - a cartoon baby jumps off the Eiffel Tower and dances, behind one button.
export const PARIS_BABY_SAMPLE = String.raw`function createAnime(api) {
  api.createScene('Paris Baby', { start: 0, end: 10 });
}

function renderAnime(ctx, time, api) {
  const W = 1280, H = 720, PI = Math.PI;
  const t = Math.max(0, Math.min(10, time));
  const seg = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const mix = (a, b, k) => a + (b - a) * k;
  const ease = (k) => k * k * (3 - 2 * k);
  const oval = (x, y, rx, ry, c, rot) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, PI * 2); ctx.fill(); };
  const line = (pts, c, w) => {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  };

  // emissive glow (bloom): light is added on top of what is already drawn
  const glow = (x, y, r, rgb, a) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.fill(); ctx.restore();
  };

  // ---- evening sky, clouds, city, grass ----
  const sky = ctx.createLinearGradient(0, 0, 0, 600);
  sky.addColorStop(0, '#5b5fc7'); sky.addColorStop(0.6, '#f29ac0'); sky.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  glow(1080, 140, 230, '255,220,150', 0.6);
  oval(1080, 140, 55, 55, '#fff3c4');
  glow(1080, 140, 85, '255,245,200', 0.5);
  for (let i = 0; i < 5; i++) {
    const cx = (i * 300 + t * 18) % 1500 - 100, cy = 80 + (i % 3) * 55;
    oval(cx, cy, 70, 24, 'rgba(255,255,255,0.8)'); oval(cx + 40, cy - 14, 44, 22, 'rgba(255,255,255,0.8)');
  }
  for (let i = 0; i < 13; i++) {
    const x = i * 102, h = 60 + (i * 37) % 70;
    ctx.fillStyle = '#8a6a9c'; ctx.fillRect(x, 580 - h, 92, h);
    ctx.fillStyle = '#ffe08a';
    for (let k = 0; k < 3; k++) ctx.fillRect(x + 14 + k * 26, 594 - h, 10, 14);
  }
  ctx.fillStyle = '#6fbf63'; ctx.fillRect(0, 580, W, 140);
  oval(820, 665, 330, 48, '#e6d3b0');

  // ---- Eiffel Tower ----
  const TX = 300, IRON = '#5a3b2e';
  const half = (y) => 12 + 210 * Math.pow((y - 70) / 550, 2);
  for (const s of [-1, 1]) {
    const pts = [];
    for (let y = 70; y <= 620; y += 22) pts.push(TX + s * half(y), y);
    line(pts, IRON, 12);
  }
  for (let y = 100; y < 520; y += 42) {
    const a = half(y), b = half(y + 42);
    line([TX - a, y, TX + b, y + 42], IRON, 3);
    line([TX + a, y, TX - b, y + 42], IRON, 3);
  }
  for (const y of [220, 370, 500]) line([TX - half(y) - 14, y, TX + half(y) + 14, y], IRON, 14);
  ctx.strokeStyle = IRON; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.ellipse(TX, 625, 105, 90, 0, PI, PI * 2); ctx.stroke();
  line([TX, 70, TX, 24], IRON, 6);
  for (let i = 0; i < 12; i++) {
    const y = 90 + (i * 47) % 500;
    if (Math.sin(t * 5 + i * 1.9) > 0.2) {
      const lx = TX + (i % 2 ? 1 : -1) * half(y);
      glow(lx, y, 28, '255,230,120', 0.85); oval(lx, y, 5, 5, '#ffffff');
    }
  }
  glow(TX, 24, 50 + Math.sin(t * 4) * 8, '255,240,180', 0.9);

  // ---- volumetric light: soft sun rays that slowly sway ----
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const a = PI * 0.56 + i * 0.13 + Math.sin(t * 0.5 + i) * 0.03, w = 0.022 + (i % 3) * 0.012;
    const ray = ctx.createRadialGradient(1080, 140, 40, 1080, 140, 900);
    ray.addColorStop(0, 'rgba(255,230,170,0.17)'); ray.addColorStop(1, 'rgba(255,230,170,0)');
    ctx.fillStyle = ray; ctx.beginPath(); ctx.moveTo(1080, 140);
    ctx.lineTo(1080 + Math.cos(a - w) * 900, 140 + Math.sin(a - w) * 900);
    ctx.lineTo(1080 + Math.cos(a + w) * 900, 140 + Math.sin(a + w) * 900);
    ctx.fill();
  }
  ctx.restore();

  // ---- where the baby is ----
  // 0-2.5 waves on the tower, 2.5-4.5 jumps, then dances
  const startX = TX + half(370) + 6, startY = 364;
  const jump = seg(2.5, 4.5), dance = t >= 4.9;
  const beat = (t - 4.9) * 2 * PI * 1.6;
  let x = startX, y = startY, sc = 0.62, spin = 0, squash = 1;
  if (t >= 2.5) {
    x = mix(startX, 820, jump);
    y = mix(startY, 660, jump * jump) - Math.sin(jump * PI) * 190;
    sc = mix(0.62, 1.25, ease(jump));
    spin = ease(jump) * PI * 2;
  }
  if (t >= 2.2 && t < 2.5) squash = 1 - 0.25 * Math.sin(seg(2.2, 2.5) * PI / 2);
  if (t >= 4.5 && !dance) squash = 1 - 0.28 * Math.sin(seg(4.5, 4.9) * PI);
  if (dance) {
    x = 820 + Math.sin(beat / 4) * 150;
    y = 660 - Math.abs(Math.sin(beat / 2)) * 34;
    if (t > 8 && t < 8.9) { spin = ease(seg(8, 8.9)) * PI * 2; y -= Math.sin(seg(8, 8.9) * PI) * 110; }
  }

  // shadow on the ground
  if (t >= 3.2) {
    const near = Math.max(0, 1 - (660 - y) / 320);   // higher baby = wider edge, fainter
    const R = sc * (130 - near * 30);
    ctx.save(); ctx.translate(x, 668); ctx.scale(1, 0.22);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, 'rgba(40,20,30,' + 0.5 * near + ')'); g.addColorStop(0.55, 'rgba(40,20,30,' + 0.28 * near + ')'); g.addColorStop(1, 'rgba(40,20,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, PI * 2); ctx.fill(); ctx.restore();
  }

  // ---- particles: sparkle trail behind the jump ----
  if (t > 2.5 && t < 5.4) {
    for (let i = 0; i < 45; i++) {
      const born = 2.5 + i * 2 / 45, age = t - born;
      if (age < 0 || age > 0.9) continue;
      const k = (born - 2.5) / 2;
      const px = mix(startX, 820, k) + Math.sin(i * 7.3) * (20 + age * 50);
      const py = mix(startY, 660, k * k) - Math.sin(k * PI) * 190 - 70 + Math.cos(i * 5.1) * 30 + age * age * 90;
      const fade = 1 - age / 0.9;
      glow(px, py, 18 * fade + 2, '255,220,100', fade);
      oval(px, py, 3 * fade, 3 * fade, '#ffffff');
    }
  }

  // ---- baby (0,0 is at the feet) ----
  const SKIN = '#ffd1ad', SHADE = '#eeb08a', SHIRT = '#4fb6e8';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.translate(0, -95); ctx.rotate(spin + (dance ? Math.sin(beat / 2) * 0.13 : 0)); ctx.translate(0, 95);
  ctx.scale(2 - squash, squash);

  const sway = dance ? Math.sin(beat / 2) * 16 : 0;
  const kickL = dance ? Math.max(0, Math.sin(beat / 2)) : 0;
  const kickR = dance ? Math.max(0, -Math.sin(beat / 2)) : 0;
  const tuck = t > 2.7 && t < 4.3 ? 30 : 0;
  // legs
  for (const [s, k] of [[-1, kickL], [1, kickR]]) {
    const kx = s * (38 + tuck + k * 22), ky = -34 - tuck - k * 20;
    const fx = s * (36 + k * 55), fy = -8 - tuck - k * 45;
    line([s * 22 + sway, -68, kx, ky, fx, fy], SKIN, 27);
    oval(fx + s * 8, fy + 4, 22, 13, '#e8445a');
  }
  // arms
  for (const s of [-1, 1]) {
    let hx = s * 88, hy = -100;
    if (dance) { hx = s * 92 + sway; hy = -135 - Math.sin(beat + (s > 0 ? PI : 0)) * 62; }
    else if (t < 2.2) { if (s > 0) { hx = 82 + Math.sin(t * 9) * 16; hy = -185; } }
    else if (t < 4.5) { hx = s * 98; hy = -180; }
    line([s * 34 + sway, -122, (s * 34 + hx) / 2 + s * 14, (hy - 122) / 2 + 12, hx, hy], SKIN, 23);
    oval(hx, hy, 15, 15, SKIN);
  }
  // body and diaper
  oval(sway, -105, 47, 54, SHIRT);
  oval(sway, -68, 46, 27, '#ffffff');
  line([sway - 38, -82, sway + 38, -82], '#cfe4f3', 5);
  oval(sway, -105, 11, 11, '#ffe066');
  // head
  const hx = sway * 0.4, hy = -200 + (dance ? Math.sin(beat) * 5 : 0);
  oval(hx - 70, hy + 6, 15, 18, SHADE); oval(hx + 70, hy + 6, 15, 18, SHADE);
  oval(hx, hy, 74, 68, SKIN);
  ctx.strokeStyle = '#7a4a24'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx - 4, hy - 64); ctx.quadraticCurveTo(hx - 14, hy - 104, hx + 18, hy - 96); ctx.quadraticCurveTo(hx + 32, hy - 84, hx + 10, hy - 82); ctx.stroke();
  const blink = (t % 2.4) > 2.28;
  for (const s of [-1, 1]) {
    const ex = hx + s * 27;
    if (blink) line([ex - 12, hy - 4, ex + 12, hy - 4], '#3a2418', 5);
    else { oval(ex, hy - 4, 14, 17, '#3a2418'); oval(ex - 4, hy - 10, 5, 5, '#ffffff'); oval(ex + 4, hy + 2, 3, 3, '#ffffff'); }
    line([ex - 12, hy - 30, ex, hy - 35, ex + 12, hy - 30], '#b9805a', 4);
    oval(hx + s * 49, hy + 22, 14, 9, 'rgba(255,100,110,0.45)');
  }
  oval(hx, hy + 14, 7, 5, SHADE);
  if (t > 2.5) { oval(hx, hy + 35, 18, 13, '#8c2f3d'); oval(hx, hy + 41, 11, 6, '#ff8c9c'); }
  else line([hx - 17, hy + 30, hx, hy + 40, hx + 17, hy + 30], '#8c2f3d', 5);
  ctx.restore();

  // ---- landing dust ----
  if (t >= 4.5 && t < 5.2) {
    const k = seg(4.5, 5.2);
    for (let i = 0; i < 10; i++) {
      const a = PI + (i / 9) * PI;
      oval(820 + Math.cos(a) * (60 + k * 150), 660 + Math.sin(a) * k * 60, 18 * (1 - k) + 3, 14 * (1 - k) + 2, 'rgba(255,255,255,0.8)');
    }
  }

  // ---- music notes and confetti while dancing ----
  if (dance) {
    ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.45 + i / 6) % 1;
      ctx.fillStyle = 'rgba(255,255,255,' + (1 - k) + ')';
      ctx.fillText(i % 2 ? '♪' : '♫', 820 + (i % 2 ? 1 : -1) * (190 + (i % 3) * 45) + Math.sin(k * 8) * 18, 520 - k * 300);
    }
    const colors = ['#ff5c7a', '#ffe066', '#5ce1e6', '#8aff80'];
    for (let i = 0; i < 40; i++) {
      const cx = 480 + (i * 131) % 760 + Math.sin(t * 2 + i) * 20;
      const cy = ((t - 4.9) * (90 + (i % 5) * 25) + i * 53) % 640;
      ctx.fillStyle = colors[i % 4]; ctx.fillRect(cx, cy, 9, 15);
    }
    // fireworks particles
    const rgbs = ['255,92,122', '255,224,102', '92,225,230'];
    for (let b = 0; b < 5; b++) {
      const age = t - (5.3 + b * 0.95);
      if (age < 0 || age > 1.3) continue;
      const fx = [640, 960, 540, 1150, 780][b], fy = [170, 250, 110, 340, 140][b], fade = 1 - age / 1.3;
      for (let i = 0; i < 26; i++) {
        const a = i / 26 * PI * 2, d = (i % 2 ? 130 : 90) * (1 - Math.pow(1 - age / 1.3, 3));
        const px = fx + Math.cos(a) * d, py = fy + Math.sin(a) * d + age * age * 35;
        glow(px, py, 11, rgbs[b % 3], fade * 0.6);
        oval(px, py, 4 * fade + 1, 4 * fade + 1, 'rgba(' + rgbs[b % 3] + ',' + fade + ')');
      }
    }
  }
}
`;

if (typeof document !== 'undefined') {
  const button = document.getElementById('parisBaby');
  if (button) {
    button.addEventListener('click', () => {
      document.getElementById('code').value = PARIS_BABY_SAMPLE;
      document.getElementById('stop').click();
      document.getElementById('run').click();
      document.getElementById('status').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}
