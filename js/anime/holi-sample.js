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

  // ---------- camera: zoom and focus for every scene ----------
  var k0 = st / 5;
  var shots = [
    [1, 1.12, 640, 400, 720, 420], [1.15, 1.25, 610, 420, 600, 400], [1.05, 1.15, 640, 410, 640, 400], [1.12, 1.12, 560, 430, 760, 430],
    [1.1, 1.18, 640, 330, 640, 420], [1.05, 1.3, 640, 420, 660, 440], [1.08, 1.08, 560, 440, 720, 440], [1.25, 1, 640, 420, 640, 360],
    [1.2, 1.38, 640, 370, 650, 350], [1.02, 1.1, 640, 370, 640, 390], [1.2, 1, 640, 450, 640, 360], [1, 1.14, 640, 360, 640, 380]
  ][scene];
  var zoom = lerp(shots[0], shots[1], ease(k0)) + (scene === 2 || scene === 9 ? 0.04 * beatPulse : 0);
  var fx = clamp(lerp(shots[2], shots[4], ease(k0)), W / 2 / zoom, W - W / 2 / zoom);
  var fy = clamp(lerp(shots[3], shots[5], ease(k0)), H / 2 / zoom, H - H / 2 / zoom);
  var shake = (T > 22.3 - 0.4 && T < 22.3) || (T > 28.8 && T < 29.3) ? Math.sin(T * 90) * 8 : 0;
  var camX = (fx - 640) * 0.5;
  ctx.save();
  ctx.translate(W / 2 + shake, H / 2); ctx.scale(zoom, zoom); ctx.translate(-fx, -fy);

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

  // ============================================================
  // ACTORS: who is where at this moment
  // ============================================================
  var PI = Math.PI;
  function oval(x, y, rx, ry, c, rot) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot || 0, 0, PI * 2); ctx.fill(); }
  function inked(x, y, rx, ry, c) { oval(x, y, rx, ry, c); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke(); }
  function limb(pts, c, w) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    [[INK, w + 7], [c, w]].forEach(function (s) {
      ctx.strokeStyle = s[0]; ctx.lineWidth = s[1]; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
      ctx.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); ctx.stroke();
    });
  }
  function word(str, x, y, size, c) {
    ctx.font = 'bold ' + size + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = size / 6; ctx.strokeText(str, x, y); ctx.fillStyle = c; ctx.fillText(str, x, y);
  }
  function powder(x, y, age, c, seed, n, reach) {
    if (age < 0 || age > 1.8) return;
    var fade = 1 - age / 1.8, out = 1 - Math.pow(1 - age / 1.8, 3);
    ctx.save();
    for (var i = 0; i < n; i++) {
      var a = rnd(seed + i) * PI * 2, d = rnd(seed + i + 71) * reach * out;
      ctx.globalAlpha = fade * 0.8;
      oval(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75 + age * age * 45, 6 + rnd(i + 3) * 16 * (0.4 + out), 6 + rnd(i + 3) * 16 * (0.4 + out), c || COLS[i % 8]);
    }
    ctx.restore();
  }

  var dance = Math.sin(T * PI / beat), hopBeat = Math.abs(Math.sin(T * PI / beat));
  var P = { x: 640, y: 645, hop: 0, sc: 1.1, turn: 1, tilt: 0, sway: 0, sq: 1, mood: 'smile', hands: [[-96, -96], [96, -96]], feet: [[-34, -6], [34, -6]] };
  var dog = { x: 900, y: 650, hop: 0, face: -1, up: 0 };
  function groove(power) {
    P.hop = hopBeat * 26 * power; P.sway = dance * 22 * power; P.tilt = dance * 0.09 * power;
    P.hands = [[-108, -190 - dance * 70 * power], [108, -190 + dance * 70 * power]];
    P.feet = [[-36 - Math.max(0, dance) * 30 * power, -6 - Math.max(0, dance) * 34 * power], [36 + Math.max(0, -dance) * 30 * power, -6 - Math.max(0, -dance) * 34 * power]];
  }
  if (scene === 0) {
    P.x = lerp(1120, 660, ease(seg(st, 1.2, 3.6)));
    var w = Math.sin(st * 9);
    if (st < 3.6) { P.feet = [[-34 + w * 30, -6 - Math.max(0, w) * 30], [34 - w * 30, -6 - Math.max(0, -w) * 30]]; P.hop = Math.abs(w) * 10; }
    else P.hands = [[-96, -96], [118 + Math.sin(st * 12) * 26, -290]];
    dog.x = lerp(-120, 420, ease(seg(st, 2, 4))); dog.face = 1;
  } else if (scene === 1) {
    P.x = lerp(660, 590, ease(seg(st, 0, 1.2)));
    if (st > 1.2 && st < 2.2) { P.sq = 0.86; P.hands = [[-90, -40], [-30, -40]]; P.mood = 'wow'; }
    if (st >= 2.2) { P.hands = [[-120, -340], [120, -340]]; P.hop = Math.sin(seg(st, 2.2, 3.0) * PI) * 70; P.mood = st > 3 ? 'laugh' : 'wow'; }
  } else if (scene === 2) {
    groove(1.3); P.mood = 'laugh';
    if (st > 3 && st < 4.2) P.turn = Math.cos(seg(st, 3, 4.2) * PI * 4);
    dog.up = 1; dog.hop = hopBeat * 30;
  } else if (scene === 3) {
    P.x = 500; P.tilt = st > 1.6 && st < 3.4 ? -0.06 : 0;
    P.hands = [[60, -130], [150, -140]];
    if (st > 3.6) { P.mood = 'laugh'; P.hands = [[-90, -200], [90, -200]]; P.hop = hopBeat * 20; }
    dog.x = 930; dog.hop = st > 3.4 ? hopBeat * 46 : 0;
  } else if (scene === 4) {
    P.hands = [[-80, -330], [80, -330]]; P.mood = 'wow';
    if (st > 1.8 && st < 3.2) { P.mood = 'puff'; P.sq = 1 - Math.sin(seg(st, 1.8, 2.3) * PI) * 0.18; P.tilt = Math.sin(st * 30) * 0.08; P.hands = [[-105, -150], [105, -150]]; }
    if (st >= 3.8) { P.mood = 'laugh'; P.hands = [[-40, -300], [40, -300]]; P.hop = hopBeat * 30; }
  } else if (scene === 5) {
    P.x = 540; var hit = Math.sin(st * (4 + st * 1.6));
    P.hands = [[70, -120 - Math.max(0, hit) * 90], [150, -120 - Math.max(0, -hit) * 90]];
    P.mood = st > 3 ? 'laugh' : 'smile'; P.hop = hopBeat * 12; P.tilt = hit * 0.05;
    dog.x = 1100; dog.up = 1; dog.hop = hopBeat * 34;
  } else if (scene === 6) {
    var a = st * 2.4;
    P.x = 640 + Math.sin(a) * 300; dog.x = 640 + Math.sin(a - 1.1) * 300; dog.face = Math.cos(a - 1.1) > 0 ? 1 : -1; dog.hop = hopBeat * 22;
    var r = Math.sin(st * 13);
    P.feet = [[-34 + r * 42, -6 - Math.max(0, r) * 44], [34 - r * 42, -6 - Math.max(0, -r) * 44]];
    P.hands = [[-110, -170 - r * 50], [110, -170 + r * 50]]; P.tilt = Math.cos(a) * 0.14; P.mood = 'laugh';
    if (st > 3.6) { P.x = 610; dog.x = 730; dog.hop = 0; dog.face = -1; P.tilt = 0.1; P.sq = 0.9; P.hands = [[-60, -110], [130, -120]]; P.feet = [[-70, -14], [60, -14]]; }
  } else if (scene === 7) {
    P.turn = Math.cos(st * 9); P.hop = Math.sin(seg(st, 0.8, 4.2) * PI) * 110; P.hands = [[-135, -230], [135, -230]]; P.mood = 'laugh';
    if (st > 4.2) { P.turn = 1; P.hands = [[-70, -110], [130, -330]]; P.feet = [[-60, -6], [60, -6]]; }
    dog.x = 1050; dog.up = 1;
  } else if (scene === 8) {
    var s8 = st * 0.3; P.hop = Math.sin(s8 * 1.6) * 40; P.tilt = Math.sin(s8) * 0.08;
    P.hands = [[-110, -150], [140, -270]]; P.mood = st > 3.2 ? 'puff' : 'wow'; P.sc = 1.25;
    dog.x = 990;
  } else if (scene === 9) {
    var mv = Math.floor(st / 1.25) % 4;
    groove(1.4); P.mood = 'laugh';
    if (mv === 1) { P.turn = Math.cos((st % 1.25) / 1.25 * PI * 2); P.hands = [[-135, -230], [135, -230]]; }
    if (mv === 2) { P.hop = Math.sin((st % 1.25) / 1.25 * PI) * 130; P.hands = [[-90, -340], [90, -340]]; }
    if (mv === 3) { var cl = hopBeat * 70; P.hands = [[-12 - cl, -190], [12 + cl, -190]]; }
    dog.x = 940; dog.up = 1; dog.hop = hopBeat * 50;
  } else if (scene === 10) {
    P.x = 600; P.mood = st > 2.8 ? 'sleepy' : 'smile'; P.sq = 0.92; P.feet = [[-74, -10], [74, -10]];
    P.hands = st < 2.8 ? [[-80, -90], [24, -190 + Math.sin(st * 7) * 12]] : [[-130, -270 + seg(st, 3.8, 5) * 170], [130, -270 + seg(st, 3.8, 5) * 170]];
    dog.x = 760;
  } else {
    P.hands = [[-96, -96], [125 + Math.sin(st * 10) * 30, -300]]; P.mood = st > 2.6 ? 'wink' : 'laugh';
    if (st > 1.2 && st < 2) P.hands = [[-96, -96], [40, -180]];
    dog.x = 880; dog.hop = hopBeat * 18;
  }

  // permanent colour patches
  var patches = [];
  [[8.0, 'face', -44, -228, 20, PINK], [8.4, 'body', 0, -130, 26, PINK], [8.8, 'face', 46, -224, 16, PINK], [13.0, 'body', -30, -165, 18, YEL],
    [18.2, 'body', 26, -90, 20, BLU], [22.4, 'face', -10, -316, 24, GRN], [23.0, 'body', 38, -168, 18, GRN], [27.6, 'body', 4, -100, 24, ORG],
    [32.8, 'body', -34, -110, 18, PUR], [36.6, 'body', 30, -140, 20, RED], [37.4, 'body', -12, -176, 16, TUR], [42.6, 'face', 2, -240, 9, YEL]
  ].forEach(function (q) { if (T >= q[0]) patches.push({ part: q[1], x: q[2], y: q[3], r: q[4], c: q[5] }); });

  function shape(p, c, edge) {
    ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    for (var i = 2; i < p.length; i += 4) ctx.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]);
    ctx.closePath(); ctx.fillStyle = c; ctx.fill();
    if (edge) { ctx.strokeStyle = INK; ctx.lineWidth = edge; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  function animeEye(ex, ey, side, k) {
    ctx.save(); ctx.translate(ex, ey); ctx.scale(side * k, k);
    var white = [-23, -12, -4, -34, 22, -22, 30, 4, 18, 26, 0, 36, -18, 26, -28, 8, -23, -12];
    shape(white, '#ffffff');
    ctx.save(); ctx.clip();
    var iris = ctx.createLinearGradient(0, -24, 0, 30);
    iris.addColorStop(0, '#1b1440'); iris.addColorStop(0.5, '#3552b8'); iris.addColorStop(1, '#6fe0ff');
    oval(1, 3, 18, 27, iris); oval(1, 0, 8, 13, '#0c0822'); oval(1, 20, 11, 6, 'rgba(190,250,255,0.75)');
    oval(0, -22, 30, 9, 'rgba(30,15,50,0.35)');
    ctx.restore();
    oval(-7, -9, 8, 10, '#ffffff', -0.3); oval(10, 14, 4, 5, '#ffffff'); oval(11, -12, 2.5, 2.5, '#ffffff');
    // thick upper lash with a flick, thin lower line
    shape([-27, -10, -6, -38, 24, -25, 34, -12, 39, -16, 34, -4, 29, 0, 20, -20, -2, -23, -16, -20, -27, -10], INK);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-10, 33); ctx.quadraticCurveTo(2, 38, 16, 29); ctx.stroke();
    ctx.restore();
  }

  function drawBaby() {
    var skin = '#ffd1ad', sh = '#eeb08a';
    oval(P.x, P.y + 4, (86 - P.hop * 0.25) * P.sc, 18 - P.hop * 0.08, 'rgba(60,30,70,0.25)');
    ctx.save();
    ctx.translate(P.x, P.y - P.hop); ctx.rotate(P.tilt);
    var turn = Math.abs(P.turn) < 0.12 ? 0.12 : P.turn;
    ctx.scale(P.sc * turn * (2 - P.sq), P.sc * P.sq);
    var sw = P.sway;
    P.feet.forEach(function (f, i) { var s = i ? 1 : -1; limb([s * 24 + sw, -78, s * 44 + sw * 0.5, -42, f[0], f[1]], '#ffffff', 30); inked(f[0] + s * 8, f[1] + 3, 22, 13, skin); });
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(-56 + sw, -190, 112, 126, 36); ctx.fill(); ctx.stroke();
    patches.forEach(function (q) { if (q.part === 'body') { oval(q.x + sw, q.y, q.r, q.r * 0.8, q.c); oval(q.x + sw + q.r, q.y + q.r * 0.6, q.r * 0.3, q.r * 0.3, q.c); } });
    P.hands.forEach(function (h, i) { var s = i ? 1 : -1; limb([s * 48 + sw, -164, (s * 48 + h[0]) / 2 + s * 30, (-164 + h[1]) / 2 + 18, h[0], h[1]], skin, 25); inked(h[0], h[1], 19, 19, skin); });
    var hx = sw * 0.5, hy = -258 + Math.sin(T * 6) * 2;
    var lag = Math.sin(T * 9 - 1) * 7 - P.sway * 0.35;
    var HAIR = '#3b2a63', HAIR_LIGHT = '#8a6fd1';
    shape([hx - 70, hy - 62, hx - 128, hy - 40, hx - 124 + lag, hy + 26, hx - 100, hy + 4, hx - 104 + lag, hy + 70, hx - 66, hy + 36,
      hx, hy + 20, hx + 66, hy + 36, hx + 104 + lag, hy + 70, hx + 100, hy + 4, hx + 124 + lag, hy + 26, hx + 128, hy - 40, hx + 70, hy - 62,
      hx, hy - 116, hx - 70, hy - 62], HAIR, 4);
    inked(hx - 82, hy + 8, 17, 20, sh); inked(hx + 82, hy + 8, 17, 20, sh);
    // anime face: round top, soft small chin, shadow under the fringe
    shape([hx - 86, hy - 6, hx - 90, hy - 90, hx, hy - 88, hx + 90, hy - 90, hx + 86, hy - 6, hx + 84, hy + 50, hx + 40, hy + 70, hx + 12, hy + 86, hx, hy + 86,
      hx - 12, hy + 86, hx - 40, hy + 70, hx - 84, hy + 50, hx - 86, hy - 6], skin, 4);
    if (P.turn > 0) {
      var blink = (T % 2.4) < 0.12 || P.mood === 'laugh' || P.mood === 'sleepy';
      [-1, 1].forEach(function (s) {
        var ex = hx + s * 33, ey = hy - 4;
        if (blink || (P.mood === 'wink' && s > 0)) { ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(ex, ey + (P.mood === 'sleepy' ? -10 : 8), 16, P.mood === 'sleepy' ? 0.15 * PI : 1.15 * PI, P.mood === 'sleepy' ? 0.85 * PI : 1.85 * PI); ctx.stroke(); }
        else animeEye(ex, ey + 4, s, P.mood === 'wow' ? 1.18 : 1.05);
        ctx.strokeStyle = HAIR; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ex - 15, ey - 38); ctx.quadraticCurveTo(ex, ey - (P.mood === 'wow' ? 58 : 46), ex + 15, ey - 38); ctx.stroke();
        oval(hx + s * (P.mood === 'puff' ? 56 : 52), hy + 30, P.mood === 'puff' ? 27 : 17, P.mood === 'puff' ? 22 : 11, 'rgba(255,120,145,0.55)');
        ctx.strokeStyle = 'rgba(225,70,110,0.7)'; ctx.lineWidth = 2.5;
        for (var bl = -1; bl <= 1; bl++) { ctx.beginPath(); ctx.moveTo(hx + s * 56 + bl * 9 + 3, hy + 25); ctx.lineTo(hx + s * 56 + bl * 9 - 3, hy + 35); ctx.stroke(); }
      });
      // spiky fringe, shine band and the one curl on top
      shape([hx - 92, hy + 8, hx - 108, hy - 80, hx - 20, hy - 108, hx + 80, hy - 112, hx + 92, hy + 8,
        hx + 74, hy - 14, hx + 66, hy - 54, hx + 52, hy - 28, hx + 34 + lag, hy - 30, hx + 28, hy - 62, hx + 10, hy - 36, hx - 8 + lag, hy - 24, hx - 12, hy - 64,
        hx - 30, hy - 34, hx - 52 + lag, hy - 28, hx - 52, hy - 56, hx - 68, hy - 30, hx - 74, hy - 14, hx - 92, hy + 8], HAIR, 4);
      ctx.strokeStyle = HAIR_LIGHT; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(hx, hy + 14, 98, 1.27 * PI, 1.44 * PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(hx, hy + 14, 98, 1.5 * PI, 1.56 * PI); ctx.stroke();
      shape([hx - 8, hy - 98, hx - 4 + lag, hy - 160, hx + 46 + lag, hy - 138, hx + 14 + lag, hy - 132, hx + 14, hy - 100], HAIR, 4);
      patches.forEach(function (q) { if (q.part === 'face') { ctx.globalAlpha = 0.82; oval(q.x + hx, q.y + Math.sin(T * 6) * 2, q.r, q.r * 0.7, q.c, -0.4); ctx.globalAlpha = 1; } });
      ctx.strokeStyle = '#d98f6c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hx + 2, hy + 24); ctx.lineTo(hx - 3, hy + 29); ctx.stroke();
      if (P.mood === 'laugh') { ctx.fillStyle = '#8a3b46'; ctx.beginPath(); ctx.arc(hx, hy + 42, 21, 0, PI); ctx.closePath(); ctx.fill(); ctx.stroke(); oval(hx, hy + 56, 11, 5, '#ff8c9c'); }
      else if (P.mood === 'wow' || P.mood === 'sleepy') inked(hx, hy + 52, 9, 13 + (P.mood === 'sleepy' ? Math.sin(seg(st, 2.8, 4.6) * PI) * 10 : 0), '#8a3b46');
      else { ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(hx, hy + 40, P.mood === 'puff' ? 7 : 14, 0.15 * PI, 0.85 * PI); ctx.stroke(); }
    } else {
      shape([hx - 90, hy - 10, hx - 94, hy - 96, hx, hy - 96, hx + 94, hy - 96, hx + 90, hy - 10, hx + 98, hy + 46, hx + 56, hy + 56, hx + 34, hy + 86, hx, hy + 62, hx - 34, hy + 86, hx - 56, hy + 56, hx - 98, hy + 46, hx - 90, hy - 10], HAIR, 4);
    }
    ctx.restore();
  }

  function drawDog() {
    ctx.save(); ctx.translate(dog.x, dog.y);
    oval(0, 2, 58, 11, 'rgba(60,30,70,0.22)');
    ctx.translate(0, -dog.hop); ctx.scale(dog.face, 1); ctx.rotate(dog.up ? -0.35 : 0);
    ctx.save(); ctx.translate(-42, -46); ctx.rotate(Math.sin(T * 14) * 0.6 - 0.8); inked(-20, 0, 24, 8, '#ffffff'); ctx.restore();
    var run = dog.hop > 0 ? Math.sin(T * 14) * 8 : 0;
    [-28, -6, 16, 34].forEach(function (x, i) { inked(x + (i % 2 ? run : -run), -6, 9, 15, '#ffffff'); });
    inked(0, -34, 48, 30, '#ffffff'); inked(42, -72, 32, 30, '#ffffff');
    inked(22, -82 + Math.sin(T * 8) * 4, 13, 25, '#d9a066');
    oval(52, -76, 6, 7, '#2b1b12'); oval(54, -79, 2, 2, '#ffffff'); oval(72, -64, 8, 6, '#2b1b12'); oval(60, -50, 8, 5 + hopBeat * 4, '#ff6b8a');
    if (T >= 18.6) oval(-8, -40, 22, 16, BLU);
    if (T >= 31) { oval(20, -26, 12, 10, PINK); oval(46, -90, 12, 8, YEL); }
    ctx.restore();
  }

  function gulalPlate(x, y) {
    inked(x, y, 78, 22, '#c9ced6');
    for (var i = 0; i < 7; i++) { ctx.fillStyle = COLS[i]; ctx.beginPath(); ctx.moveTo(x - 66 + i * 19, y + 2); ctx.quadraticCurveTo(x - 54 + i * 19, y - 36, x - 42 + i * 19, y + 2); ctx.fill(); }
  }
  function tub(x, y) {
    inked(x, y + 26, 78, 24, '#8f4a28'); ctx.fillStyle = '#a85a32'; ctx.fillRect(x - 78, y, 156, 28); inked(x, y, 78, 24, '#b5643a'); oval(x, y, 64, 17, BLU);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
    for (var i = 0; i < 3; i++) { var k = (T * 0.8 + i / 3) % 1; ctx.beginPath(); ctx.ellipse(x, y, 8 + k * 54, 3 + k * 13, 0, 0, PI * 2); ctx.stroke(); }
  }
  function balloon(x, y, c, sq) { inked(x, y, 30 * (2 - sq), 36 * sq, c); oval(x - 10, y - 12, 8, 11, 'rgba(255,255,255,0.75)'); oval(x, y + 37 * sq, 6, 6, c); }
  function dhol(x, y, squeeze) {
    ctx.save(); ctx.translate(x, y); ctx.scale(1 + squeeze * 0.08, 1 - squeeze * 0.08);
    ctx.fillStyle = '#c0392b'; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(-78, -92, 156, 96, 26); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-70, -84);
    for (var i = 1; i <= 8; i++) ctx.lineTo(-70 + i * 17.5, i % 2 ? -8 : -84);
    ctx.stroke(); inked(0, -92, 78, 22, '#f2e2c4'); ctx.restore();
  }

  // ---- props behind the actors ----
  if (scene <= 2) gulalPlate(400, 640);
  if (scene === 3 || scene === 8 || scene === 9) tub(230, 610);
  if (scene === 10) { inked(960, 660, 90, 18, '#e8d5b5'); for (var gj = 0; gj < 5; gj++) oval(915 + gj * 22, 650, 18, 12, '#e2a54a', 0.3); }

  // ---- rainbow and night sky ----
  if (scene >= 10) { ctx.fillStyle = 'rgba(15,15,70,0.45)'; ctx.fillRect(0, 300, W, H); }
  if (scene === 4) { ctx.save(); ctx.globalAlpha = 0.45; [RED, ORG, YEL, GRN, BLU, PUR].forEach(function (c, i) { ctx.strokeStyle = c; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(640, 560, 500 - i * 16, PI, PI * 2); ctx.stroke(); }); ctx.restore(); }
  if (scene >= 10) {
    for (var sr = 0; sr < 70; sr++) oval(rnd(sr) * W, rnd(sr + 90) * 300, 1.5 + bobAt(T + sr, 4) * 2, 1.5 + bobAt(T + sr, 4) * 2, '#ffffff');
    for (var fw = 0; fw < 8; fw++) {
      var age = T - (50.3 + fw * 1.1); if (age < 0 || age > 1.6) continue;
      for (var f = 0; f < 30; f++) { var an = f / 30 * PI * 2, d = 140 * (1 - Math.pow(1 - age / 1.6, 3)); ctx.globalAlpha = 1 - age / 1.6; oval(160 + rnd(fw) * 960 + Math.cos(an) * d, 110 + rnd(fw + 5) * 190 + Math.sin(an) * d + age * age * 30, 5, 5, COLS[fw % 8]); ctx.globalAlpha = 1; }
    }
  }

  if (scene === 7) powder(640, 420, (st * 1.3) % 1.8, null, 900, 60, 420);
  drawDog();
  drawBaby();

  // ---- scene actions ----
  if (scene === 1) {
    var u = st - 2.4;
    powder(510, 280, u, PINK, 10, 70, 200); powder(680, 280, u - 0.15, YEL, 20, 50, 190); powder(600, 250, u - 0.6, PINK, 30, 60, 260);
  }
  if (scene === 3) {
    var gunX = P.x + 118 * P.sc, gunY = 645 - 142 * P.sc;
    ctx.fillStyle = RED; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(gunX - 70, gunY - 16, 116, 32, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = YEL; ctx.beginPath(); ctx.roundRect(gunX + 44, gunY - 10, 34, 20, 8); ctx.fill(); ctx.stroke();
    if (st > 1.6 && st < 3.6) {
      var reach = seg(st, 1.6, 2.1);
      for (var wd = 0; wd < 46; wd++) { var k = (wd / 46 + T * 2.2) % 1; if (k > reach) continue; var wx = lerp(gunX + 80, 920, k), wy = lerp(gunY, 585, k) - Math.sin(k * PI) * 120; oval(wx, wy, 11 - k * 3, 11 - k * 3, BLU); oval(wx - 3, wy - 3, 3, 3, '#ffffff'); }
      if (st > 2.1) for (var sp = 0; sp < 18; sp++) { var k2 = (T * 2 + rnd(sp)) % 1, an2 = PI + rnd(sp + 3) * PI; oval(920 + Math.cos(an2) * k2 * 120, 585 + Math.sin(an2) * k2 * 100 + k2 * k2 * 90, 7 * (1 - k2) + 2, 7 * (1 - k2) + 2, BLU); }
    }
  }
  if (scene === 4) {
    for (var bl = 0; bl < 9; bl++) { var k3 = (st * 0.45 + rnd(bl)) % 1; balloon(90 + bl * 140 + (bl === 4 || bl === 5 ? 260 : 0), -60 + k3 * 660, COLS[bl % 8], 1 + Math.sin(T * 8 + bl) * 0.06); }
    if (st < 1.8) balloon(P.x, lerp(-60, 290, ease(seg(st, 0.6, 1.8))), GRN, 1.1);
    powder(P.x, 300, st - 1.8, GRN, 44, 55, 220);
    if (st > 3 && st < 3.8) balloon(P.x, lerp(-60, 300, seg(st, 3, 3.8)), PINK, 1);
    if (st >= 3.8) balloon(P.x, 645 - P.hop - 305 * P.sc, PINK, 0.95);
  }
  if (scene === 5) {
    var squeeze = hopBeat; dhol(P.x + 122, 655, squeeze);
    P.hands.forEach(function (h) { var x = P.x + h[0] * P.sc, y = 645 - P.hop + h[1] * P.sc; limb([x, y, x + 20, y + 20, x + 36, y + 52], '#d9a066', 9); });
    ctx.lineWidth = 10;
    for (var rg = 0; rg < 3; rg++) { var k4 = (T / beat + rg / 3) % 1; ctx.strokeStyle = COLS[(Math.floor(T / beat) + rg * 2) % 8]; ctx.globalAlpha = 1 - k4; ctx.beginPath(); ctx.ellipse(P.x + 122, 560, 40 + k4 * 420, 20 + k4 * 190, 0, 0, PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
    powder(660, 420, st - 3.8, null, 60, 110, 460);
  }
  if (scene === 6) {
    for (var fp = 0; fp < 16; fp++) { var back = st - fp * 0.14; if (back > 0 && st < 3.6) oval(640 + Math.sin(back * 2.4) * 300, 662 + (fp % 2) * 14, 16, 8, COLS[fp % 8]); }
    powder(dog.x, 560, st - 1.8, PUR, 81, 40, 170);
    if (st > 3.6) for (var ht = 0; ht < 6; ht++) { var k5 = (st * 0.8 + ht / 6) % 1; word('❤', 560 + ht * 44 + Math.sin(k5 * 7) * 18, 320 - k5 * 190, 34 + ht % 3 * 10, PINK); }
  }
  if (scene === 7) for (var tw = 0; tw < 150; tw++) {
    var k6 = (tw / 150 + st * 0.35) % 1, an3 = k6 * 22 + T * 7 + tw, rad = 70 + k6 * 260;
    oval(640 + Math.cos(an3) * rad, 660 - k6 * 560 + Math.sin(an3) * rad * 0.22, 5 + (tw % 5) * 2, 5 + (tw % 5) * 2, COLS[tw % 8]);
  }
  if (scene === 8) {
    ctx.fillStyle = 'rgba(40,10,70,0.35)'; ctx.fillRect(0, 0, W, H); drawBaby();
    var form = ease(seg(st, 2.2, 4.2));
    for (var hp = 0; hp < 90; hp++) {
      var q = hp / 90 * PI * 2, hxp = 16 * Math.pow(Math.sin(q), 3) * 15, hyp = -(13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) * 15;
      oval(lerp(rnd(hp) * W, 640 + hxp, form) + Math.sin(st + hp) * 8, lerp(rnd(hp + 7) * H, 330 + hyp, form) + st * 4, 9, 9, COLS[hp % 8]);
    }
  }
  if (scene === 9) {
    [[80, 1], [1200, -1]].forEach(function (s, n) { for (var i = 0; i < 40; i++) { var k = (i / 40 + T * 1.3) % 1; oval(s[0] + s[1] * k * 320, 660 - Math.sin(k * PI) * 420, 9, 9, COLS[(n * 3 + Math.floor(T * 2)) % 8]); } });
    for (var bu = 0; bu < 8; bu++) balloon(100 + bu * 155, 780 - ((st * 130 + bu * 97) % 850), COLS[bu], 1);
    for (var cf = 0; cf < 130; cf++) { ctx.fillStyle = COLS[cf % 8]; ctx.fillRect((rnd(cf) * W + Math.sin(T * 3 + cf) * 30), (rnd(cf + 4) * H + st * 170) % H, 10, 17); }
  }
  if (scene === 10) {
    if (st < 2.8) oval(P.x + 26, 645 - 196 * P.sc, 24 * (1 - st * 0.2), 17 * (1 - st * 0.2), '#e2a54a', 0.4);
    else for (var z = 0; z < 3; z++) { var kz = (st * 0.6 + z / 3) % 1; word('z', 720 + kz * 90, 320 - kz * 130, 30 + kz * 30, '#ffffff'); }
    for (var ff = 0; ff < 24; ff++) oval(rnd(ff) * W + Math.sin(T + ff) * 40, 380 + rnd(ff + 2) * 300 + Math.cos(T * 1.4 + ff) * 25, 4, 4, 'rgba(220,255,120,0.9)');
  }
  if (scene === 11) {
    powder(640, 360, (st - 2) * 0.8, PINK, 5, 90, 700); powder(640, 360, (st - 2.15) * 0.8, YEL, 15, 90, 650); powder(640, 360, (st - 2.3) * 0.8, TUR, 25, 90, 600);
  }
  // loose gulal in the air on the dance scenes
  if (scene === 2 || scene === 9) { var b1 = Math.floor(T / (beat * 2)); powder(170 + rnd(b1) * 940, 220 + rnd(b1 + 1) * 200, T - b1 * beat * 2, COLS[b1 % 8], b1, 40, 170); }

  // ---- words ----
  var labels = [[7.6, 9.2, 'Wow!'], [11, 13.6, 'Nacho!'], [17, 19, 'SPLASH!'], [21.8, 23, 'Arre!'], [23.8, 25, 'Pakad liya!'], [25.4, 29.4, 'DHIN - TAK - DHIN'],
    [33.6, 35, 'Best friends'], [36.2, 39.4, 'RANG BARSE'], [42.6, 45, 'Rang pyaar ke'], [45.6, 49.4, 'HOLI HAI!'], [52.8, 54.8, 'Thak gaya chhota sa star']];
  ctx.restore(); // camera ends here, words stay steady
  labels.forEach(function (L, n) {
    if (T < L[0] || T > L[1]) return;
    var pop = Math.min(1, (T - L[0]) * 5);
    word(L[2], W / 2, 90, (L[2] === 'HOLI HAI!' ? 120 : 62) * (0.4 + 0.6 * pop) + hopBeat * 5, COLS[n % 8]);
  });
  if (T >= 1.2 && T < 4.6) 'BABY KI HOLI'.split('').forEach(function (c, i) {
    var k = ease(seg(T, 1.2 + i * 0.1, 1.6 + i * 0.1)); if (k > 0) word(c, 300 + i * 62, 90 + (1 - k) * -90 + Math.sin(T * 6 + i) * 6, 80, COLS[i % 8]);
  });
  if (T >= 58) { ctx.globalAlpha = ease(seg(T, 58, 58.5)); ctx.fillStyle = 'rgba(60,10,60,0.55)'; ctx.fillRect(0, 0, W, H); word('Shubh Holi!', 640, 150, 110, YEL); word('Khushiyon ke rang', 640, 250, 48, '#ffffff'); ctx.globalAlpha = 1; }

  // ---- vignette, colour wipe between scenes, fades ----
  var vg = ctx.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 760);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(40,20,60,0.30)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  var near = Math.round(T / 5) * 5, gap = Math.abs(T - near);
  if (near > 0 && near < 60 && gap < 0.3) { var cover = 1 - gap / 0.3; for (var wp = 0; wp < 40; wp++) oval(rnd(wp + near) * W, rnd(wp + near + 9) * H, 190 * cover, 190 * cover, COLS[wp % 8]); }
  var black = Math.max(1 - ease(seg(T, 0, 1)), ease(seg(T, 59.2, 60)));
  if (black > 0.001) { ctx.fillStyle = 'rgba(0,0,0,' + black.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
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
