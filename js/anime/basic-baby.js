// basic-baby.js - the starting character. Features are added to it one step at a time.
export const BASIC_BABY_SAMPLE = String.raw`function createAnime(api) {
  api.createScene('Basic Baby', { start: 0, end: 5 });
}

// the parts we will improve one by one
const LOOK = { skin: '#ffd1ad', hair: '#4a2c1a', eye: '#2b1b12', shirt: '#4fb6e8', diaper: '#ffffff' };

function renderAnime(ctx, time, api) {
  const W = 1280, H = 720, PI = Math.PI, INK = '#3a2418';
  const part = (x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, PI * 2); ctx.fill(); ctx.stroke(); };
  const dot = (x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, PI * 2); ctx.fill(); };
  ctx.fillStyle = '#f3ecff'; ctx.fillRect(0, 0, W, H);
  dot(640, 640, 180, 24, 'rgba(60,30,80,0.18)');
  const b = Math.sin(time * 3) * 3; // breathing
  // thick soft limb that bends at the knee or elbow, with one outline round it
  const limb = (x1, y1, cx, cy, x2, y2, w1) => {
    ctx.lineCap = 'round';
    for (const [c, w] of [[INK, w1 + 8], [LOOK.skin, w1]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke(); }
  };
  const crease = (x, y, r, from, to) => { ctx.strokeStyle = '#d9977a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r, from * PI, to * PI); ctx.stroke(); };
  for (const s of [-1, 1]) {
    // leg: chubby thigh, knee, small ankle
    limb(640 + s * 40, 540 + b, 640 + s * 72, 578, 640 + s * 52, 618, 52);
    crease(640 + s * 58, 566, 14, 0.2, 0.8);
    // foot with five toes
    part(640 + s * 62, 632, 40, 20, LOOK.skin);
    for (let i = 0; i < 5; i++) part(640 + s * (46 + i * 13), 645 - i * 2.5, 9 - i, 9 - i, LOOK.skin);
  }
  for (const s of [-1, 1]) {
    const hx = 640 + s * 160, hy = 508 + b;
    limb(640 + s * 66, 415 + b, 640 + s * 138, 436 + b, hx, hy, 40);
    crease(640 + s * 128, 450 + b, 11, 0.1, 0.7);
    // hand: palm, thumb and three fingers
    for (let i = -1; i <= 1; i++) limb(hx, hy + 8, hx + i * 12, hy + 22, hx + i * 14 + s * 4, hy + 34 - Math.abs(i) * 4, 12);
    limb(hx - s * 8, hy, hx - s * 22, hy + 2, hx - s * 25, hy + 16, 12);
    part(hx, hy + 6, 24, 22, LOOK.skin);
  }
  part(640, 470 + b, 85, 100, LOOK.shirt);
  // sleeves
  for (const s of [-1, 1]) for (const [c, w] of [[INK, 54], [LOOK.shirt, 46]]) {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(640 + s * 68, 416 + b); ctx.quadraticCurveTo(640 + s * 84, 420 + b, 640 + s * 100, 430 + b); ctx.stroke();
  }
  part(640, 535 + b, 82, 45, LOOK.diaper);
  // head
  const y = 270 + b;
  part(515, y + 15, 25, 30, LOOK.skin); part(765, y + 15, 25, 30, LOOK.skin);
  part(640, y, 130, 122, LOOK.skin);
  ctx.strokeStyle = LOOK.hair; ctx.lineWidth = 12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(630, y - 118); ctx.quadraticCurveTo(615, y - 185, 672, y - 170); ctx.stroke();
  // face
  const blink = time % 2.5 > 2.35;
  for (const x of [592, 688]) {
    if (blink) { ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x - 20, y); ctx.lineTo(x + 20, y); ctx.stroke(); }
    else { dot(x, y, 22, 28, LOOK.eye); dot(x - 7, y - 10, 8, 8, '#ffffff'); }
  }
  dot(560, y + 45, 24, 14, 'rgba(255,100,120,0.45)'); dot(720, y + 45, 24, 14, 'rgba(255,100,120,0.45)');
  ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(640, y + 45, 28, 0.15 * PI, 0.85 * PI); ctx.stroke();
}
`;

if (typeof document !== 'undefined') {
  const button = document.getElementById('basicBaby');
  if (button) {
    button.addEventListener('click', () => {
      document.getElementById('code').value = BASIC_BABY_SAMPLE;
      document.getElementById('charName').value = 'Mera Baby';
      document.getElementById('stop').click();
      document.getElementById('preview').click();
      document.getElementById('status').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}
