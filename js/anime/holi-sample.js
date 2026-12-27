// holi-sample.js - the "Baby ki Holi" 60 second cartoon, behind one button.
export const HOLI_SAMPLE = String.raw`// BABY KI HOLI - a 60 second 2D cartoon for Anime Studio.
// Paste this whole file into Anime Studio and press RUN.
// Every frame is a pure function of time, so any timestamp draws the same picture.

function createAnime(api) {
  api.createScene('Holi', { start: 0, end: 60 });
}

function renderAnime(ctx, time, api) {
  var W = 1280, H = 720;
  var T = Math.max(0, Math.min(60, time));
  var INK = '#3a2418';
  var PINK = '#ff2d8a', YEL = '#ffd400', GRN = '#35c759', BLU = '#1e9bff';
  var ORG = '#ff8a1f', PUR = '#9b4dff', RED = '#ff3b30', TUR = '#20d6c7';
  var COLS = [PINK, YEL, GRN, BLU, ORG, PUR, RED, TUR];

  function rnd(i) { var x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function ease(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  function seg(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function bobAt(t, speed) { return Math.sin(t * speed) * 0.5 + 0.5; }

  var scene = Math.min(11, Math.floor(T / 5));
  var st = T - scene * 5;
  var beat = 0.536;
  var bp = (T % beat) / beat;
  var beatPulse = 1 - bp;

  // ---------- sky palette ----------
  var skyTop, skyMid, skyBot;
  if (scene <= 1) { skyTop = '#6ec6ff'; skyMid = '#b9e6ff'; skyBot = '#ffe9a8'; }
  else if (scene <= 6) { skyTop = '#3aa8ff'; skyMid = '#8fd4ff'; skyBot = '#bfeaff'; }
  else if (scene <= 9) { skyTop = '#7b4bb3'; skyMid = '#ff8fa3'; skyBot = '#ffc870'; }
  else { skyTop = '#0b1440'; skyMid = '#2a2d6b'; skyBot = '#3b3f86'; }

  // ---------- camera ----------
  var camX = Math.sin(T * 0.08) * 34 + ease(seg(T, 0, 5)) * 26;
  var zoom = 1 + 0.05 * Math.sin(T * 0.11) + (scene === 2 ? 0.05 * beatPulse : 0);

  // ============================================================
  // LAYER 1: sky, sun, clouds
  // ============================================================
  ctx.save();
  var sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, skyTop); sky.addColorStop(0.55, skyMid); sky.addColorStop(1, skyBot);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

  var sunX = 980 - camX * 0.1, sunY = 150 + (scene <= 1 ? 60 : 0);
  var glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 210);
  glow.addColorStop(0, 'rgba(255,246,200,0.95)');
  glow.addColorStop(0.35, 'rgba(255,232,150,0.42)');
  glow.addColorStop(1, 'rgba(255,232,150,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(sunX, sunY, 210, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath(); ctx.arc(sunX, sunY, 44, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  for (var i = 0; i < 4; i++) {
    var cx = ((i * 380 - T * 12 - camX * 0.1) % 1600 + 1600) % 1600 - 150;
    var cy = 96 + (i % 2) * 44;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 78, 26, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 50, cy - 10, 52, 21, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 46, cy + 6, 44, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // ============================================================
  // LAYER 2: far domes and tree line (soft purple haze)
  // ============================================================
  ctx.save();
  ctx.translate(-camX * 0.25, 0);
  ctx.fillStyle = 'rgba(120, 96, 160, 0.55)';
  for (var d = 0; d < 4; d++) {
    var dx = 180 + d * 360;
    ctx.beginPath(); ctx.arc(dx, 470, 70, Math.PI, 0); ctx.fill();
    ctx.fillRect(dx - 70, 470, 140, 30);
    ctx.beginPath(); ctx.arc(dx, 404, 14, Math.PI, 0); ctx.fill();
  }
  ctx.fillStyle = 'rgba(96, 120, 150, 0.5)';
  for (var tr = 0; tr < 14; tr++) {
    var tx = tr * 130 + 40;
    ctx.beginPath(); ctx.arc(tx, 480, 42 + (tr % 3) * 8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // ============================================================
  // LAYER 3: colourful village houses
  // ============================================================
  ctx.save();
  ctx.translate(-camX * 0.45, 0);
  var houseCols = ['#ffd9a0', '#ffe9c7', '#ffc7b0', '#cfe9ff', '#ffe0ef'];
  for (var hh = 0; hh < 6; hh++) {
    var hx = hh * 260 + 60;
    var hw = 190, hhgt = 150 + (hh % 3) * 26;
    var hy = 500 - hhgt;
    ctx.fillStyle = houseCols[hh % houseCols.length];
    ctx.fillRect(hx, hy, hw, hhgt);
    ctx.fillStyle = '#c0533a';
    ctx.beginPath();
    ctx.moveTo(hx - 14, hy); ctx.lineTo(hx + hw / 2, hy - 46); ctx.lineTo(hx + hw + 14, hy);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7b4a2e';
    ctx.fillRect(hx + hw / 2 - 26, hy + hhgt - 74, 52, 74);
    ctx.fillStyle = '#9ecbe8';
    ctx.fillRect(hx + 20, hy + 30, 44, 38);
    ctx.fillRect(hx + hw - 64, hy + 30, 44, 38);
    // a rangoli mark on the wall
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(hx + hw / 2, hy + 50, 14, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  // ============================================================
  // LAYER 4: courtyard wall, mango tree, marigold strings
  // ============================================================
  ctx.save();
  ctx.translate(-camX * 0.7, 0);
  ctx.fillStyle = '#e8b98a';
  ctx.fillRect(-200, 470, W + 600, 70);
  ctx.fillStyle = '#d9a271';
  ctx.fillRect(-200, 470, W + 600, 12);
  // mango tree
  var treeSway = Math.sin(T * 1.4) * 4;
  ctx.fillStyle = '#7b4a2e';
  ctx.fillRect(170, 380, 26, 120);
  ctx.fillStyle = '#2f7a4a';
  for (var lf = 0; lf < 5; lf++) {
    var lx = 183 + Math.cos(lf * 1.3) * 62 + treeSway * (0.4 + lf * 0.1);
    var ly = 356 + Math.sin(lf * 1.9) * 30;
    ctx.beginPath(); ctx.ellipse(lx, ly, 46, 34, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#4aa25e';
  ctx.beginPath(); ctx.ellipse(190 + treeSway, 336, 40, 26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // marigold strings across the top (they swing in during scene 1)
  ctx.save();
  ctx.translate(-camX * 0.7, 0);
  var swingIn = ease(seg(T, 1.7, 3.4));
  for (var ms = 0; ms < 3; ms++) {
    var y0 = 40 + ms * 34;
    var swing = Math.sin(T * 1.8 + ms) * 12 * swingIn;
    ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-100, y0);
    ctx.quadraticCurveTo(W / 2, y0 + 46 + swing, W + 300, y0);
    ctx.stroke();
    for (var mf = 0; mf < 22; mf++) {
      var k = mf / 21;
      var fx = -100 + k * (W + 400);
      var fy = y0 + 46 * 4 * k * (1 - k) + swing * Math.sin(k * Math.PI);
      ctx.fillStyle = mf % 2 ? '#ffb300' : '#ff8a1f';
      ctx.beginPath(); ctx.arc(fx, fy + 6, 8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  // ============================================================
  // LAYER 5: ground and rangoli
  // ============================================================
  ctx.save();
  var groundY = 540;
  var gg = ctx.createLinearGradient(0, groundY, 0, H);
  gg.addColorStop(0, '#f0d9b5'); gg.addColorStop(1, '#dcbe95');
  ctx.fillStyle = gg; ctx.fillRect(0, groundY, W, H - groundY);
  ctx.strokeStyle = 'rgba(150,110,70,0.25)'; ctx.lineWidth = 2;
  for (var gr = 1; gr < 6; gr++) {
    var gy = groundY + (H - groundY) * Math.pow(gr / 6, 1.5);
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
  }
  // rangoli
  var rcx = 640, rcy = 620;
  ctx.save();
  ctx.translate(rcx, rcy);
  ctx.scale(1, 0.34);
  for (var ring = 0; ring < 4; ring++) {
    ctx.strokeStyle = COLS[ring % COLS.length];
    ctx.lineWidth = 8 - ring * 1.5;
    ctx.beginPath(); ctx.arc(0, 0, 210 - ring * 44, 0, Math.PI * 2); ctx.stroke();
  }
  for (var pet = 0; pet < 12; pet++) {
    var ang = (pet / 12) * Math.PI * 2 + T * 0.1;
    ctx.fillStyle = COLS[pet % COLS.length];
    ctx.beginPath();
    ctx.ellipse(Math.cos(ang) * 150, Math.sin(150) * 0 + Math.sin(ang) * 150, 30, 16, ang, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();

  // ============================================================
  // PROPS
  // ============================================================
  // bunting flags across the top
  ctx.save();
  ctx.translate(-camX * 0.6, 0);
  for (var bf = 0; bf < 16; bf++) {
    var bx = bf * 96 - 40;
    var by = 16 + Math.sin(T * 2 + bf) * 4;
    ctx.fillStyle = COLS[bf % COLS.length];
    ctx.beginPath();
    ctx.moveTo(bx, by); ctx.lineTo(bx + 46, by); ctx.lineTo(bx + 23, by + 42 + Math.sin(T * 3 + bf) * 4);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // thali with gulal heaps (centre-left)
  ctx.save();
  ctx.translate(470 - camX * 0.8, 566);
  ctx.fillStyle = '#c9ced6';
  ctx.beginPath(); ctx.ellipse(0, 0, 78, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#aab2bc';
  ctx.beginPath(); ctx.ellipse(0, 4, 66, 16, 0, 0, Math.PI * 2); ctx.fill();
  for (var gh = 0; gh < 7; gh++) {
    var gx = -54 + gh * 18;
    ctx.fillStyle = COLS[gh % COLS.length];
    ctx.beginPath(); ctx.arc(gx, -2 - (gh % 2) * 2, 9, Math.PI, 0); ctx.fill();
  }
  ctx.restore();

  // copper tub with rippling water
  ctx.save();
  ctx.translate(300 - camX * 0.8, 590);
  ctx.fillStyle = '#b5643a';
  ctx.beginPath(); ctx.ellipse(0, 0, 66, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8f4a28';
  ctx.beginPath(); ctx.ellipse(0, 10, 66, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = BLU;
  ctx.beginPath(); ctx.ellipse(0, -4, 54, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
  for (var rp = 0; rp < 3; rp++) {
    ctx.beginPath();
    ctx.ellipse(0, -4, 20 + rp * 14 + Math.sin(T * 3 + rp) * 3, 6 + rp * 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // pichkari (water gun) lying near the tub
  ctx.save();
  ctx.translate(392 - camX * 0.8, 596);
  ctx.rotate(-0.2);
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.roundRect(-40, -12, 80, 24, 10); ctx.fill();
  ctx.fillStyle = YEL;
  ctx.beginPath(); ctx.roundRect(34, -8, 26, 16, 8); ctx.fill();
  ctx.fillStyle = '#8f4a28';
  ctx.beginPath(); ctx.roundRect(-14, 6, 18, 26, 8); ctx.fill();
  ctx.restore();

  // gujiya plate on a low table
  ctx.save();
  ctx.translate(880 - camX * 0.8, 590);
  ctx.fillStyle = '#a86b3c';
  ctx.beginPath(); ctx.roundRect(-56, -6, 112, 14, 6); ctx.fill();
  ctx.fillStyle = '#e8d5b5';
  ctx.beginPath(); ctx.ellipse(0, -10, 44, 12, 0, 0, Math.PI * 2); ctx.fill();
  for (var gj = 0; gj < 5; gj++) {
    ctx.fillStyle = '#e2a54a';
    ctx.beginPath(); ctx.ellipse(-28 + gj * 14, -14, 11, 8, 0.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // dhol (drum) with rope lacing
  ctx.save();
  ctx.translate(1090 - camX * 0.8, 592);
  ctx.fillStyle = '#c0392b';
  ctx.beginPath(); ctx.roundRect(-52, -58, 104, 64, 16); ctx.fill();
  ctx.fillStyle = '#f2e2c4';
  ctx.beginPath(); ctx.ellipse(0, -58, 52, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3;
  for (var rp2 = 0; rp2 < 6; rp2++) {
    ctx.beginPath();
    ctx.moveTo(-44 + rp2 * 18, -56); ctx.lineTo(-34 + rp2 * 16, -4);
    ctx.stroke();
  }
  ctx.restore();

  // ============================================================
  // BABY (the star)
  // ============================================================
  var babyX = 640;
  if (scene === 0) babyX = lerp(1010, 700, ease(seg(st, 2.5, 4.2)));
  else if (scene === 1) babyX = lerp(700, 560, ease(seg(st, 0, 2.4)));
  else if (scene === 6) babyX = 640 + Math.sin(st * 2.2) * 190;
  var babyY = 540;                              // feet on the ground
  var hop = 0;
  if (scene === 0) hop = Math.sin(seg(st, 3.0, 3.6) * Math.PI) * 46;
  if (scene === 2) hop = Math.abs(Math.sin(st * 6)) * 24;
  if (scene === 7) hop = Math.sin(seg(st, 2.0, 3.6) * Math.PI) * 90;
  var squash = hop > 6 ? 1 + Math.sin(st * 9) * 0.05 : 1;
  var breathe = Math.sin(T * 2.4) * 3;
  var tilt = Math.sin(T * 3.1) * 0.05 + (scene === 2 ? Math.sin(st * 5) * 0.1 : 0);
  var armSwing = Math.sin(T * 4.2) * 0.5;
  var blink = (T % 2.4) < 0.12 ? 0.12 : 1;
  var happy = (scene === 2 || scene === 9 || scene === 11) ? 1 : 0;
  var mouthOpen = happy ? 0.55 + 0.25 * Math.sin(T * 7) : 0.25 + 0.2 * Math.sin(T * 3.4);

  // colour patches that stay for good
  var patches = [];
  if (T >= 8.3) patches.push({ part: 'face', x: -26, y: -196, r: 16, c: PINK });
  if (T >= 8.3) patches.push({ part: 'face', x: 26, y: -196, r: 16, c: PINK });
  if (T >= 8.6) patches.push({ part: 'body', x: 0, y: -104, r: 20, c: PINK });
  if (T >= 13.4) patches.push({ part: 'arm', x: -44, y: -132, r: 12, c: YEL });
  if (T >= 18.2) patches.push({ part: 'leg', x: 20, y: -26, r: 12, c: BLU });
  if (T >= 22.5) patches.push({ part: 'face', x: -12, y: -252, r: 14, c: GRN });
  if (T >= 27.6) patches.push({ part: 'body', x: 8, y: -84, r: 18, c: ORG });
  if (T >= 32.6) patches.push({ part: 'body', x: -18, y: -72, r: 16, c: PUR });
  if (T >= 37.4) patches.push({ part: 'body', x: 20, y: -120, r: 16, c: RED });
  if (T >= 37.6) patches.push({ part: 'arm', x: 44, y: -126, r: 12, c: TUR });
  if (T >= 42.5) patches.push({ part: 'face', x: 0, y: -186, r: 8, c: YEL });

  ctx.save();
  ctx.translate(babyX, babyY - hop);
  ctx.rotate(tilt * 0.5);
  ctx.scale(1 / squash, squash);
  ctx.translate(0, -breathe);

  // shadow on the ground
  ctx.save();
  ctx.translate(0, hop);
  ctx.fillStyle = 'rgba(60, 30, 70, 0.18)';
  ctx.beginPath(); ctx.ellipse(0, 4, 78 - hop * 0.3, 18 - hop * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  var skin = '#ffd1ad', skinSh = '#eeb08a';

  // legs
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  for (var lg = -1; lg <= 1; lg += 2) {
    ctx.beginPath(); ctx.roundRect(lg * 26 - 16, -70, 32, 60, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.ellipse(lg * 26, -4, 20, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
  }

  // body (white kurta)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.roundRect(-56, -186, 112, 126, 34); ctx.fill(); ctx.stroke();
  // kurta sleeves
  ctx.beginPath(); ctx.roundRect(-74, -176, 30, 56, 16); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(44, -176, 30, 56, 16); ctx.fill(); ctx.stroke();

  // arms
  for (var sd = -1; sd <= 1; sd += 2) {
    var ang = sd * (0.35 + armSwing * 0.35);
    ctx.save();
    ctx.translate(sd * 62, -150);
    ctx.rotate(ang);
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.roundRect(-14, 0, 28, 62, 14); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 68, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // colour patches on the clothes and face
  for (var pi = 0; pi < patches.length; pi++) {
    var pa = patches[pi];
    if (pa.part === 'leg' || pa.part === 'arm') continue;
    ctx.fillStyle = pa.c;
    ctx.globalAlpha = 0.8;
    ctx.beginPath(); ctx.arc(pa.x, pa.y, pa.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // head (45% of the height, round)
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -250, 82, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // cheeks
  ctx.fillStyle = 'rgba(255, 140, 160, 0.55)';
  ctx.beginPath(); ctx.ellipse(-46, -226, 16, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(46, -226, 16, 11, 0, 0, Math.PI * 2); ctx.fill();
  // face patches
  for (var pj = 0; pj < patches.length; pj++) {
    var pb = patches[pj];
    if (pb.part !== 'face') continue;
    ctx.fillStyle = pb.c; ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.arc(pb.x, pb.y, pb.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // hair tuft (follows with delay)
  var tuft = Math.sin(T * 3.2 - 0.6) * 8;
  ctx.fillStyle = '#3a2418';
  ctx.beginPath();
  ctx.moveTo(-18, -322);
  ctx.quadraticCurveTo(-6 + tuft, -372, 22 + tuft, -340);
  ctx.quadraticCurveTo(6 + tuft, -338, 16, -318);
  ctx.closePath(); ctx.fill();
  // eyes: big and glossy, two highlights each
  for (var ey = -1; ey <= 1; ey += 2) {
    ctx.save();
    ctx.translate(ey * 32, -256);
    ctx.scale(1, blink);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 0, 21, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b1b12';
    ctx.beginPath(); ctx.ellipse(0, 2, 13, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(-5, -6, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(4, 7, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 0, 21, 22, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.restore();
  }
  // eyebrows
  ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (var br = -1; br <= 1; br += 2) {
    ctx.beginPath();
    ctx.moveTo(br * 18, -292);
    ctx.quadraticCurveTo(br * 32, -300 - (happy ? 6 : 0), br * 46, -292);
    ctx.stroke();
  }
  // mouth
  ctx.fillStyle = '#8a3b46';
  ctx.beginPath();
  ctx.ellipse(0, -206, 18, 6 + mouthOpen * 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(0, -206, 18, 6 + mouthOpen * 16, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  // ============================================================
  // PUPPY
  // ============================================================
  ctx.save();
  var puppyX = 800 - camX * 0.8;
  var puppyY = 556;
  if (scene === 0) puppyX = lerp(-120, 520, ease(seg(st, 2.5, 3.6)));
  if (scene === 6) puppyX = 640 + Math.sin(st * 2.2 + 3.14) * 190;
  ctx.translate(puppyX, puppyY);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, -34, 46, 32, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(44, -70, 30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // floppy ear
  ctx.beginPath(); ctx.ellipse(28, -80, 14, 22, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // wagging tail
  ctx.save();
  ctx.translate(-44, -46);
  ctx.rotate(Math.sin(T * 9) * 0.5 - 0.6);
  ctx.beginPath(); ctx.roundRect(-30, -8, 34, 12, 6); ctx.fill(); ctx.stroke();
  ctx.restore();
  // eye and nose
  ctx.fillStyle = '#2b1b12';
  ctx.beginPath(); ctx.arc(56, -76, 5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(74, -64, 5, 0, Math.PI * 2); ctx.fill();
  // legs
  for (var pl = -1; pl <= 1; pl += 2) {
    ctx.beginPath(); ctx.roundRect(pl * 22 - 8, -14, 16, 18, 6); ctx.fill(); ctx.stroke();
  }
  ctx.restore();

  // butterflies
  for (var bf2 = 0; bf2 < 2; bf2++) {
    var bx2 = 420 + bf2 * 340 + Math.sin(T * 1.6 + bf2 * 2) * 160;
    var by2 = 300 + Math.sin(T * 2.2 + bf2) * 60;
    ctx.save();
    ctx.translate(bx2, by2);
    ctx.fillStyle = '#ffd400';
    ctx.beginPath(); ctx.ellipse(-14, 0, 16, 10, -0.4 + Math.sin(T * 14) * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(14, 0, 16, 10, 0.4 - Math.sin(T * 14) * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ============================================================
  // PARTICLES (coloured powder, confetti, petals, bokeh)
  // ============================================================
  ctx.save();
  var burst = (scene === 1 && st > 2.5) || (scene === 5 && st > 3.0) || (scene === 7);
  for (var p = 0; p < 220; p++) {
    var seed = p + scene * 300;
    var ang2 = rnd(seed) * Math.PI * 2;
    var speed = 60 + rnd(seed + 1) * 260;
    var life = (st * (burst ? 1.4 : 0.7)) % 2.2;
    var px = 640 + Math.cos(ang2) * speed * life * 0.55;
    var py = 420 + Math.sin(ang2) * speed * life * 0.45 + life * life * 90;
    ctx.fillStyle = COLS[p % COLS.length];
    ctx.globalAlpha = Math.max(0, 0.85 - life * 0.42);
    ctx.beginPath();
    ctx.arc(px, py, 3 + rnd(seed + 2) * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // ============================================================
  // TEXT
  // ============================================================
  ctx.save();
  ctx.textAlign = 'center';
  if (T >= 1.5 && T < 4.2) {
    var shown = Math.floor(clamp((T - 1.5) / 1.6, 0, 1) * 11);
    var rise = ease(seg(T, 4.0, 4.2)) * 60;
    ctx.font = 'bold 86px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK; ctx.lineWidth = 8;
    var title = 'BABY KI HOLI'.slice(0, shown);
    ctx.strokeText(title, W / 2, 250 - rise);
    ctx.fillText(title, W / 2, 250 - rise);
  }
  var labels = [
    [6.8, 8.2, 'Wow!'], [12.0, 13.4, 'Nacho!'], [17.5, 18.9, 'SPLASH!'],
    [21.7, 22.9, 'Arre!'], [24.0, 25.0, 'Pakad liya!'], [26.7, 28.2, 'DHIN - TAK - DHIN'],
    [33.0, 34.4, 'Best friends'], [38.0, 39.6, 'RANG BARSE'], [43.0, 44.4, 'Rang pyaar ke']
  ];
  ctx.font = 'bold 58px system-ui, sans-serif';
  for (var lb = 0; lb < labels.length; lb++) {
    var L = labels[lb];
    if (T < L[0] || T > L[1]) continue;
    var pop = 1 + Math.sin((T - L[0]) * 14) * 0.06;
    ctx.save();
    ctx.translate(W / 2, 180);
    ctx.scale(pop, pop);
    ctx.fillStyle = COLS[lb % COLS.length];
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8;
    ctx.strokeText(L[2], 0, 0);
    ctx.fillText(L[2], 0, 0);
    ctx.restore();
  }
  ctx.restore();

  // ============================================================
  // VIGNETTE and SCENE FADE
  // ============================================================
  ctx.save();
  var vg = ctx.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 760);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(40,20,60,0.30)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  // fade in from black at the start, and a soft dip between scenes
  var fadeIn = 1 - ease(seg(T, 0, 1.0));
  var dip = Math.max(0, 1 - Math.min(seg(T, 0, 0.3), 1) * 0) * 0;
  var edge = Math.max(fadeIn, dip);
  if (edge > 0.001) { ctx.fillStyle = 'rgba(0,0,0,' + edge.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}
`;

if (typeof document !== 'undefined') {
  const button = document.getElementById('holiSample');
  if (button) {
    button.addEventListener('click', () => {
      document.getElementById('code').value = HOLI_SAMPLE;
      document.getElementById('stop').click();
      document.getElementById('run').click();
      document.getElementById('status').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}
