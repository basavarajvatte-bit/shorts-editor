// paris-mega.js - 40 s Paris baby show: 10 chapters of 4 s, one effect every 0.4 s.
// The three sound effects (music, sound effects, voice-over) are not here: the recorder is video only.
export const PARIS_MEGA_SAMPLE = String.raw`function createAnime(api) {
  api.createScene('Paris 100', { start: 0, end: 40 });
}

const W = 1280, H = 720, PI = Math.PI;
const NAMES = [
  ['Rim light','Backlight','God rays','Golden hour','Moonlight','Spotlight','Neon glow','Lens flare','Light flicker','Color temperature'],
  ['Contact shadow','Drop shadow','Ambient occlusion','Depth of field','Background blur','Parallax','Atmospheric haze','Layered depth','Vignette','Silhouette'],
  ['Zoom in','Zoom out','Camera pan','Camera tilt','Dolly zoom','Tracking shot','Camera shake','Close-up','Low angle','Slow orbit'],
  ['Squash and stretch','Anticipation','Follow-through','Overlapping action','Ease in out','Secondary motion','Motion arcs','Exaggeration','Bounce physics','Idle breathing'],
  ['Eye blink','Eye tracking','Lip sync','Facial expressions','Hair physics','Cloth wiggle','Inverse kinematics','Weight shift','Hand gestures','Walk cycle'],
  ['Sparkles','Fireflies','Rain','Snowfall','Falling leaves','Bubbles','Smoke puffs','Fire embers','Confetti burst','Dust motes'],
  ['Moving clouds','Rainbow','Fog','Lightning strike','Starry night','Sunset gradient','Water ripples','Swaying grass','Flying birds','City traffic'],
  ['Color grading','Cel shading','Bold outlines','Pastel palette','High contrast','Film grain','Watercolor look','Pixel art','Comic halftone','Chromatic aberration'],
  ['Fade in','Cross dissolve','Wipe transition','Iris out','Whip pan','Slow motion','Speed ramp','Freeze frame','Motion blur','Match cut'],
  ['Kinetic typography','Title intro','Captions','Speech bubble','Emoji pop','Beat sync','End card']
];
let layers = null;
function makeLayers() {
  const c = (w, h) => { const cv = new OffscreenCanvas(w, h); return { cv: cv, g: cv.getContext('2d') }; };
  return { bg: c(W, H), fg: c(W, H), all: c(W, H), tmp: c(W, H), small: c(160, 90), tint: c(W, H) };
}
const rnd = (i) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
const clamp = (v) => Math.max(0, Math.min(1, v));
function oval(g, x, y, rx, ry, c, rot) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot || 0, 0, PI * 2); g.fill(); }
function line(g, pts, c, w) {
  g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke();
}
function glow(g, x, y, r, rgb, a) {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); q.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
}
function fill(g, color, mode, a) {
  g.save(); g.globalCompositeOperation = mode || 'source-over'; g.globalAlpha = a === undefined ? 1 : a;
  g.fillStyle = color; g.fillRect(0, 0, W, H); g.restore();
}
function grad(g, y0, y1, stops) {
  const q = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => q.addColorStop(i / (stops.length - 1), s));
  return q;
}
function text(g, str, x, y, size, color) {
  g.font = 'bold ' + size + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = size / 6; g.strokeStyle = '#2a1830'; g.strokeText(str, x, y);
  g.fillStyle = color; g.fillText(str, x, y);
}
// soft blur that also works on iPad: draw small, then stretch
function soft(src, dst) {
  const s = layers.small;
  s.g.clearRect(0, 0, 160, 90); s.g.drawImage(src, 0, 0, 160, 90);
  dst.drawImage(s.cv, 0, 0, W, H);
}

// ---- background: sky, city, tower. drift moves far and near parts differently ----
function background(g, t, on) {
  const drift = on('Parallax') ? Math.sin(t * 2) * 60 : 0;
  let sky = ['#5b5fc7', '#f29ac0', '#ffd9a0'];
  if (on('Sunset gradient')) sky = ['#3a1c71', '#d76d77', '#ffaf7b'];
  if (on('Golden hour')) sky = ['#c8702a', '#ffb648', '#ffe29a'];
  if (on('Moonlight') || on('Starry night')) sky = ['#07102e', '#1d2b5c', '#46528a'];
  g.fillStyle = grad(g, 0, 600, sky); g.fillRect(0, 0, W, H);
  if (on('Starry night') || on('Moonlight')) for (let i = 0; i < 90; i++) oval(g, rnd(i) * W, rnd(i + 200) * 420, 2 + Math.sin(t * 6 + i), 2 + Math.sin(t * 6 + i), '#ffffff');
  const moon = on('Moonlight');
  glow(g, 1080, 140, 230, moon ? '150,180,255' : '255,220,150', 0.5);
  oval(g, 1080, 140, 55, 55, moon ? '#dfe8ff' : '#fff3c4');
  if (moon) oval(g, 1105, 122, 46, 46, sky[0]);
  const speed = on('Moving clouds') ? 260 : 18;
  for (let i = 0; i < 5; i++) {
    const cx = (i * 300 + t * speed + drift * 0.3) % 1500 - 100, cy = 80 + (i % 3) * 55;
    oval(g, cx, cy, 70, 24, 'rgba(255,255,255,0.8)'); oval(g, cx + 40, cy - 14, 44, 22, 'rgba(255,255,255,0.8)');
  }
  for (let i = -1; i < 14; i++) {
    const x = i * 102 + drift * 0.6, h = 60 + ((i + 13) * 37) % 70;
    g.fillStyle = '#8a6a9c'; g.fillRect(x, 580 - h, 92, h);
    g.fillStyle = '#ffe08a'; for (let k = 0; k < 3; k++) g.fillRect(x + 14 + k * 26, 594 - h, 10, 14);
  }
  g.fillStyle = '#6fbf63'; g.fillRect(0, 580, W, 140);
  oval(g, 820 + drift, 665, 330, 48, '#e6d3b0');
  const TX = 300 + drift, IRON = '#5a3b2e';
  const half = (y) => 12 + 210 * Math.pow((y - 70) / 550, 2);
  for (const s of [-1, 1]) { const pts = []; for (let y = 70; y <= 620; y += 22) pts.push(TX + s * half(y), y); line(g, pts, IRON, 12); }
  for (let y = 100; y < 520; y += 42) {
    line(g, [TX - half(y), y, TX + half(y + 42), y + 42], IRON, 3);
    line(g, [TX + half(y), y, TX - half(y + 42), y + 42], IRON, 3);
  }
  for (const y of [220, 370, 500]) line(g, [TX - half(y) - 14, y, TX + half(y) + 14, y], IRON, 14);
  g.strokeStyle = IRON; g.lineWidth = 12; g.beginPath(); g.ellipse(TX, 625, 105, 90, 0, PI, PI * 2); g.stroke();
  line(g, [TX, 70, TX, 24], IRON, 6);
  const neon = on('Neon glow'), flick = on('Light flicker');
  for (let i = 0; i < 14; i++) {
    const y = 90 + (i * 47) % 500, lx = TX + (i % 2 ? 1 : -1) * half(y);
    const lit = flick ? Math.sin(t * 40 + i * 3) > 0 : Math.sin(t * 5 + i * 1.9) > 0.2;
    if (lit || neon) { glow(g, lx, y, neon ? 45 : 28, neon ? (i % 2 ? '0,255,230' : '255,0,200') : '255,230,120', 0.85); oval(g, lx, y, 5, 5, '#ffffff'); }
  }
  if (neon) for (const s of [-1, 1]) { const pts = []; for (let y = 70; y <= 620; y += 22) pts.push(TX + s * half(y), y); line(g, pts, '#4ffff0', 4); }
  if (on('Rainbow')) ['#ff4d4d', '#ff9f40', '#ffe040', '#4dd860', '#4da6ff', '#9966ff'].forEach((c, i) => {
    g.strokeStyle = c; g.globalAlpha = 0.6; g.lineWidth = 18; g.beginPath(); g.arc(760, 620, 480 - i * 18, PI, PI * 2); g.stroke(); g.globalAlpha = 1;
  });
  if (on('Water ripples')) {
    g.fillStyle = '#3f8fd0'; g.fillRect(0, 610, W, 110);
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3;
    for (let i = 0; i < 5; i++) { const k = (t * 1.5 + i / 5) % 1; g.beginPath(); g.ellipse(820, 670, 60 + k * 320, 10 + k * 45, 0, 0, PI * 2); g.stroke(); }
  }
  if (on('Swaying grass')) for (let i = 0; i < 160; i++) { const x = i * 8, s = Math.sin(t * 7 + i * 0.3) * 18; line(g, [x, 720, x + s * 0.4, 690, x + s, 660 + rnd(i) * 30], '#2f8f3a', 4); }
  if (on('Flying birds')) for (let i = 0; i < 7; i++) { const x = (t * 420 + i * 90) % 1500 - 100, y = 130 + rnd(i) * 130, f = Math.sin(t * 14 + i) * 14; line(g, [x - 22, y - f, x, y, x + 22, y - f], '#2a1e30', 5); }
  if (on('City traffic')) for (let i = 0; i < 6; i++) {
    const dir = i % 2 ? 1 : -1, x = ((t * 350 * dir + i * 260) % 1500 + 1500) % 1500 - 100, y = 582 + (i % 2) * 22;
    g.fillStyle = ['#e8445a', '#ffd23f', '#3f8ef0'][i % 3]; g.fillRect(x, y, 80, 22); g.fillRect(x + 16, y - 16, 44, 18);
    oval(g, x + 18, y + 24, 10, 10, '#222'); oval(g, x + 62, y + 24, 10, 10, '#222');
    glow(g, x + (dir > 0 ? 84 : -4), y + 10, 26, '255,240,180', 0.8);
  }
}

// ---- the baby; (x, y) is at the feet ----
function baby(g, b) {
  const SKIN = '#ffd1ad', SHADE = '#eeb08a';
  g.save(); g.translate(b.x, b.y); g.scale(b.sc, b.sc);
  g.translate(0, -95); g.rotate(b.rot || 0); g.translate(0, 95);
  g.scale(b.sx || 1, b.sy || 1);
  const sway = b.sway || 0;
  const feet = b.feet || [[-36, -8], [36, -8]];
  feet.forEach((f, i) => {
    const s = i ? 1 : -1;
    line(g, [s * 22 + sway, -68, (s * 22 + sway + f[0]) / 2 + s * 12, (-68 + f[1]) / 2 - 4, f[0], f[1]], SKIN, 27);
    oval(g, f[0] + s * 8, f[1] + 4, 22, 13, '#e8445a');
  });
  const hands = b.hands || [[-88, -100], [88, -100]];
  hands.forEach((h, i) => {
    const s = i ? 1 : -1;
    line(g, [s * 34 + sway, -122, (s * 34 + h[0]) / 2 + s * 14, (h[1] - 122) / 2 + 12, h[0], h[1]], SKIN, 23);
    oval(g, h[0], h[1], 15, 15, SKIN);
    if (b.fingers) for (let k = -1; k <= 1; k++) line(g, [h[0], h[1], h[0] + k * 14, h[1] - 24 - (k === 0 ? 8 : 0)], SKIN, 8);
  });
  const br = b.breath || 0, w = b.cloth || 0;
  oval(g, sway, -105, 47 + br, 54 + br, '#4fb6e8');
  g.fillStyle = '#4fb6e8'; g.beginPath(); g.moveTo(sway - 44, -96);
  for (let i = 0; i <= 8; i++) g.lineTo(sway - 46 + i * 11.5, -72 + Math.sin(i * 1.7 + w) * (w ? 12 : 0));
  g.lineTo(sway + 44, -96); g.fill();
  oval(g, sway, -62, 44, 24, '#ffffff');
  oval(g, sway, -105, 11, 11, '#ffe066');
  const hx = sway * 0.4 + (b.headX || 0), hy = -200 + (b.headY || 0) - br;
  oval(g, hx - 70, hy + 6, 15, 18, SHADE); oval(g, hx + 70, hy + 6, 15, 18, SHADE);
  oval(g, hx, hy, 74, 68, SKIN);
  const hair = b.hair || 0;
  g.strokeStyle = '#7a4a24'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(hx - 4, hy - 64); g.quadraticCurveTo(hx - 14 + hair * 0.5, hy - 108, hx + 18 + hair, hy - 96); g.quadraticCurveTo(hx + 32 + hair, hy - 84, hx + 10 + hair, hy - 82); g.stroke();
  const mood = b.mood || 'happy', look = b.look || [0, 0];
  [-1, 1].forEach((s) => {
    const ex = hx + s * 27;
    if (b.blink) line(g, [ex - 12, hy - 4, ex + 12, hy - 4], '#3a2418', 5);
    else {
      if (b.look) oval(g, ex, hy - 4, 18, 20, '#ffffff');
      oval(g, ex + look[0], hy - 4 + look[1], b.look ? 10 : 14, b.look ? 12 : 17, '#3a2418');
      oval(g, ex + look[0] - 4, hy - 10 + look[1], 5, 5, '#ffffff');
    }
    const tilt = mood === 'angry' ? -s * 9 : mood === 'sad' ? s * 8 : 0;
    line(g, [ex - 12, hy - 32 - tilt, ex + 12, hy - 32 + tilt], '#b9805a', 4);
    oval(g, hx + s * 49, hy + 22, 14, 9, 'rgba(255,100,110,0.45)');
  });
  oval(g, hx, hy + 14, 7, 5, SHADE);
  if (b.mouth !== undefined) oval(g, hx, hy + 36, 15, 3 + b.mouth * 15, '#8c2f3d');
  else if (mood === 'surprised') oval(g, hx, hy + 37, 12, 15, '#8c2f3d');
  else if (mood === 'sad' || mood === 'angry') line(g, [hx - 17, hy + 42, hx, hy + 33, hx + 17, hy + 42], '#8c2f3d', 5);
  else { oval(g, hx, hy + 34, 18, 12, '#8c2f3d'); oval(g, hx, hy + 40, 10, 5, '#ff8c9c'); }
  g.restore();
}

function dancePose(t) {
  const beat = t * 2 * PI * 1.6;
  const a = Math.max(0, Math.sin(beat / 2)), c = Math.max(0, -Math.sin(beat / 2)), sw = Math.sin(beat / 2) * 16;
  return { x: 820, y: 660 - a * 30 - c * 30, sc: 1.25, sway: sw, rot: Math.sin(beat / 2) * 0.12,
    feet: [[-36 - a * 50, -8 - a * 40], [36 + c * 50, -8 - c * 40]],
    hands: [[-92 + sw, -135 - Math.sin(beat) * 60], [92 + sw, -135 + Math.sin(beat) * 60]] };
}

// which baby pose for this moment
function pose(t, ch, i, p, name) {
  let b = dancePose(t);
  if (ch === 0) b = { x: 440, y: 364, sc: 0.62, hands: [[-88, -100], [80 + Math.sin(t * 9) * 16, -185]] };
  if (ch === 0 && (name === 'Spotlight' || name === 'Rim light' || name === 'Backlight')) b = { x: 820, y: 660, sc: 1.25, hands: [[-88, -100], [80 + Math.sin(t * 9) * 16, -185]] };
  if (ch === 1 && t < 6.4) {
    const k = clamp((t - 4) / 2.4);
    b = { x: 440 + 380 * k, y: 364 + 296 * k * k - Math.sin(k * PI) * 190, sc: 0.62 + 0.63 * k, rot: k * k * (3 - 2 * k) * PI * 2, hands: [[-98, -180], [98, -180]] };
  }
  if (ch === 3) {
    b = { x: 820, y: 660, sc: 1.25 };
    if (i === 0) { const s = Math.sin(p * PI * 2) * 0.3; b.sx = 1 - s; b.sy = 1 + s; }
    if (i === 1) { b.sy = 1 - Math.sin(p * PI) * 0.35; b.sx = 1 + Math.sin(p * PI) * 0.25; }
    if (i === 2) { b.rot = Math.sin(p * PI * 4) * (1 - p) * 0.35; b.hair = Math.sin(p * PI * 4) * 28; }
    if (i === 3) { b.sway = Math.sin(p * PI * 2) * 26; b.hands = [[-90, -110 + Math.sin(p * PI * 2 - 1) * 70], [90, -110 + Math.sin(p * PI * 2 - 2) * 70]]; b.hair = Math.sin(p * PI * 2 - 2.5) * 24; }
    if (i === 4) b.x = 640 + 360 * (p * p * (3 - 2 * p));
    if (i === 5) { b.y = 660 - Math.abs(Math.sin(p * PI * 2)) * 50; b.hair = Math.cos(p * PI * 4) * 30; b.cloth = t * 14; }
    if (i === 6) { b.x = 620 + 400 * p; b.y = 660 - Math.sin(p * PI) * 260; }
    if (i === 7) { const k = Math.sin(p * PI); b.sy = 1 + k * 0.7; b.sx = 1 - k * 0.3; b.mood = 'surprised'; }
    if (i === 8) b.y = 660 - Math.abs(Math.sin(p * PI * 3)) * 220 * (1 - p);
    if (i === 9) b.breath = Math.sin(p * PI * 4) * 7;
  }
  if (ch === 4) {
    b = { x: 820, y: 660, sc: 1.35 };
    if (i === 0) b.blink = Math.sin(p * PI * 6) > 0;
    if (i === 1) { const bx = Math.cos(p * PI * 2), by = Math.sin(p * PI * 2); b.look = [bx * 8, by * 8]; b.ball = [820 + bx * 300, 380 + by * 180]; }
    if (i === 2) b.mouth = Math.abs(Math.sin(p * PI * 7));
    if (i === 3) b.mood = ['happy', 'sad', 'angry', 'surprised'][Math.min(3, Math.floor(p * 4))];
    if (i === 4) b.hair = Math.sin(p * PI * 6) * 36;
    if (i === 5) b.cloth = p * 30;
    if (i === 6) { const tx = 180 + Math.sin(p * PI * 2) * 30, ty = -150 + Math.cos(p * PI * 2) * 90; b.hands = [[-88, -100], [tx, ty]]; b.ball = [820 + tx * 1.35, 660 + ty * 1.35]; }
    if (i === 7) { b.sway = Math.sin(p * PI * 2) * 40; b.rot = Math.sin(p * PI * 2) * 0.1; }
    if (i === 8) { b.fingers = true; b.hands = [[-110, -170 + Math.sin(p * PI * 4) * 30], [110, -170 - Math.sin(p * PI * 4) * 30]]; }
    if (i === 9) { const s = Math.sin(p * PI * 4); b.x = 660 + p * 300; b.feet = [[-20 + s * 40, -8 - Math.max(0, s) * 34], [20 - s * 40, -8 - Math.max(0, -s) * 34]]; b.hands = [[-70 - s * 30, -90], [70 - s * 30, -90]]; }
  }
  if (b.blink === undefined) b.blink = (t % 2.4) > 2.28;
  return b;
}

function particles(g, t, on) {
  if (on('Sparkles')) for (let i = 0; i < 45; i++) { const x = 500 + rnd(i) * 650, y = 200 + rnd(i + 9) * 450, s = Math.max(0, Math.sin(t * 9 + i)) * 18; line(g, [x - s, y, x + s, y], '#fff6b0', 3); line(g, [x, y - s, x, y + s], '#fff6b0', 3); }
  if (on('Fireflies')) for (let i = 0; i < 35; i++) glow(g, rnd(i) * W + Math.sin(t * 2 + i) * 50, 250 + rnd(i + 5) * 420 + Math.cos(t * 3 + i) * 30, 22, '210,255,90', 0.9);
  if (on('Rain')) for (let i = 0; i < 220; i++) { const x = rnd(i) * 1400, y = (rnd(i + 3) * H + t * 1100) % H; line(g, [x, y, x - 8, y + 28], 'rgba(190,220,255,0.75)', 2); }
  if (on('Snowfall')) for (let i = 0; i < 180; i++) oval(g, rnd(i) * W + Math.sin(t * 2 + i) * 25, (rnd(i + 3) * H + t * 120) % H, 3 + rnd(i + 7) * 5, 3 + rnd(i + 7) * 5, '#ffffff');
  if (on('Falling leaves')) for (let i = 0; i < 45; i++) oval(g, rnd(i) * W + Math.sin(t * 3 + i) * 60, (rnd(i + 3) * H + t * 190) % H, 18, 8, ['#e8892f', '#c8452f', '#e8c22f'][i % 3], t * 3 + i);
  if (on('Bubbles')) for (let i = 0; i < 35; i++) { const x = rnd(i) * W + Math.sin(t * 2 + i) * 20, y = H - (rnd(i + 3) * H + t * 200) % H, r = 10 + rnd(i + 7) * 26; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.stroke(); oval(g, x - r * 0.35, y - r * 0.35, r * 0.18, r * 0.18, '#ffffff'); }
  if (on('Smoke puffs')) for (let i = 0; i < 24; i++) { const k = (t * 0.8 + i / 24) % 1; oval(g, 820 + (i % 2 ? 1 : -1) * (80 + k * 160) + rnd(i) * 40, 650 - k * 190, 18 + k * 55, 18 + k * 55, 'rgba(225,225,230,' + 0.6 * (1 - k) + ')'); }
  if (on('Fire embers')) for (let i = 0; i < 90; i++) { const k = (t * 0.6 + rnd(i)) % 1; glow(g, rnd(i + 3) * W + Math.sin(t * 5 + i) * 20, H - k * 500, 12 * (1 - k) + 3, '255,110,20', 1 - k); }
  if (on('Confetti burst')) for (let i = 0; i < 140; i++) { const k = (t * 1.2) % 1, a = rnd(i) * PI * 2, d = (120 + rnd(i + 3) * 500) * Math.sqrt(k); g.fillStyle = ['#ff5c7a', '#ffe066', '#5ce1e6', '#8aff80'][i % 4]; g.fillRect(820 + Math.cos(a) * d, 340 + Math.sin(a) * d + k * k * 260, 11, 18); }
  if (on('Dust motes')) for (let i = 0; i < 130; i++) oval(g, (rnd(i) * W + t * 25) % W, rnd(i + 3) * H + Math.sin(t + i) * 30, 2.5, 2.5, 'rgba(255,240,200,0.75)');
}

// ---- one finished frame (before camera and style) ----
function compose(t, on, ch, i, p, name) {
  const bg = layers.bg.g, fg = layers.fg.g, g = layers.all.g;
  bg.clearRect(0, 0, W, H); fg.clearRect(0, 0, W, H); g.clearRect(0, 0, W, H);
  background(bg, t, on);
  if (on('Background blur') || on('Depth of field')) soft(layers.bg.cv, g); else g.drawImage(layers.bg.cv, 0, 0);
  if (on('Atmospheric haze')) fill(g, 'rgba(220,225,255,0.45)');
  if (on('Fog')) for (let k = 0; k < 14; k++) oval(g, (rnd(k) * 1500 + t * 90) % 1500 - 100, 420 + rnd(k + 4) * 220, 220, 70, 'rgba(235,240,250,0.35)');
  const b = pose(t, ch, i, p, name);
  if (on('God rays')) for (let k = 0; k < 7; k++) {
    const a = PI * 0.56 + k * 0.13 + Math.sin(t + k) * 0.03;
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,230,170,0.14)'; g.beginPath(); g.moveTo(1080, 140);
    g.lineTo(1080 + Math.cos(a - 0.03) * 900, 140 + Math.sin(a - 0.03) * 900); g.lineTo(1080 + Math.cos(a + 0.03) * 900, 140 + Math.sin(a + 0.03) * 900); g.fill(); g.restore();
  }
  if (on('Backlight')) glow(g, b.x, b.y - 180, 330, '255,240,200', 0.95);
  // shadows
  if (b.y > 500) {
    const near = clamp(1 - (660 - b.y) / 320);
    g.save(); g.translate(b.x, 668); g.scale(1, 0.22);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 130); q.addColorStop(0, 'rgba(40,20,30,' + 0.55 * near + ')'); q.addColorStop(1, 'rgba(40,20,30,0)');
    g.fillStyle = q; g.fillRect(-130, -130, 260, 260); g.restore();
    if (on('Contact shadow')) { oval(g, b.x - 46, 663, 36, 9, 'rgba(0,0,0,0.6)'); oval(g, b.x + 46, 663, 36, 9, 'rgba(0,0,0,0.6)'); }
    if (on('Ambient occlusion')) oval(g, b.x, 662, 80, 14, 'rgba(0,0,0,0.5)');
  }
  baby(fg, b);
  const tint = (color) => { const c = layers.tint.g; c.clearRect(0, 0, W, H); c.drawImage(layers.fg.cv, 0, 0); fill(c, color, 'source-in'); return layers.tint.cv; };
  if (on('Drop shadow')) { g.globalAlpha = 0.45; g.drawImage(tint('#1a0f22'), 34, 24); g.globalAlpha = 1; }
  if (on('Rim light')) { const c = tint('#fff7c0'); [[-9, 0], [9, 0], [0, -9]].forEach((o) => g.drawImage(c, o[0], o[1])); }
  if (on('Motion blur')) for (let k = 4; k >= 1; k--) { g.globalAlpha = 0.14; g.drawImage(layers.fg.cv, -k * 45, 0); g.globalAlpha = 1; }
  if (on('Silhouette')) g.drawImage(tint('#1a0f22'), 0, 0); else g.drawImage(layers.fg.cv, 0, 0);
  if (b.ball) { glow(g, b.ball[0], b.ball[1], 40, '255,90,90', 0.8); oval(g, b.ball[0], b.ball[1], 20, 20, '#e8334a'); }
  if (on('Motion arcs')) { g.setLineDash([14, 14]); g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); g.moveTo(620, 540); g.quadraticCurveTo(820, 20, 1020, 540); g.stroke(); g.setLineDash([]); }
  if (on('Layered depth')) for (let k = 0; k < 9; k++) { const x = k * 170 + Math.sin(t * 2) * 90; oval(g, x, 740, 110, 80, '#1f4a2c'); oval(g, x + 60, 700, 34, 34, '#d8467a'); }
  if (on('Spotlight')) { const q = g.createRadialGradient(b.x, b.y - 130, 90, b.x, b.y - 130, 380); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,10,0.9)'); fill(g, q); }
  if (on('Moonlight')) fill(g, '#7f97e8', 'multiply');
  if (on('Golden hour')) fill(g, '#ffa63a', 'multiply', 0.35);
  if (on('Color temperature')) fill(g, p < 0.5 ? '#3a8cff' : '#ff8a2a', 'overlay', 0.65);
  if (on('Lens flare')) [0, 0.3, 0.55, 0.8, 1.15].forEach((k, n) => glow(g, 1080 - k * 640 + Math.sin(t * 3) * 40, 140 + k * 320, [220, 60, 30, 90, 45][n], n % 2 ? '120,255,200' : '255,190,120', 0.7));
  particles(g, t, on);
  if (on('Lightning strike') && Math.sin(p * PI * 5) > 0) { line(g, [900, 0, 840, 170, 930, 210, 820, 430, 880, 440, 800, 600], '#ffffff', 9); glow(g, 840, 250, 420, '190,200,255', 0.8); }
  if (on('Vignette')) { const q = g.createRadialGradient(640, 360, 250, 640, 360, 760); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,0.85)'); fill(g, q); }
  return b;
}

function camera(ctx, src, on, t, p, b) {
  let z = 1, fx = 640, fy = 360, rot = 0, dx = 0, dy = 0;
  const hill = Math.sin(p * PI);
  if (on('Zoom in')) { z = 1 + p * 0.8; fx = 820; fy = 450; }
  if (on('Zoom out')) { z = 1.8 - p * 0.8; fx = 820; fy = 450; }
  if (on('Camera pan')) { z = 1.6; fx = 400 + p * 480; fy = 450; }
  if (on('Camera tilt')) { z = 1.6; fx = 700; fy = 225 + p * 270; }
  if (on('Tracking shot') || on('Match cut')) { z = 1.6; fx = b.x; fy = b.y - 150; }
  if (on('Camera shake')) { z = 1.1; dx = Math.sin(t * 90) * 22; dy = Math.cos(t * 75) * 18; }
  if (on('Close-up')) { z = 2.6; fx = b.x; fy = b.y - 250; }
  if (on('Low angle')) { z = 1.25; fx = 760; fy = 500; }
  if (on('Slow orbit')) { z = 1.3; rot = Math.sin(p * PI * 2) * 0.09; fx = 640 + Math.sin(p * PI * 2) * 140; }
  if (on('Whip pan')) dx = Math.sin(p * PI * 2) * 500 * hill;
  fx = Math.max(640 / z, Math.min(W - 640 / z, fx)); fy = Math.max(360 / z, Math.min(H - 360 / z, fy));
  ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  if (on('Dolly zoom')) {
    // background grows while the baby stays the same size
    const k = 1 + p * 0.7;
    ctx.translate(820, 500); ctx.scale(k, k); ctx.translate(-820, -500); ctx.drawImage(layers.bg.cv, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layers.fg.cv, 0, 0);
  } else if (on('Low angle')) {
    // wider at the bottom, narrow at the top
    for (let y = 0; y < H; y += 8) { const k = 0.8 + 0.5 * (y / H); ctx.drawImage(src, 0, y, W, 8, 760 - 760 * k, y, W * k, 9); }
  } else {
    ctx.translate(640 + dx, 360 + dy); ctx.rotate(rot); ctx.scale(z, z); ctx.translate(-fx, -fy); ctx.drawImage(src, 0, 0);
    if (on('Whip pan')) for (let k = 1; k < 6; k++) { ctx.globalAlpha = 0.18 * hill; ctx.drawImage(src, k * 50, 0); }
  }
  ctx.restore();
}

function style(ctx, src, on, t, p) {
  const copy = () => { const c = layers.tmp.g; c.clearRect(0, 0, W, H); c.drawImage(ctx.canvas, 0, 0); return layers.tmp.cv; };
  if (on('Color grading')) { fill(ctx, '#ff9a3c', 'soft-light', 0.9); fill(ctx, '#0a5a6a', 'lighten', 0.35); }
  if (on('Cel shading')) { const s = layers.small; s.g.clearRect(0, 0, 160, 90); s.g.drawImage(ctx.canvas, 0, 0, 160, 90);
    const d = s.g.getImageData(0, 0, 160, 90).data;
    for (let y = 0; y < 90; y++) for (let x = 0; x < 160; x++) { const n = (y * 160 + x) * 4, l = (d[n] + d[n + 1] + d[n + 2]) / 3;
      if (l < 190) { ctx.fillStyle = l < 110 ? 'rgba(20,0,50,0.45)' : 'rgba(20,0,50,0.2)'; ctx.fillRect(x * 8, y * 8, 8, 8); } } }
  if (on('Bold outlines')) { const c = copy(); ctx.save(); ctx.globalCompositeOperation = 'difference'; ctx.drawImage(c, 5, 5);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); const edge = layers.tint.g; edge.clearRect(0, 0, W, H); edge.drawImage(ctx.canvas, 0, 0);
    ctx.drawImage(c, 0, 0); ctx.save(); ctx.globalCompositeOperation = 'multiply'; for (let k = 0; k < 3; k++) ctx.drawImage(layers.tint.cv, 0, 0); ctx.restore(); }
  if (on('Pastel palette')) { fill(ctx, '#888888', 'saturation', 0.35); fill(ctx, '#ffd9ec', 'screen', 0.6); }
  if (on('High contrast')) { const c = copy(); ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(c, 0, 0); ctx.drawImage(c, 0, 0); ctx.restore(); }
  if (on('Film grain')) { fill(ctx, '#a08a60', 'color', 0.4); const n = Math.floor(t * 30); for (let k = 0; k < 2500; k++) { ctx.fillStyle = k % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)'; ctx.fillRect(rnd(k + n) * W, rnd(k * 3 + n) * H, 3, 3); } }
  if (on('Watercolor look')) { const c = copy(); ctx.save(); ctx.globalAlpha = 0.3; for (let k = 0; k < 4; k++) ctx.drawImage(c, Math.cos(k * 1.6) * 9, Math.sin(k * 1.6) * 9); ctx.restore();
    for (let k = 0; k < 40; k++) oval(ctx, rnd(k) * W, rnd(k + 8) * H, 90, 60, ['rgba(120,180,255,0.1)', 'rgba(255,140,180,0.1)', 'rgba(255,255,255,0.13)'][k % 3]); }
  if (on('Pixel art')) { const s = layers.small; s.g.clearRect(0, 0, 160, 90); s.g.drawImage(ctx.canvas, 0, 0, 160, 90); ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(s.cv, 0, 0, W, H); ctx.restore(); }
  if (on('Comic halftone')) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgba(90,40,110,0.45)';
    for (let y = 0; y < H; y += 16) for (let x = (y / 16 % 2) * 8; x < W; x += 16) { ctx.beginPath(); ctx.arc(x, y, 2 + 3 * (y / H), 0, PI * 2); ctx.fill(); } ctx.restore(); }
  if (on('Chromatic aberration')) { const c = copy(), k = layers.tint.g; const parts = ['#ff0000', '#00ff00', '#0000ff'];
    ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    parts.forEach((color, n) => { k.clearRect(0, 0, W, H); k.drawImage(c, 0, 0); fill(k, color, 'multiply'); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(layers.tint.cv, (n - 1) * 14, 0); });
    ctx.restore(); }
}

function overlay(ctx, on, t, p, b) {
  const pop = 1 + Math.sin(clamp(p * 2) * PI) * 0.4;
  if (on('Kinetic typography')) 'DANCE!'.split('').forEach((c, k) => text(ctx, c, 420 + k * 90, 150 + Math.sin(t * 9 + k) * 45, 100 + Math.sin(t * 9 + k) * 20, ['#ffe066', '#ff5c7a', '#5ce1e6'][k % 3]));
  if (on('Title intro')) { const k = clamp(p * 2.5); text(ctx, 'BABY IN PARIS', -500 + 1140 * (1 - Math.pow(1 - k, 3)), 140, 90, '#ffffff'); }
  if (on('Captions')) { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(290, 610, 700, 70); text(ctx, 'Paris me baby ka dance!', 640, 645, 42, '#ffffff'); }
  if (on('Speech bubble')) { oval(ctx, 1060, 250, 160, 80, '#ffffff'); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(960, 300); ctx.lineTo(905, 370); ctx.lineTo(1030, 325); ctx.fill(); ctx.fillStyle = '#2a1830'; ctx.font = 'bold 40px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Bonjour!', 1060, 250); }
  if (on('Emoji pop')) ['😍', '🎉', '💖', '😂', '⭐'].forEach((e, k) => { const s = clamp(p * 3 - k * 0.3); if (s > 0) { ctx.font = Math.round(90 * s * pop) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e, 200 + k * 220, 170 + (k % 2) * 80); } });
  if (on('Beat sync')) { const k = 1 - (t * 1.6) % 1; ctx.strokeStyle = 'rgba(255,255,255,' + k + ')'; ctx.lineWidth = 24 * k; ctx.strokeRect(12, 12, W - 24, H - 24);
    for (let n = 0; n < 24; n++) { const h = 30 + Math.abs(Math.sin(n * 1.3 + Math.floor(t * 3.2))) * 110 * k; ctx.fillStyle = ['#ffe066', '#ff5c7a', '#5ce1e6'][n % 3]; ctx.fillRect(40 + n * 51, H - h, 36, h); } }
  if (on('End card')) { fill(ctx, 'rgba(20,10,35,0.85)'); text(ctx, 'THE END', 640, 300, 130 * Math.min(1, 0.5 + p), '#ffe066'); text(ctx, 'Like  •  Share  •  Follow', 640, 440, 52, '#ffffff'); }
}

function renderAnime(ctx, time, api) {
  if (!layers) layers = makeLayers();
  const t = Math.max(0, Math.min(39.999, time));
  const ch = Math.floor(t / 4), list = NAMES[ch], len = 4 / list.length;
  const i = Math.min(list.length - 1, Math.floor((t - ch * 4) / len)), p = (t - ch * 4) / len - i, name = list[i];
  const on = (n) => n === name;
  // time itself is the effect for these
  let st = t;
  const start = ch * 4 + i * len;
  if (name === 'Slow motion') st = start + p * len * 0.25;
  if (name === 'Speed ramp') st = start + p * p * p * len * 4;
  if (name === 'Freeze frame') st = start + Math.min(p, 0.35) * len;
  let b = compose(st, on, ch, i, p, name);
  camera(ctx, layers.all.cv, on, st, p, b);
  style(ctx, layers.all.cv, on, st, p);
  if (name === 'Cross dissolve') {
    const c = layers.tmp.g; c.clearRect(0, 0, W, H); c.drawImage(ctx.canvas, 0, 0);
    compose(st, (n) => n === 'Moonlight', 0, 0, p, ''); ctx.save(); ctx.globalAlpha = Math.sin(p * PI); ctx.drawImage(layers.all.cv, 0, 0); ctx.restore();
  }
  if (name === 'Wipe transition') { const x = p * W; compose(st, (n) => n === 'Golden hour', 0, 0, p, ''); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, x, H); ctx.clip(); ctx.drawImage(layers.all.cv, 0, 0); ctx.restore(); line(ctx, [x, 0, x, H], '#ffffff', 12); }
  if (name === 'Fade in') fill(ctx, '#000', 'source-over', 1 - p);
  if (name === 'Iris out') { ctx.fillStyle = '#000'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(b.x, b.y - 230, 40 + (1 - p) * 1200, 0, PI * 2, true); ctx.fill('evenodd'); }
  if (name === 'Freeze frame' && p > 0.35) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 36; ctx.strokeRect(18, 18, W - 36, H - 36); }
  if (name === 'Match cut' && p > 0.5) { fill(ctx, '#ffd9a0', 'multiply'); oval(ctx, 640, 200, 70, 70, 'rgba(255,250,220,0.9)'); }
  overlay(ctx, on, t, p, b);
  // effect name, so you can see which one is running
  ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const label = (ch * 10 + i + 1) + '. ' + name;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(16, 16, ctx.measureText(label).width + 28, 48);
  ctx.fillStyle = '#ffffff'; ctx.fillText(label, 30, 40);
}
`;

if (typeof document !== 'undefined') {
  const button = document.getElementById('parisMega');
  if (button) {
    button.addEventListener('click', () => {
      document.getElementById('code').value = PARIS_MEGA_SAMPLE;
      document.getElementById('stop').click();
      document.getElementById('run').click();
      document.getElementById('status').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}
