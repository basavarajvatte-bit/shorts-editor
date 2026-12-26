// hanuman-sample.js - the built-in "Hanuman Ji - Full Body Flying Animation"
// sample. It is plain AnimeScript v1 code: only ctx and time are used, so every
// frame is the same for the same time (seeking works).

export const HANUMAN_SAMPLE = `// Hanuman Ji - Full Body Flying Animation (AnimeScript v1)
// Every part moves from "time", so any timestamp draws the right pose.

function createAnime(api) {
  api.createScene('Sky', { start: 0, end: 10 });
}

function renderAnime(ctx, time, api) {
  var W = ctx.canvas.width;
  var H = ctx.canvas.height;
  var S = H / 720;                      // one drawing unit
  var t = Math.max(0, Math.min(10, time));
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var seg = function (a, b, x) { return clamp((x - a) / (b - a), 0, 1); };
  var ease = function (x) { return x * x * (3 - 2 * x); };
  var mix = function (a, b, k) { return a + (b - a) * k; };

  // ---- speed and phases -------------------------------------------------
  var speed = 1
    + 0.25 * ease(seg(2, 4, t))
    + 0.75 * ease(seg(4, 5, t))
    - 0.9 * ease(seg(6, 7, t));
  var phase2 = ease(seg(2, 4, t));      // arm extends, legs change
  var phase4 = ease(seg(4, 6, t));      // fast, aura
  var phase6 = ease(seg(6, 8, t));      // slows, looks at viewer, smiles
  var phase8 = ease(seg(8, 10, t));     // rises, steady pose

  // ---- camera (follows him, drifts with the flight) ---------------------
  var camX = 40 * S * Math.sin(t * 0.4) + 30 * S * ease(seg(0, 2, t));
  var camY = -18 * S * Math.sin(t * 0.5) - 26 * S * phase8;

  // ---- sky, sun, mountains ---------------------------------------------
  var sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1e6fd9');
  sky.addColorStop(0.55, '#7fb6f0');
  sky.addColorStop(0.78, '#ffb347');
  sky.addColorStop(1, '#ff8c42');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // sun with a soft glow
  var sunX = W * 0.82 - camX * 0.25;
  var sunY = H * 0.26 - camY * 0.25;
  var glow = ctx.createRadialGradient(sunX, sunY, 4 * S, sunX, sunY, 150 * S);
  glow.addColorStop(0, 'rgba(255,246,200,0.95)');
  glow.addColorStop(0.35, 'rgba(255,214,120,0.45)');
  glow.addColorStop(1, 'rgba(255,200,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(sunX, sunY, 150 * S, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, 38 * S, 0, Math.PI * 2); ctx.fill();

  // far mountains (slow parallax)
  ctx.fillStyle = 'rgba(90,120,160,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (var mx = 0; mx <= W; mx += 20) {
    var mh = Math.sin((mx + camX * 0.25) * 0.004) * 40 + Math.sin((mx + camX * 0.25) * 0.011) * 18;
    ctx.lineTo(mx, H * 0.78 + mh * S);
  }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();

  // ---- clouds at three depths (near moves faster) ----------------------
  var cloudAt = function (x, y, s, alpha) {
    ctx.fillStyle = 'rgba(255,255,255,' + alpha + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, 60 * s, 26 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 42 * s, y + 8 * s, 36 * s, 18 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 46 * s, y + 6 * s, 40 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  for (var c = 0; c < 6; c++) {
    var depth = 0.25 + c * 0.16;
    var cx = ((c * 210 * S + 120 * S - camX * depth * 3 - t * 60 * S * speed * depth) % (W + 320 * S));
    if (cx < -160 * S) cx += W + 320 * S;
    cloudAt(cx, H * (0.16 + (c % 3) * 0.12) - camY * depth, 0.7 + depth, 0.35 + depth * 0.35);
  }

  // ---- golden aura (stronger in the fast phase) -------------------------
  var hx = W * 0.5 + 18 * S * Math.sin(t * 0.6);
  var hy = H * 0.46 + 14 * S * Math.sin(t * 1.7) - 40 * S * phase8;
  var auraR = (150 + 60 * phase4) * S;
  var aura = ctx.createRadialGradient(hx, hy, 10 * S, hx, hy, auraR);
  aura.addColorStop(0, 'rgba(255,215,90,' + (0.35 + 0.35 * phase4) + ')');
  aura.addColorStop(1, 'rgba(255,200,60,0)');
  ctx.fillStyle = aura;
  ctx.beginPath(); ctx.arc(hx, hy, auraR, 0, Math.PI * 2); ctx.fill();

  // ---- particles (tiny sparkles, time based) ---------------------------
  for (var p = 0; p < 22; p++) {
    var px = ((p * 97 + t * 90 * speed) % (W + 60)) - 30;
    var py = H * 0.2 + ((p * 53 + t * 40) % (H * 0.6));
    ctx.fillStyle = 'rgba(255,240,180,' + (0.35 + 0.3 * Math.sin(t * 2 + p)) + ')';
    ctx.beginPath(); ctx.arc(px, py, (1.5 + (p % 3)) * S, 0, Math.PI * 2); ctx.fill();
  }

  // ---- Hanuman Ji -------------------------------------------------------
  ctx.save();
  ctx.translate(hx, hy);
  var tilt = -0.16 * phase2 - 0.10 * phase4 + 0.06 * phase6 + 0.05 * Math.sin(t * 1.7);
  ctx.rotate(tilt);
  var bob = Math.sin(t * 2.1) * 6;
  ctx.translate(0, bob);
  var u = 1.5 * S;                       // body scale

  // tail: a long waving curve behind him (left)
  ctx.strokeStyle = '#c9822b';
  ctx.lineCap = 'round';
  for (var pass = 0; pass < 2; pass++) {
    ctx.lineWidth = (pass === 0 ? 26 : 16) * u / 1.5;
    ctx.strokeStyle = pass === 0 ? '#b9772a' : '#d9963c';
    ctx.beginPath();
    for (var i = 0; i <= 26; i++) {
      var f = i / 26;
      var tx = -60 * u - f * 300 * u;
      var ty = 20 * u - Math.sin(f * 5 - t * (3 + 2 * speed)) * (28 + 22 * phase4) * u * f + f * 26 * u;
      if (i === 0) ctx.moveTo(tx, ty); else ctx.lineTo(tx, ty);
    }
    ctx.stroke();
  }

  // scarf: flowing behind the neck
  for (var s2 = 0; s2 < 2; s2++) {
    ctx.strokeStyle = s2 === 0 ? '#e74c3c' : '#f1c40f';
    ctx.lineWidth = (s2 === 0 ? 15 : 6) * u / 1.5;
    ctx.beginPath();
    for (var j = 0; j <= 16; j++) {
      var g = j / 16;
      var sx = -30 * u - g * 190 * u;
      var sy = -70 * u + Math.sin(g * 4.4 - t * (4 + 3 * speed)) * (16 + 12 * phase4) * u * g + g * 10 * u;
      if (j === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }

  // legs: flying pose, alternating
  var legSwing = Math.sin(t * 3.2) * (0.5 + 0.5 * speed);
  var legLift = phase2 * 0.5;
  for (var l = 0; l < 2; l++) {
    var side = l === 0 ? -1 : 1;
    var swing = legSwing * (l === 0 ? 1 : -1) * 14;
    ctx.save();
    ctx.translate(side * 16 * u, 62 * u);
    ctx.rotate((side * (0.30 + 0.25 * legLift) + swing * 0.01));
    ctx.fillStyle = '#ff8c1a';
    ctx.fillRect(-13 * u, 0, 26 * u, 74 * u);                 // dhoti leg
    ctx.fillStyle = '#f2c9a0';
    ctx.fillRect(-11 * u, 70 * u, 22 * u, 30 * u);            // shin
    ctx.fillStyle = '#d9963c';
    ctx.beginPath(); ctx.ellipse(0, 104 * u, 16 * u, 10 * u, 0, 0, Math.PI * 2); ctx.fill();  // foot
    ctx.restore();
  }

  // dhoti / body
  ctx.fillStyle = '#ff8c1a';
  ctx.beginPath();
  ctx.ellipse(0, 30 * u, 40 * u, 52 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f1c40f';
  ctx.fillRect(-40 * u, 34 * u, 80 * u, 9 * u);               // golden waist band

  // torso
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath();
  ctx.ellipse(0, -30 * u, 36 * u, 46 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  // necklace
  ctx.fillStyle = '#ffd54a';
  for (var n = 0; n < 7; n++) {
    var na = -0.9 + n * 0.3;
    ctx.beginPath();
    ctx.arc(Math.sin(na) * 26 * u, -52 * u + Math.cos(na) * 14 * u, 5 * u, 0, Math.PI * 2);
    ctx.fill();
  }

  // back arm (behind body) holding the gada
  var armBack = -0.5 + 0.25 * Math.sin(t * 1.4);
  ctx.save();
  ctx.translate(-28 * u, -52 * u);
  ctx.rotate(armBack);
  ctx.fillStyle = '#f2c9a0';
  ctx.fillRect(-10 * u, 0, 20 * u, 70 * u);
  ctx.fillStyle = '#ffd54a';
  ctx.fillRect(-11 * u, 8 * u, 22 * u, 9 * u);                // armlet
  ctx.fillRect(-11 * u, 62 * u, 22 * u, 8 * u);               // bracelet
  // gada in the hand
  ctx.translate(0, 70 * u);
  ctx.rotate(0.35 + 0.1 * Math.sin(t * 2));
  ctx.fillStyle = '#c98b1e';
  ctx.fillRect(-5 * u, -20 * u, 10 * u, 78 * u);              // handle
  ctx.fillStyle = '#ffd54a';
  ctx.beginPath(); ctx.arc(0, -32 * u, 24 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e0a92b';
  ctx.beginPath(); ctx.arc(0, -32 * u, 12 * u, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // front arm: extended forward from 2-4 s
  var armFront = -0.2 - 1.15 * phase2 + 0.35 * phase6;
  ctx.save();
  ctx.translate(30 * u, -52 * u);
  ctx.rotate(armFront);
  ctx.fillStyle = '#f2c9a0';
  ctx.fillRect(-10 * u, -10 * u, 20 * u, 76 * u);
  ctx.fillStyle = '#ffd54a';
  ctx.fillRect(-11 * u, 4 * u, 22 * u, 9 * u);
  ctx.fillRect(-11 * u, 58 * u, 22 * u, 8 * u);
  ctx.beginPath(); ctx.arc(0, 74 * u, 12 * u, 0, Math.PI * 2); ctx.fill();   // hand
  ctx.restore();

  // ---- head -------------------------------------------------------------
  ctx.save();
  ctx.translate(0, -104 * u);
  ctx.rotate(0.10 * phase6 + 0.02 * Math.sin(t * 1.3));       // turns toward the viewer

  // ears (monkey-like)
  ctx.fillStyle = '#e0a97a';
  ctx.beginPath(); ctx.ellipse(-46 * u, 2 * u, 16 * u, 22 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(46 * u, 2 * u, 16 * u, 22 * u, 0, 0, Math.PI * 2); ctx.fill();

  // face
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.ellipse(0, 0, 44 * u, 48 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe1c4';
  ctx.beginPath(); ctx.ellipse(0, 16 * u, 30 * u, 30 * u, 0, 0, Math.PI * 2); ctx.fill();  // muzzle

  // tilak
  ctx.fillStyle = '#e74c3c';
  ctx.beginPath(); ctx.moveTo(0, -34 * u); ctx.lineTo(6 * u, -18 * u); ctx.lineTo(0, -12 * u); ctx.lineTo(-6 * u, -18 * u); ctx.closePath(); ctx.fill();

  // eyes with a blink
  var blink = (Math.floor(t * 1.4) % 5 === 0) ? 0.12 : 1;
  var calm = phase6;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(-16 * u, -2 * u, 11 * u, 12 * u * blink, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(16 * u, -2 * u, 11 * u, 12 * u * blink, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b1a12';
  ctx.beginPath(); ctx.arc(-16 * u, -1 * u, 5.5 * u * blink, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(16 * u, -1 * u, 5.5 * u * blink, 0, Math.PI * 2); ctx.fill();

  // eyebrows: determined early, soft later
  ctx.strokeStyle = '#3b2a1a';
  ctx.lineWidth = 4 * u / 1.5;
  ctx.lineCap = 'round';
  var brow = 6 * (1 - calm) - 2 * calm;
  ctx.beginPath(); ctx.moveTo(-28 * u, -16 * u - brow); ctx.lineTo(-6 * u, -20 * u + brow * 0.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(28 * u, -16 * u - brow); ctx.lineTo(6 * u, -20 * u + brow * 0.4); ctx.stroke();

  // mouth: calm -> determined -> peaceful smile
  ctx.strokeStyle = '#8a3b2a';
  ctx.lineWidth = 4 * u / 1.5;
  ctx.beginPath();
  var smile = 6 + 8 * calm;
  ctx.arc(0, 20 * u, 14 * u, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-10 * u, 24 * u + smile * 0.4);
  ctx.quadraticCurveTo(0, 24 * u + smile, 10 * u, 24 * u + smile * 0.4);
  ctx.stroke();

  // crown (mukut)
  ctx.fillStyle = '#ffd54a';
  ctx.beginPath();
  ctx.moveTo(-40 * u, -40 * u);
  ctx.lineTo(-30 * u, -78 * u);
  ctx.lineTo(-14 * u, -58 * u);
  ctx.lineTo(0, -92 * u);
  ctx.lineTo(14 * u, -58 * u);
  ctx.lineTo(30 * u, -78 * u);
  ctx.lineTo(40 * u, -40 * u);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e74c3c';
  ctx.beginPath(); ctx.arc(0, -54 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2ecc71';
  ctx.beginPath(); ctx.arc(-22 * u, -50 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(22 * u, -50 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.restore();

  // ---- title ------------------------------------------------------------
  ctx.font = 'bold ' + Math.round(30 * S) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 7 * S;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.strokeText('Hanuman Ji', W / 2, H * 0.94);
  ctx.fillStyle = '#fff8e1';
  ctx.fillText('Hanuman Ji', W / 2, H * 0.94);
}
`;
