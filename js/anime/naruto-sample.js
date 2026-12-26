// naruto-sample.js - an original blonde ninja character (fan-art style) behind one button.
export const NARUTO_SAMPLE = String.raw`function createAnime(api) {
  api.createScene('Ninja Boy', { start: 0, end: 8 });
}

function renderAnime(ctx, time, api) {
  const W = 1280, H = 720;
  const SKIN = '#f7d3a8', SKIN_SH = '#e0b184', HAIR = '#f7c948', HAIR_SH = '#d99f16', HAIR_HI = '#ffe98f';
  const ORANGE = '#f07a1f', ORANGE_SH = '#c05a10', BLACK = '#23202a', INK = '#2a1e16';

  // ---- background: village street ----
  const sky = ctx.createLinearGradient(0, 0, 0, 520);
  sky.addColorStop(0, '#4fa8e0'); sky.addColorStop(1, '#cfe9f8');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 300 - time * 14) % 1500 + 1500) % 1500 - 100;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(cx, 90 + (i % 2) * 40, 70, 26, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 45, 80 + (i % 2) * 40, 48, 20, 0, 0, Math.PI * 2); ctx.fill();
  }
  // distant hills
  ctx.fillStyle = '#7fb27a';
  ctx.beginPath(); ctx.moveTo(0, 430); ctx.quadraticCurveTo(300, 350, 620, 425);
  ctx.quadraticCurveTo(900, 360, 1280, 430); ctx.lineTo(1280, 520); ctx.lineTo(0, 520); ctx.closePath(); ctx.fill();
  // houses
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 290 - time * 26) % 1500 + 1500) % 1500 - 160;
    const bh = 150 + (i % 3) * 40;
    ctx.fillStyle = '#e8d5b5'; ctx.fillRect(bx, 470 - bh, 200, bh);
    ctx.fillStyle = '#b3563a';
    ctx.beginPath(); ctx.moveTo(bx - 16, 470 - bh); ctx.lineTo(bx + 100, 470 - bh - 46); ctx.lineTo(bx + 216, 470 - bh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7b4a2e'; ctx.fillRect(bx + 70, 470 - 70, 60, 70);
    ctx.fillStyle = '#9ecbe8'; ctx.fillRect(bx + 18, 470 - bh + 30, 44, 40); ctx.fillRect(bx + 138, 470 - bh + 30, 44, 40);
  }
  // road
  ctx.fillStyle = '#c9b391'; ctx.fillRect(0, 470, W, 250);
  ctx.fillStyle = '#b39d7c'; ctx.fillRect(0, 470, W, 14);
  for (let i = 0; i < 8; i++) {
    const lx = ((i * 200 - time * 60) % 1600 + 1600) % 1600 - 100;
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(lx, 600, 90, 10);
  }

  // ---- the character ----
  const bob = Math.sin(time * 2.1) * 3;
  const blink = (time % 3.6) > 3.42 ? 0.08 : 1;
  ctx.save();
  ctx.translate(640, 640 + bob);
  ctx.scale(1.05, 1.05);

  // ground shadow
  ctx.fillStyle = 'rgba(60,40,20,0.22)';
  ctx.beginPath(); ctx.ellipse(0, 4, 150, 26, 0, 0, Math.PI * 2); ctx.fill();

  // legs: blue trousers + sandals
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#3a4b8f'; ctx.fillRect(side * 46 - 26, -170, 52, 150);
    ctx.fillStyle = '#2e3c73'; ctx.fillRect(side * 46 - 26, -170, 12, 150);
    ctx.fillStyle = '#2a2430'; ctx.beginPath(); ctx.ellipse(side * 46, -8, 34, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = SKIN; ctx.fillRect(side * 46 - 16, -36, 32, 26);
  }
  // jacket body
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.moveTo(-84, -330); ctx.lineTo(84, -330); ctx.lineTo(96, -150); ctx.lineTo(-96, -150); ctx.closePath(); ctx.fill();
  // black shoulders and collar
  ctx.fillStyle = BLACK;
  ctx.beginPath(); ctx.moveTo(-84, -330); ctx.lineTo(-52, -330); ctx.lineTo(-58, -262); ctx.lineTo(-92, -262); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(84, -330); ctx.lineTo(52, -330); ctx.lineTo(58, -262); ctx.lineTo(92, -262); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-40, -336); ctx.lineTo(40, -336); ctx.lineTo(26, -286); ctx.lineTo(-26, -286); ctx.closePath(); ctx.fill();
  // zip and folds
  ctx.strokeStyle = ORANGE_SH; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -286); ctx.lineTo(0, -152); ctx.stroke();
  for (const yy of [-250, -215, -180]) { ctx.beginPath(); ctx.moveTo(-78, yy); ctx.lineTo(-30, yy + 8); ctx.stroke(); ctx.beginPath(); ctx.moveTo(78, yy); ctx.lineTo(30, yy + 8); ctx.stroke(); }
  // arms
  for (const side of [-1, 1]) {
    const swing = Math.sin(time * 2.1 + (side > 0 ? 0 : Math.PI)) * 10;
    ctx.save(); ctx.translate(side * 92, -318); ctx.rotate((side * 8 + swing * 0.5) * Math.PI / 180);
    ctx.fillStyle = ORANGE; ctx.fillRect(-20, 0, 40, 96);
    ctx.fillStyle = BLACK; ctx.fillRect(-20, 96, 40, 30);
    ctx.fillStyle = SKIN; ctx.beginPath(); ctx.ellipse(0, 146, 22, 20, 0, 0, Math.PI * 2); ctx.fill();
    for (let f = 0; f < 4; f++) { ctx.beginPath(); ctx.ellipse(-15 + f * 10, 164, 5, 9, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  // neck
  ctx.fillStyle = SKIN_SH; ctx.fillRect(-22, -372, 44, 40);
  // head
  ctx.fillStyle = SKIN;
  ctx.beginPath(); ctx.ellipse(0, -430, 78, 86, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(200,150,110,0.25)';
  ctx.beginPath(); ctx.ellipse(-42, -410, 30, 56, 0.1, 0, Math.PI * 2); ctx.fill();
  // whisker marks (three per cheek)
  ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(side * 34, -424 + i * 12); ctx.lineTo(side * 54, -428 + i * 12); ctx.stroke();
  }
  // eyes
  for (const side of [-1, 1]) {
    const ex = side * 32, ey = -444;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(ex, ey, 20, 17 * blink, 0, 0, Math.PI * 2); ctx.fill();
    if (blink > 0.5) {
      const g = ctx.createLinearGradient(0, ey - 17, 0, ey + 17);
      g.addColorStop(0, '#1b4fa8'); g.addColorStop(1, '#59a9f0');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ex, ey, 12, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#101820'; ctx.beginPath(); ctx.ellipse(ex, ey, 6, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(ex - 5, ey - 6, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex + 4, ey + 6, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(ex - 22, ey - 14); ctx.quadraticCurveTo(ex, ey - 26, ex + 22, ey - 14); ctx.stroke();
  }
  // brows
  ctx.strokeStyle = HAIR_SH; ctx.lineWidth = 4;
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(side * 18, -476); ctx.lineTo(side * 50, -470); ctx.stroke(); }
  // nose and mouth
  ctx.strokeStyle = SKIN_SH; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, -424); ctx.lineTo(-4, -406); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-16, -392); ctx.quadraticCurveTo(0, -382, 16, -392); ctx.stroke();

  // spiky blonde hair
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(-84, -470);
  ctx.quadraticCurveTo(-106, -516, -98, -548);
  ctx.quadraticCurveTo(-80, -524, -62, -512);
  ctx.quadraticCurveTo(-76, -560, -68, -586);
  ctx.quadraticCurveTo(-50, -552, -34, -536);
  ctx.quadraticCurveTo(-42, -582, -28, -606);
  ctx.quadraticCurveTo(-16, -566, -4, -548);
  ctx.quadraticCurveTo(2, -592, 14, -612);
  ctx.quadraticCurveTo(22, -568, 30, -546);
  ctx.quadraticCurveTo(46, -580, 62, -594);
  ctx.quadraticCurveTo(58, -552, 58, -524);
  ctx.quadraticCurveTo(78, -546, 92, -556);
  ctx.quadraticCurveTo(90, -500, 84, -470);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = HAIR_SH;
  ctx.beginPath(); ctx.moveTo(-84, -470); ctx.lineTo(-70, -520); ctx.lineTo(-40, -478); ctx.lineTo(-20, -500); ctx.lineTo(0, -470); ctx.closePath(); ctx.fill();
  ctx.fillStyle = HAIR_HI;
  ctx.beginPath(); ctx.ellipse(-20, -560, 26, 8, -0.4, 0, Math.PI * 2); ctx.fill();
  // forehead protector: blue band, metal plate, leaf spiral
  ctx.fillStyle = '#2b3f7a'; ctx.fillRect(-80, -492, 160, 26);
  ctx.fillStyle = '#b8c2cc'; ctx.fillRect(-46, -496, 92, 34);
  ctx.strokeStyle = '#5d6b78'; ctx.lineWidth = 2; ctx.strokeRect(-46, -496, 92, 34);
  ctx.strokeStyle = '#2b3f7a'; ctx.lineWidth = 3.2; ctx.beginPath();
  ctx.arc(0, -479, 11, 0.6, Math.PI * 1.7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -479); ctx.lineTo(13, -470); ctx.stroke();

  ctx.restore();
}
`;

if (typeof document !== 'undefined') {
  const button = document.getElementById('narutoSample');
  if (button) {
    button.addEventListener('click', () => {
      document.getElementById('code').value = NARUTO_SAMPLE;
      document.getElementById('stop').click();
      document.getElementById('run').click();
      document.getElementById('status').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}
