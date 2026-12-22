// draw.js - the character, drawn with Canvas2D in a logical 360x640 space.
// The caller scales. Nothing here reads pixels or allocates per frame beyond
// the small arrays of path points.

const LOGICAL_W = 360;
const LOGICAL_H = 640;

// Where the head turns around, in logical space.
const NECK = { x: 180, y: 292 };

// A darker and a lighter version of a colour, for shading.
export function shade(hex, amount) {
  const text = String(hex || '#000000').replace('#', '');
  const full = text.length === 3 ? text.split('').map((c) => c + c).join('') : text;
  const value = parseInt(full, 16);
  if (!Number.isFinite(value)) return hex;
  const r = Math.max(0, Math.min(255, ((value >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((value >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (value & 255) + amount));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function rgba(hex, alpha) {
  const text = String(hex || '#000000').replace('#', '');
  const full = text.length === 3 ? text.split('').map((c) => c + c).join('') : text;
  const value = parseInt(full, 16);
  if (!Number.isFinite(value)) return 'rgba(0,0,0,' + alpha + ')';
  return 'rgba(' + ((value >> 16) & 255) + ',' + ((value >> 8) & 255) + ',' + (value & 255) + ',' + alpha + ')';
}

// The face outline, as cubic beziers, in head-local space (0,0 = the neck).
function facePath(ctx, jaw = 1) {
  // A wider jaw gives a square, heavier face.
  const chin = 30 * jaw;
  const side = 60 * jaw;
  ctx.beginPath();
  ctx.moveTo(0, -186);
  ctx.bezierCurveTo(46, -186, 62, -150, 62, -104);
  ctx.bezierCurveTo(62, -56, side, -18, 0, -6);
  ctx.bezierCurveTo(-side, -18, -62, -56, -62, -104);
  ctx.bezierCurveTo(-62, -150, -46, -186, 0, -186);
  ctx.closePath();
}

// A moustache, the clearest sign of a village outlaw.
function drawMoustache(ctx, style, colour) {
  if (style === 'none') return;
  ctx.save();
  ctx.fillStyle = colour;
  if (style === 'handlebar') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -50);
      ctx.quadraticCurveTo(side * 20, -56, side * 32, -44);
      ctx.quadraticCurveTo(side * 24, -34, side * 8, -42);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'full') {
    ctx.beginPath();
    ctx.moveTo(-18, -54);
    ctx.quadraticCurveTo(0, -62, 18, -54);
    ctx.quadraticCurveTo(0, -44, -18, -54);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(-11, -52);
    ctx.quadraticCurveTo(0, -57, 11, -52);
    ctx.quadraticCurveTo(0, -48, -11, -52);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// A beard or stubble around the jaw.
function drawBeard(ctx, style, colour) {
  if (style === 'none') return;
  ctx.save();
  ctx.fillStyle = style === 'stubble' ? rgba(colour, 0.28) : colour;
  if (style === 'stubble') {
    // Dots on the jaw, not a shape: stubble should not look like a mask.
    for (let index = 0; index < 46; index++) {
      const angle = Math.PI * (0.15 + (index / 46) * 0.7);
      const x = Math.cos(angle) * 54;
      const y = -40 - Math.sin(angle) * 44;
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'goatee') {
    ctx.beginPath();
    ctx.moveTo(-9, -40);
    ctx.quadraticCurveTo(0, -30, 9, -40);
    ctx.quadraticCurveTo(0, -18, -9, -40);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(-56, -70);
    ctx.quadraticCurveTo(-44, -10, 0, -4);
    ctx.quadraticCurveTo(44, -10, 56, -70);
    ctx.quadraticCurveTo(30, -34, 0, -32);
    ctx.quadraticCurveTo(-30, -34, -56, -70);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Simple arms, so a body is not just a tube. They follow the build.
function drawArms(ctx, params, shoulder, width) {
  const reach = 96 * shoulder;
  ctx.fillStyle = shade(params.outfit, -34);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 40, 8);
    ctx.quadraticCurveTo(side * (reach + 6), 62, side * (reach - 2), 150);
    ctx.quadraticCurveTo(side * (reach - 16), 152, side * (reach - 18), 142);
    ctx.quadraticCurveTo(side * (reach - 14), 64, side * 28, 12);
    ctx.closePath();
    ctx.fill();
  }
}

// One eye. openness 1 = wide, 0 = shut. lookX / lookY move the iris.
function drawEye(ctx, x, y, scale, openness, params, lookX, lookY, flip) {
  const width = 21 * scale;
  const height = 27 * scale * Math.max(0.02, openness);
  const colour = params.eye;

  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);

  if (openness < 0.12) {
    // Shut: just the lash line.
    ctx.beginPath();
    ctx.moveTo(-width, 0);
    ctx.quadraticCurveTo(0, height * 0.9 + 2, width, 0);
    ctx.strokeStyle = '#2a2230';
    ctx.lineWidth = 3 * scale;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
    return;
  }

  // The white of the eye.
  ctx.beginPath();
  ctx.ellipse(0, 0, width, height, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // The iris, a vertical gradient from dark to light.
  const gradient = ctx.createLinearGradient(0, -height * 0.8, 0, height * 0.8);
  gradient.addColorStop(0, shade(colour, -50));
  gradient.addColorStop(0.55, colour);
  gradient.addColorStop(1, shade(colour, 60));

  const irisX = lookX * width * 0.3;
  const irisY = lookY * height * 0.25;
  ctx.beginPath();
  ctx.ellipse(irisX, irisY, width * 0.72, height * 0.78, 0, 0, Math.PI * 2);
  ctx.fillStyle = gradient;
  ctx.fill();

  // The pupil.
  ctx.beginPath();
  ctx.ellipse(irisX, irisY, width * 0.34, height * 0.44, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#231b2b';
  ctx.fill();

  // Two highlights.
  ctx.beginPath();
  ctx.ellipse(irisX - width * 0.26, irisY - height * 0.3, width * 0.2, height * 0.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(irisX + width * 0.22, irisY + height * 0.28, width * 0.11, height * 0.11, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fill();

  // The upper lash, a thick stroke.
  ctx.beginPath();
  ctx.ellipse(0, 0, width, height, 0, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = '#2a2230';
  ctx.lineWidth = 4 * scale;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

// The mouth: a small smile when closed, an open shape when talking.
function drawMouth(ctx, x, y, openness, curve) {
  ctx.save();
  ctx.translate(x, y);

  const corners = curve === undefined ? 5 : 5 * curve;

  if (openness < 0.1) {
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.quadraticCurveTo(0, corners, 8, 0);
    ctx.strokeStyle = '#a4525c';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
    return;
  }

  const height = 4 + openness * 16;
  const width = 9 + openness * 5;

  ctx.beginPath();
  ctx.moveTo(-width, 0);
  ctx.quadraticCurveTo(0, -height * 0.35, width, 0);
  ctx.quadraticCurveTo(0, height, -width, 0);
  ctx.closePath();
  ctx.fillStyle = '#8e3f4a';
  ctx.fill();

  // The tongue.
  ctx.beginPath();
  ctx.ellipse(0, height * 0.45, width * 0.55, height * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e0737f';
  ctx.fill();

  ctx.restore();
}

// Back hair, which sways with the pose.
function drawBackHair(ctx, params, sway, style) {
  const hair = params.hair;
  ctx.save();
  ctx.translate(NECK.x, NECK.y);
  ctx.rotate((sway * Math.PI) / 180);

  ctx.beginPath();
  if (style === 'short') {
    ctx.moveTo(-70, -130);
    ctx.bezierCurveTo(-84, -70, -80, -30, -62, -14);
    ctx.bezierCurveTo(-30, 2, 30, 2, 62, -14);
    ctx.bezierCurveTo(80, -30, 84, -70, 70, -130);
    ctx.bezierCurveTo(34, -166, -34, -166, -70, -130);
  } else if (style === 'bob') {
    ctx.moveTo(-78, -120);
    ctx.bezierCurveTo(-96, -40, -92, 30, -60, 44);
    ctx.bezierCurveTo(-20, 58, 20, 58, 60, 44);
    ctx.bezierCurveTo(92, 30, 96, -40, 78, -120);
    ctx.bezierCurveTo(40, -150, -40, -150, -78, -120);
  } else {
    ctx.moveTo(-82, -130);
    ctx.bezierCurveTo(-112, -20, -104, 120, -74, 210);
    ctx.bezierCurveTo(-30, 236, 30, 236, 74, 210);
    ctx.bezierCurveTo(104, 120, 112, -20, 82, -130);
    ctx.bezierCurveTo(40, -166, -40, -166, -82, -130);
  }
  ctx.closePath();
  ctx.fillStyle = shade(hair, -26);
  ctx.fill();
  ctx.restore();
}

// The body, collar and ribbon.
function drawBody(ctx, params, breathe, lean = 0, shoulder = 0) {
  const top = NECK.y + 6;
  ctx.save();
  ctx.translate(NECK.x, top);
  // A pose can lean the body and lift or drop the shoulders a little.
  ctx.rotate(((Number(lean) || 0) * Math.PI) / 180);
  ctx.scale(1 + (Number(shoulder) || 0) * 0.01, breathe);

  // A broader build gives wider shoulders, but the body stays in proportion
  // with the head instead of swallowing the frame.
  const wide = 1 + ((params.lookNumbers && params.lookNumbers.shoulder ? params.lookNumbers.shoulder : 1) - 1) * 0.6;
  if (params.lookNumbers && params.lookNumbers.shoulder) {
    drawArms(ctx, params, params.lookNumbers.shoulder, 120);
  }

  // Shoulders and torso.
  ctx.beginPath();
  ctx.moveTo(-38 * wide, 0);
  ctx.bezierCurveTo(-64 * wide, 12, -72 * wide, 58, -76 * wide, 110);
  ctx.lineTo(-80 * wide, 246);
  ctx.lineTo(80 * wide, 246);
  ctx.lineTo(76 * wide, 110);
  ctx.bezierCurveTo(72 * wide, 58, 64 * wide, 12, 38 * wide, 0);
  ctx.closePath();
  ctx.fillStyle = params.outfit;
  ctx.fill();

  // Collar.
  ctx.beginPath();
  ctx.moveTo(-42, 0);
  ctx.quadraticCurveTo(0, 26, 42, 0);
  ctx.quadraticCurveTo(0, 44, -42, 0);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Ribbon, unless the character wears an open collar.
  if (params.openCollar) {
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(0, 16);
  ctx.lineTo(-26, 4);
  ctx.lineTo(-26, 30);
  ctx.closePath();
  ctx.fillStyle = params.ribbon;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 16);
  ctx.lineTo(26, 4);
  ctx.lineTo(26, 30);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 17, 6, 0, Math.PI * 2);
  ctx.fillStyle = shade(params.ribbon, -30);
  ctx.fill();

  ctx.restore();
}

// The neck, between the body and the head.
function drawNeck(ctx, params) {
  ctx.beginPath();
  ctx.roundRect(NECK.x - 17, NECK.y - 40, 34, 52, 12);
  ctx.fillStyle = shade(params.skin, -12);
  ctx.fill();
}

// Everything that goes on the head, in head-local space.
function drawHead(ctx, pose, params) {
  const look = params.lookNumbers || { jaw: 1, brow: 3, moustache: 'none', beard: 'none' };
  const style = params.hairStyle;

  // Face, shaped by the look.
  facePath(ctx, look.jaw);
  ctx.fillStyle = params.skin;
  ctx.fill();
  ctx.strokeStyle = rgba('#7a4a3a', 0.35);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Blush: stronger for a shy or crying expression.
  const blushAlpha = 0.5 + (pose.blush || 0) * 0.4;
  for (const side of [-1, 1]) {
    const gradient = ctx.createRadialGradient(side * 38, -62, 1, side * 38, -62, 20);
    gradient.addColorStop(0, rgba('#ff8f9a', blushAlpha));
    gradient.addColorStop(1, rgba('#ff8f9a', 0));
    ctx.beginPath();
    ctx.ellipse(side * 38, -62, 20, 12, 0, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
  }

  // Eyes. The expression can narrow or widen them, but a blink still wins.
  const openness = Math.max(0, Math.min(1.2, pose.blink * (pose.eyeOpen === undefined ? 1 : pose.eyeOpen)));
  drawEye(ctx, -27, -104, 1, openness, params, pose.eyeLookX, pose.eyeLookY, false);
  drawEye(ctx, 27, -104, 1, openness, params, pose.eyeLookX, pose.eyeLookY, true);

  // Brows: the tilt turns them angry or sad, the lift raises them, and the
  // look sets how heavy they are.
  const tilt = (pose.browTilt || 0) * 6;
  const lift = pose.browLift || 0;
  const browWeight = look.brow || 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 44, -134 - lift + tilt);
    ctx.quadraticCurveTo(side * 27, -142 - lift, side * 11, -136 - lift - tilt);
    ctx.strokeStyle = shade(params.hair, -60);
    ctx.lineWidth = browWeight;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Nose.
  ctx.beginPath();
  ctx.moveTo(2, -72);
  ctx.quadraticCurveTo(6, -66, 0, -64);
  ctx.strokeStyle = rgba('#a06a58', 0.6);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Facial hair sits over the mouth and jaw.
  drawBeard(ctx, look.beard, shade(params.hair, -20));
  drawMoustache(ctx, look.moustache, shade(params.hair, -30));

  // Mouth: the expression sets the corners, talking opens it.
  drawMouth(ctx, 0, -44, pose.mouth, pose.mouthCurve);

  // Tears, for crying and for being afraid.
  if (pose.tears) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 27, -92, 3.2, 6 * pose.tears, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(150,205,255,0.85)';
      ctx.fill();
    }
  }

  // Bangs and locks on top.
  drawFrontHair(ctx, params, style);
}

function drawFrontHair(ctx, params, style) {
  const hair = params.hair;
  if (params.bald) return;

  // Bangs across the forehead.
  ctx.beginPath();
  ctx.moveTo(-62, -140);
  ctx.bezierCurveTo(-58, -186, 58, -186, 62, -140);
  ctx.bezierCurveTo(52, -152, 34, -160, 16, -150);
  ctx.bezierCurveTo(4, -168, -18, -170, -30, -148);
  ctx.bezierCurveTo(-44, -158, -56, -152, -62, -140);
  ctx.closePath();
  ctx.fillStyle = hair;
  ctx.fill();

  // Side locks.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    const length = style === 'short' ? 26 : style === 'bob' ? 54 : 96;
    ctx.moveTo(side * 60, -140);
    ctx.bezierCurveTo(side * 74, -100, side * 70, -60 + length, side * 52, -40 + length);
    ctx.bezierCurveTo(side * 44, -80, side * 46, -120, side * 60, -140);
    ctx.closePath();
    ctx.fillStyle = shade(hair, -12);
    ctx.fill();
  }

  // Ahoge: the little strand that sticks up.
  ctx.beginPath();
  ctx.moveTo(-6, -182);
  ctx.quadraticCurveTo(10, -214, 30, -206);
  ctx.quadraticCurveTo(12, -198, 4, -180);
  ctx.closePath();
  ctx.fillStyle = hair;
  ctx.fill();

  // A soft highlight on the hair.
  ctx.beginPath();
  ctx.ellipse(-18, -168, 26, 7, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = rgba('#ffffff', 0.3);
  ctx.fill();
}

import { drawDetailedCharacter } from './character-art.js';

// The whole character.
export function drawCharacter(ctx, pose, params) {
  // A designed character is drawn by the layered art module.
  if (params && params.detailed) {
    drawDetailedCharacter(ctx, pose, params);
    return;
  }
  const style = params.hairStyle === 'short' ? 'short' : params.hairStyle === 'bob' ? 'bob' : 'long';

  // Back hair first, so the body and face sit on top of it.
  drawBackHair(ctx, params, pose.hairSway, style);

  drawBody(ctx, params, pose.breathe, pose.lean, pose.shoulder);
  drawNeck(ctx, params);

  // The head group turns around the neck.
  ctx.save();
  ctx.translate(NECK.x, NECK.y);
  ctx.rotate((pose.tilt * Math.PI) / 180);
  drawHead(ctx, pose, params);
  ctx.restore();
}

export { LOGICAL_W, LOGICAL_H, NECK };
