// face.js - the anime face art system: eyes (iris, pupil, highlights, lashes),
// eyebrows, nose, mouth, blush and skin shading. All drawing, no DOM lookups.

export const FACE_EXPRESSIONS = ['neutral', 'happy', 'smile', 'sad', 'angry', 'surprised', 'scared', 'crying', 'calm',
  'laugh', 'determined', 'nervous', 'disappointed', 'shocked', 'closedsmile', 'strongangry'];

export const EXPRESSION_INTENSITY = ['subtle', 'medium', 'strong'];

function ellipsePath(ctx, x, y, rx, ry, rot) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
}

// One anime eye: white, iris gradient, pupil, two highlights, lashes.
function drawEye(ctx, cx, cy, w, h, look, blink, style) {
  ctx.save();
  ctx.translate(cx, cy);

  // eye white
  ctx.fillStyle = '#ffffff';
  ellipsePath(ctx, 0, 0, w, h * blink);
  ctx.fill();

  // iris
  const irisR = Math.min(w * 0.72, h * 0.86);
  const iris = ctx.createLinearGradient(0, -irisR, 0, irisR);
  iris.addColorStop(0, style.irisDark);
  iris.addColorStop(0.55, style.iris);
  iris.addColorStop(1, style.irisLight);
  ctx.fillStyle = iris;
  ellipsePath(ctx, look * w * 0.25, 0, irisR * 0.95, irisR * 1.02);
  ctx.fill();

  // pupil
  ctx.fillStyle = style.pupil;
  ellipsePath(ctx, look * w * 0.25, 0, irisR * 0.42, irisR * 0.5);
  ctx.fill();

  // highlights (the big top-left one is what makes it read as anime)
  ctx.fillStyle = '#ffffff';
  ellipsePath(ctx, look * w * 0.25 - irisR * 0.38, -irisR * 0.42, irisR * 0.3, irisR * 0.36);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ellipsePath(ctx, look * w * 0.25 + irisR * 0.34, irisR * 0.38, irisR * 0.16, irisR * 0.2);
  ctx.fill();

  // upper lash line (thick) with a small tip
  ctx.strokeStyle = style.lash;
  ctx.lineWidth = h * 0.20;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, w * 1.02, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-w * 0.98, -h * 0.28);
  ctx.lineTo(-w * 1.22, -h * 0.62);
  ctx.stroke();

  // eyelid crease
  ctx.strokeStyle = style.crease;
  ctx.lineWidth = h * 0.07;
  ctx.beginPath();
  ctx.arc(0, -h * 0.30, w * 0.98, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();

  // lower lid
  ctx.strokeStyle = style.crease;
  ctx.lineWidth = h * 0.07;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.98, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();

  ctx.restore();
}

// Draws a whole anime face centred at (x, y) with size r (half the face width).
export function drawAnimeFace(ctx, options = {}) {
  const r = Number(options.r) || 100;
  const x = Number(options.x) || 0;
  const y = Number(options.y) || 0;
  const expression = FACE_EXPRESSIONS.includes(options.expression) ? options.expression : 'neutral';
  const blink = options.blink === undefined ? 1 : options.blink;
  const intensityName = EXPRESSION_INTENSITY.includes(options.intensity) ? options.intensity : 'medium';
  const power = intensityName === 'subtle' ? 0.55 : intensityName === 'strong' ? 1.35 : 1;
  const look = Number(options.look) || 0;
  const style = {
    skin: options.skin || '#ffe0c8',
    skinShade: options.skinShade || '#f0bfa0',
    iris: options.iris || '#3b7dd8',
    irisDark: options.irisDark || '#1f3f7a',
    irisLight: options.irisLight || '#8fd0ff',
    pupil: options.pupil || '#101828',
    lash: options.lash || '#2a1b14',
    crease: options.crease || 'rgba(90,60,50,0.55)',
    lip: options.lip || '#c4635f',
    hairLine: options.hairLine || '#2a1b14',
  };

  ctx.save();
  ctx.translate(x, y);

  // ---- face shape: soft jaw, small chin ----
  const face = new Path2D();
  face.moveTo(-r, -r * 0.35);
  face.bezierCurveTo(-r, -r * 1.25, r, -r * 1.25, r, -r * 0.35);
  face.bezierCurveTo(r * 1.0, r * 0.45, r * 0.55, r * 1.0, 0, r * 1.06);
  face.bezierCurveTo(-r * 0.55, r * 1.0, -r * 1.0, r * 0.45, -r, -r * 0.35);
  face.closePath();

  const skinGrad = ctx.createLinearGradient(0, -r, 0, r * 1.1);
  skinGrad.addColorStop(0, style.skin);
  skinGrad.addColorStop(1, style.skinShade);
  ctx.fillStyle = skinGrad;
  ctx.fill(face);

  // skin shadow on the far side of the face
  ctx.save();
  ctx.clip(face);
  ctx.fillStyle = 'rgba(190,130,100,0.22)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.85, r * 0.15, r * 0.5, r * 1.1, 0.2, 0, Math.PI * 2);
  ctx.fill();
  // hair shadow across the forehead
  ctx.fillStyle = 'rgba(60,35,30,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.95, r * 1.1, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // face outline
  ctx.strokeStyle = 'rgba(120,80,70,0.55)';
  ctx.lineWidth = r * 0.035;
  ctx.stroke(face);

  // ---- blush ----
  ctx.fillStyle = 'rgba(255,130,130,0.20)';
  ellipsePath(ctx, -r * 0.58, r * 0.30, r * 0.20, r * 0.10); ctx.fill();
  ellipsePath(ctx, r * 0.58, r * 0.30, r * 0.20, r * 0.10); ctx.fill();

  // ---- eyes (size and spacing come from the identity profile) ----
  const eyeSize = Number(options.eyeSize) || 1;
  const eyeSpacing = Number(options.eyeSpacing) || 1;
  const eyeShape = options.eyeShape || 'round';
  const eyeW = r * 0.30 * eyeSize * (eyeShape === 'sharp' ? 1.08 : eyeShape === 'almond' ? 1.04 : 1);
  const eyeH = r * 0.22 * eyeSize * (eyeShape === 'sharp' ? 0.88 : eyeShape === 'almond' ? 0.94 : 1);
  const eyeY = -r * 0.02;
  const eyeX = r * 0.44 * eyeSpacing;
  const closed = (expression === 'closedsmile' || expression === 'laugh') ? 0.10 : blink;
  drawEye(ctx, -eyeX, eyeY, eyeW, eyeH, look, closed, style);
  drawEye(ctx, eyeX, eyeY, eyeW, eyeH, look, closed, style);

  // ---- eyebrows ----
  ctx.strokeStyle = style.hairLine;
  ctx.lineWidth = r * 0.055;
  ctx.lineCap = 'round';
  let tilt = 0;
  let lift = 0;
  if (expression === 'angry') tilt = r * 0.10 * power;
  if (expression === 'strongangry' || expression === 'determined') tilt = r * 0.13 * power;
  if (expression === 'sad' || expression === 'crying' || expression === 'disappointed') tilt = -r * 0.09 * power;
  if (expression === 'surprised' || expression === 'scared' || expression === 'shocked') lift = -r * 0.09 * power;
  if (expression === 'nervous') { tilt = -r * 0.05 * power; lift = -r * 0.05 * power; }
  if (expression === 'happy' || expression === 'smile' || expression === 'laugh' || expression === 'closedsmile') lift = -r * 0.04 * power;
  const browShape = options.browShape || 'soft';
  const arch = browShape === 'arched' ? 0.68 : browShape === 'straight' ? 0.44 : 0.52;
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, -r * 0.40 + lift - tilt);
  ctx.quadraticCurveTo(-r * 0.44, -r * arch + lift, -r * 0.18, -r * 0.40 + lift + tilt);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(r * 0.72, -r * 0.40 + lift - tilt);
  ctx.quadraticCurveTo(r * 0.44, -r * arch + lift, r * 0.18, -r * 0.40 + lift + tilt);
  ctx.stroke();

  // ---- age details ----
  const age = Number(options.age) || 16;
  if (age >= 55) {
    ctx.strokeStyle = 'rgba(150,105,85,0.45)';
    ctx.lineWidth = r * 0.02;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.62); ctx.lineTo(r * 0.42, -r * 0.62);
    ctx.moveTo(-r * 0.34, -r * 0.72); ctx.lineTo(r * 0.34, -r * 0.72);
    ctx.stroke();
    // cheek lines
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.34); ctx.lineTo(-r * 0.52, r * 0.62);
    ctx.moveTo(r * 0.62, r * 0.34); ctx.lineTo(r * 0.52, r * 0.62);
    ctx.stroke();
  } else if (age >= 35) {
    ctx.strokeStyle = 'rgba(150,105,85,0.25)';
    ctx.lineWidth = r * 0.015;
    ctx.beginPath();
    ctx.moveTo(-r * 0.30, -r * 0.66); ctx.lineTo(r * 0.30, -r * 0.66);
    ctx.stroke();
  }

  // ---- nose: a small shadow, not a blob ----
  ctx.strokeStyle = 'rgba(150,95,80,0.6)';
  ctx.lineWidth = r * 0.03;
  ctx.beginPath();
  ctx.moveTo(-r * 0.03, r * 0.26);
  ctx.lineTo(r * 0.03, r * 0.36);
  ctx.stroke();

  // ---- mouth ----
  // lip-sync: when the mouth is speaking (0..1), draw an open mouth instead of
  // the expression shape
  const mouthOpen = Number(options.mouthOpen) || 0;
  if (mouthOpen > 0.08) {
    const openH = r * (0.06 + 0.14 * mouthOpen);
    ctx.fillStyle = 'rgba(120,50,50,0.85)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.62, r * (0.10 + 0.10 * mouthOpen), openH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = style.lip;
    ctx.lineWidth = r * 0.045;
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.strokeStyle = style.lip;
  ctx.lineWidth = r * 0.045;
  ctx.beginPath();
  const my = r * 0.62;
  const mouthW = (options.mouthShape === 'wide') ? 1.35 : 1;
  if (expression === 'happy') {
    ctx.moveTo(-r * 0.22 * mouthW, my - r * 0.06);
    ctx.quadraticCurveTo(0, my + r * 0.20, r * 0.22 * mouthW, my - r * 0.06);
  } else if (expression === 'smile' || expression === 'calm') {
    ctx.moveTo(-r * 0.16 * mouthW, my);
    ctx.quadraticCurveTo(0, my + r * 0.10, r * 0.16 * mouthW, my);
  } else if (expression === 'sad' || expression === 'crying') {
    ctx.moveTo(-r * 0.16, my + r * 0.10);
    ctx.quadraticCurveTo(0, my - r * 0.04, r * 0.16, my + r * 0.10);
  } else if (expression === 'angry') {
    ctx.moveTo(-r * 0.18, my + r * 0.05);
    ctx.lineTo(r * 0.18, my - r * 0.02);
  } else if (expression === 'surprised' || expression === 'scared' || expression === 'shocked') {
    ctx.ellipse(0, my, r * 0.10 * power, r * 0.13 * power, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(120,50,50,0.75)';
    ctx.fill();
  } else if (expression === 'laugh' || expression === 'closedsmile') {
    // big open smile
    ctx.moveTo(-r * 0.24 * mouthW, my - r * 0.08);
    ctx.quadraticCurveTo(0, my + r * 0.28 * power, r * 0.24 * mouthW, my - r * 0.08);
    ctx.quadraticCurveTo(0, my + r * 0.10, -r * 0.24 * mouthW, my - r * 0.08);
    ctx.fillStyle = 'rgba(120,50,50,0.75)';
    ctx.fill();
  } else if (expression === 'strongangry') {
    ctx.moveTo(-r * 0.20 * mouthW, my + r * 0.06);
    ctx.lineTo(r * 0.20 * mouthW, my - r * 0.04);
  } else if (expression === 'determined') {
    ctx.moveTo(-r * 0.18 * mouthW, my);
    ctx.lineTo(r * 0.18 * mouthW, my);
  } else if (expression === 'nervous') {
    ctx.moveTo(-r * 0.16 * mouthW, my + r * 0.03);
    ctx.quadraticCurveTo(-r * 0.05, my - r * 0.02, 0, my + r * 0.04);
    ctx.quadraticCurveTo(r * 0.06, my + r * 0.08, r * 0.16 * mouthW, my + r * 0.02);
  } else if (expression === 'disappointed') {
    ctx.moveTo(-r * 0.14 * mouthW, my + r * 0.06);
    ctx.quadraticCurveTo(0, my - r * 0.02, r * 0.14 * mouthW, my + r * 0.06);
  } else {
    ctx.moveTo(-r * 0.14, my);
    ctx.lineTo(r * 0.14, my);
  }
  ctx.stroke();

  // tears for crying
  if (expression === 'crying') {
    ctx.fillStyle = 'rgba(120,190,255,0.85)';
    ellipsePath(ctx, -r * 0.44, r * 0.22, r * 0.05, r * 0.10); ctx.fill();
    ellipsePath(ctx, r * 0.44, r * 0.22, r * 0.05, r * 0.10); ctx.fill();
  }

  ctx.restore();
}
