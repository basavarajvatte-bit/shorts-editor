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
  // legs, arms, body
  part(600, 590, 30, 50, LOOK.skin); part(680, 590, 30, 50, LOOK.skin);
  part(542, 455 + b, 24, 62, LOOK.skin); part(738, 455 + b, 24, 62, LOOK.skin);
  part(640, 470 + b, 85, 100, LOOK.shirt);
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
