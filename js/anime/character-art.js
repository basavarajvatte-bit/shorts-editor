// character-art.js - a layered, detailed character drawn from a look.
// Every part is its own function, so a part can be fixed without touching the
// rest. Deterministic: no random values, the same look always draws the same.
//
// Head-local space: (0, 0) is the neck, the face rises to y = -186.
// Body-local space: (0, 0) is the base of the neck, the feet are near y = 300.

import { createRig, solveTwoBoneIK } from './rig-solver.js';
import { bodyAt, bodyFor, legsFor, spineAt, blendBodies, lookForPose } from './body-rig.js';
import { faceTurnFor, faceShiftFor, headAnchor } from './test-hooks.js';

function shade(hex, amount) {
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

// --- the face -----------------------------------------------------------

// An angular face: broad cheekbones, a strong square jaw, a defined chin.
function faceShape(ctx, look, turn) {
  const jaw = 1.08 * (Number(look.jawWidth) || 1);
  const near = 1 - Math.abs(turn) * 0.3;           // the far side narrows
  ctx.beginPath();
  // Wider cheeks, a narrower jaw and a soft chin point: an anime face, not an oval.
  ctx.moveTo(-4 + turn * 6, -188);
  ctx.bezierCurveTo(42, -187, 60 * near, -152, 60 * near, -106);
  ctx.bezierCurveTo(60 * near, -80, 46 * near, -50, 30 * jaw, -26);
  ctx.bezierCurveTo(22 * jaw, -14, 10, -5, 2 + turn * 4, -2);
  ctx.bezierCurveTo(-6, -5, -20 * jaw, -14, -30 * jaw, -26);
  ctx.bezierCurveTo(-46 * near, -50, -60 * near, -80, -60 * near, -106);
  ctx.bezierCurveTo(-60 * near, -152, -42, -187, -4 + turn * 6, -188);
  ctx.closePath();
}

// Cel shading: one flat shadow plane down the far side and under the jaw.
function faceShading(ctx, look, turn) {
  ctx.save();
  ctx.clip();
  ctx.fillStyle = rgba(shade(look.skinTone, -34), 0.32);
  ctx.beginPath();
  ctx.moveTo(-70 + turn * 26, -190);
  ctx.bezierCurveTo(-40 + turn * 26, -150, -34 + turn * 26, -70, -20 + turn * 26, -6);
  ctx.lineTo(-80, -6);
  ctx.lineTo(-80, -190);
  ctx.closePath();
  ctx.fill();

  // Cheek shading: a faint warm band, not a dark patch on the face.
  ctx.fillStyle = rgba(shade(look.skinTone, -18), 0.16);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 44 * (side > 0 ? 1 - Math.abs(turn) * 0.2 : 1), -58, 10, 14, side * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function ears(ctx, look, turn) {
  const skin = look.skinTone;
  for (const side of [-1, 1]) {
    // The far ear hides behind the head in a three-quarter view.
    const hidden = (side > 0 && turn > 0.2) || (side < 0 && turn < -0.2);
    if (hidden) continue;
    const x = side * (58 + Math.abs(turn) * 4);
    ctx.beginPath();
    ctx.ellipse(x, -96, 9, 16, side * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = shade(skin, -10);
    ctx.fill();
    ctx.strokeStyle = rgba(shade(skin, -60), 0.5);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x + side * 1.5, -96, 5, -1.2, 1.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + side * 1.5, -92, 3, -0.6, 1.4);
    ctx.strokeStyle = rgba(shade(skin, -50), 0.45);
    ctx.stroke();
  }
}

// A narrow villain eye: heavy upper lid, dark iris, one highlight.
function eye(ctx, x, y, look, pose, side, turn) {
  const openness = Math.max(0.06, Math.min(1.2, (pose.blink === undefined ? 1 : pose.blink) * (pose.eyeOpen || 1)));
  const narrow = look.eyeShape === 'narrow' ? 0.52 : 1;
  // Anime eyes are large for the face: a little wider and taller than before.
  const width = 19 * (side > 0 ? 1 - Math.abs(turn) * 0.3 : 1);
  const height = 15 * narrow * openness;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(side * 0.06 - (pose.browTilt || 0) * 0.05);

  if (openness < 0.12) {
    ctx.beginPath();
    ctx.moveTo(-width, 0);
    ctx.quadraticCurveTo(0, 5, width, 0);
    ctx.strokeStyle = '#241d20';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
    return;
  }

  // The white, then a heavy lid over the top of it.
  ctx.beginPath();
  ctx.ellipse(0, 0, width, height, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f4efe6';
  ctx.fill();

  const irisX = (pose.eyeLookX || 0) * width * 0.3;
  const iris = ctx.createLinearGradient(0, -height, 0, height);
  iris.addColorStop(0, shade(look.eyeColour, -60));
  iris.addColorStop(1, shade(look.eyeColour, 30));
  ctx.beginPath();
  ctx.ellipse(irisX, 0, width * 0.62, height * 0.95, 0, 0, Math.PI * 2);
  ctx.fillStyle = iris;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(irisX, 0, width * 0.3, height * 0.55, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#1a1418';
  ctx.fill();
  // A glow at the bottom of the iris, like anime eyes have.
  const glow = ctx.createLinearGradient(0, 0, 0, height * 0.95);
  glow.addColorStop(0, 'rgba(255,255,255,0)');
  glow.addColorStop(1, 'rgba(255,255,255,0.45)');
  ctx.beginPath();
  ctx.ellipse(irisX, height * 0.2, width * 0.5, height * 0.7, 0, 0, Math.PI * 2);
  ctx.fillStyle = glow;
  ctx.fill();

  // Two highlights: one big at the top-left, one small at the bottom-right.
  ctx.beginPath();
  ctx.arc(irisX - width * 0.2, -height * 0.3, 2.8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(irisX + width * 0.25, height * 0.35, 1.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fill();

  // The heavy upper lid.
  ctx.beginPath();
  ctx.moveTo(-width - 1, -height * 0.2);
  ctx.quadraticCurveTo(0, -height * 1.5, width + 1, -height * 0.2);
  ctx.lineTo(width + 1, -height * 1.6);
  ctx.lineTo(-width - 1, -height * 1.6);
  ctx.closePath();
  ctx.fillStyle = look.skinTone;
  ctx.fill();
  ctx.strokeStyle = '#241d20';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-width - 1, -height * 0.2);
  ctx.quadraticCurveTo(0, -height * 1.5, width + 1, -height * 0.2);
  ctx.stroke();

  // A lash flick at the outer corner.
  ctx.beginPath();
  ctx.moveTo(side * width, -height * 0.5);
  ctx.lineTo(side * (width + 6), -height * 0.9);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function brows(ctx, look, pose, turn) {
  const weight = look.browStyle === 'thick' || look.browStyle === 'angry' ? 5 : 3;
  // A 7 px tilt and a 1x lift read as almost no change at video size.
  const tilt = (pose.browTilt || 0) * 11;
  const lift = (pose.browLift || 0) * 1.8;
  for (const side of [-1, 1]) {
    const near = side > 0 ? 1 - Math.abs(turn) * 0.3 : 1;
    ctx.beginPath();
    ctx.moveTo(side * 44 * near, -122 - lift + tilt);
    ctx.quadraticCurveTo(side * 30 * near, -132 - lift, side * 12 * near, -124 - lift + tilt * 1.6);
    ctx.strokeStyle = '#241d20';
    ctx.lineWidth = weight;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function nose(ctx, look, turn) {
  const x = turn * 18;
  ctx.strokeStyle = rgba(shade(look.skinTone, -70), 0.55);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 3, -92);
  ctx.quadraticCurveTo(x + 5, -70, x + 2, -58);
  ctx.quadraticCurveTo(x - 4, -54, x - 8, -57);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x - 7, -58, 3, 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba(shade(look.skinTone, -80), 0.5);
  ctx.fill();
  // A soft shadow under the nose, so it sits on the face.
  ctx.beginPath();
  ctx.ellipse(x, -52, 9, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = rgba(shade(look.skinTone, -40), 0.22);
  ctx.fill();
}

// The curled handlebar moustache: two thick ends curling up and out.
function moustache(ctx, look, turn, colour) {
  if (look.moustache === 'none') return;
  const y = -48;
  const x = turn * 16;
  const big = look.moustache === 'handlebar' ? 1.25 : look.moustache === 'full' ? 1 : 0.6;
  ctx.save();
  ctx.fillStyle = colour;
  ctx.strokeStyle = shade(colour, -30);
  ctx.lineWidth = 1;

  // The centre, thin enough to leave the mouth visible.
  ctx.beginPath();
  ctx.moveTo(x - 12 * big, y);
  ctx.quadraticCurveTo(x, y - 6 * big, x + 12 * big, y);
  ctx.quadraticCurveTo(x, y + 2, x - 12 * big, y);
  ctx.closePath();
  ctx.fill();

  if (look.moustache === 'handlebar') {
    for (const side of [-1, 1]) {
      const near = side > 0 ? 1 - Math.abs(turn) * 0.35 : 1;
      ctx.beginPath();
      ctx.moveTo(x + side * 10 * big, y + 1);
      ctx.bezierCurveTo(
        x + side * 26 * big * near, y - 4,
        x + side * 34 * big * near, y - 18,
        x + side * 30 * big * near, y - 26,
      );
      ctx.bezierCurveTo(
        x + side * 34 * big * near, y - 14,
        x + side * 26 * big * near, y + 2,
        x + side * 10 * big, y + 5,
      );
      ctx.closePath();
      ctx.fill();
      // A few hair strokes, so it reads as hair.
      ctx.strokeStyle = rgba(shade(colour, 40), 0.55);
      ctx.lineWidth = 1;
      for (let index = 0; index < 3; index++) {
        ctx.beginPath();
        ctx.moveTo(x + side * (12 + index * 6) * big, y + 2);
        ctx.quadraticCurveTo(x + side * (18 + index * 6) * big, y - 8, x + side * (24 + index * 4) * big, y - 16);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// Stubble along the jaw and a little chin beard.
function beard(ctx, look, colour) {
  if (look.beard === 'none') return;
  ctx.save();
  if (look.beard === 'stubble' || look.beard === 'goatee') {
    ctx.fillStyle = rgba(colour, 0.3);
    // Along the jaw only, below the mouth, so the face stays readable.
    for (let index = 0; index < 44; index++) {
      const through = index / 44;
      const x = -40 + through * 80;
      const y = -18 + Math.abs(through - 0.5) * 26;
      ctx.fillRect(x, y, 1.4, 2);
    }
    if (look.beard === 'goatee') {
      ctx.beginPath();
      ctx.moveTo(-9, -34);
      ctx.quadraticCurveTo(0, -22, 9, -34);
      ctx.quadraticCurveTo(0, -14, -9, -34);
      ctx.closePath();
      ctx.fillStyle = colour;
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-50, -70);
    ctx.quadraticCurveTo(-40, -8, 0, -2);
    ctx.quadraticCurveTo(40, -8, 50, -70);
    ctx.quadraticCurveTo(26, -32, 0, -30);
    ctx.quadraticCurveTo(-26, -32, -50, -70);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }
  ctx.restore();
}

// Short, uneven hair in clumps, with a hairline.
// The hair behind the head: the long fall of the side/back hair. Drawn before
// the face, so it frames the cheeks instead of lying on top of them.
function hairBack(ctx, look, turn, colour) {
  if (look.hairStyle === 'bald') return;
  const short = look.hairStyle === 'short';
  const drop = short ? -20 : 200;
  ctx.save();
  ctx.fillStyle = shade(colour, -12);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 56, -132);
    ctx.bezierCurveTo(side * 68, -96, side * 66, 10, side * 54, drop);
    ctx.bezierCurveTo(side * 52, -40, side * 52, -100, side * 56, -132);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// The hair in front: the skull mass, the clumps and one thin strand per side
// that sits on the face edge instead of across the cheek.
function hair(ctx, look, turn, colour) {
  if (look.hairStyle === 'bald') return;
  const short = look.hairStyle === 'short';
  ctx.save();
  ctx.fillStyle = colour;

  // The mass over the skull.
  ctx.beginPath();
  ctx.moveTo(-60, -120);
  ctx.bezierCurveTo(-64, -180, -20, -196, 4 + turn * 6, -196);
  ctx.bezierCurveTo(30, -196, 64, -178, 60, -120);
  ctx.bezierCurveTo(52, -150, 34, -160, 16, -150);
  ctx.bezierCurveTo(6, -168, -20, -172, -32, -146);
  ctx.bezierCurveTo(-44, -158, -54, -150, -60, -120);
  ctx.closePath();
  ctx.fill();

  // Curved locks along the top instead of flat triangles: each lock leans a
  // little and ends in a soft point.
  for (let index = 0; index < 7; index++) {
    const x = -54 + index * 16;
    const lean = (index % 2 ? 1 : -1) * 5;
    const top = -196 - (index % 3) * 5;
    ctx.beginPath();
    ctx.moveTo(x, -166);
    ctx.bezierCurveTo(x - 4, -180, x + 2 + lean, top + 8, x + 10 + lean, top);
    ctx.bezierCurveTo(x + 13 + lean, top + 14, x + 17, -178, x + 17, -166);
    ctx.closePath();
    ctx.fill();
  }

  // The fringe casts a soft shadow on the forehead, so the hair has depth.
  ctx.fillStyle = rgba(shade(colour, -45), 0.16);
  ctx.beginPath();
  ctx.ellipse(turn * 4, -152, 46, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // A thin strand on each side, kept on the face edge (not over the cheek).
  const strandDrop = short ? -70 : 60;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 58, -128);
    ctx.bezierCurveTo(side * 62, -100, side * 62, -40, side * 58, strandDrop);
    ctx.bezierCurveTo(side * 54, -60, side * 54, -104, side * 54, -128);
    ctx.closePath();
    ctx.fill();
  }

  // A highlight band across the top, plus a short shine on the side.
  ctx.beginPath();
  ctx.ellipse(-14 + turn * 6, -172, 26, 6, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = rgba('#ffffff', 0.22);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-40 + turn * 6, -150, 10, 3, 0.5, 0, Math.PI * 2);
  ctx.fillStyle = rgba('#ffffff', 0.16);
  ctx.fill();
  ctx.restore();
}

function mouth(ctx, pose, look) {
  const curve = pose.mouthCurve === undefined ? 0.1 : pose.mouthCurve;
  const open = Math.max(0, Math.min(1, pose.mouth || 0));
  ctx.save();
  ctx.translate(0, -30);
  if (open < 0.12) {
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.quadraticCurveTo(0, 9 * curve + 1, 11, 0);
    ctx.strokeStyle = '#7d3a42';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.stroke();
    // A soft lower lip, so the mouth is not just one line.
    ctx.beginPath();
    ctx.moveTo(-7, 4.5);
    ctx.quadraticCurveTo(0, 6.5 + 2 * curve, 7, 4.5);
    ctx.strokeStyle = rgba(shade(look.skinTone, -30), 0.55);
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else {
    const height = 5 + open * 18;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.quadraticCurveTo(0, -4, 12, 0);
    ctx.quadraticCurveTo(0, height, -12, 0);
    ctx.closePath();
    ctx.fillStyle = '#6e2a34';
    ctx.fill();
    ctx.strokeStyle = '#4a1a22';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.quadraticCurveTo(0, -4, 12, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, height * 0.55, 7, height * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#c4576a';
    ctx.fill();
  }
  ctx.restore();
}

// --- the rig -------------------------------------------------------------
// Joint angles in degrees. Positive bends the limb the way the body bends.

export const POSES_RIG = {
  standing_neutral:      { arms: [{ s: 8, e: 6, g: 'relaxed' }, { s: 8, e: 6, g: 'relaxed' }], legs: [{ h: 2, k: 0 }, { h: -2, k: 0 }], lean: 0 },
  standing_relaxed:      { arms: [{ s: 10, e: 8, g: 'relaxed' }, { s: -4, e: 2, g: 'relaxed' }], legs: [{ h: 3, k: 2 }, { h: -4, k: 0 }], lean: 1 },
  standing_confident:    { arms: [{ s: 14, e: 18, g: 'fist' }, { s: 14, e: 18, g: 'fist' }], legs: [{ h: 4, k: 0 }, { h: -4, k: 0 }], lean: -2 },
  hands_on_hips:         { arms: [{ target: { x: 34, y: 52 }, g: 'fist' }, { target: { x: 34, y: 52 }, g: 'fist' }], legs: [{ h: 3, k: 0 }, { h: -3, k: 0 }], lean: -2 },
  arms_crossed:          { arms: [{ target: { x: 16, y: 40 }, g: 'grip' }, { target: { x: 16, y: 40 }, g: 'grip' }], legs: [{ h: 2, k: 0 }, { h: -2, k: 0 }], lean: 0 },
  pointing_right:        { arms: [{ target: { x: 96, y: -6 }, g: 'point' }, { s: 8, e: 6, g: 'relaxed' }], legs: [{ h: 3, k: 0 }, { h: -3, k: 0 }], lean: 2 },
  pointing_left:         { arms: [{ s: 8, e: 6, g: 'relaxed' }, { s: -92, e: 0, g: 'point' }], legs: [{ h: 3, k: 0 }, { h: -3, k: 0 }], lean: 2 },
  waving:                { arms: [{ target: { x: 70, y: -70 }, g: 'palm' }, { s: 8, e: 6, g: 'relaxed' }], legs: [{ h: 2, k: 0 }, { h: -2, k: 0 }], lean: -1 },
  hands_on_hips_alt:     { arms: [{ s: 42, e: 96, g: 'fist' }, { s: -42, e: 96, g: 'fist' }], legs: [{ h: 3, k: 0 }, { h: -3, k: 0 }], lean: -2 },
  fists:                 { arms: [{ target: { x: 40, y: 26 }, g: 'fist' }, { target: { x: 40, y: 26 }, g: 'fist' }], legs: [{ h: 5, k: 4 }, { h: -5, k: 4 }], lean: 3 },
  leaning_forward:       { arms: [{ s: 22, e: 30, g: 'palm' }, { s: 22, e: 30, g: 'palm' }], legs: [{ h: 6, k: 4 }, { h: -8, k: 2 }], lean: 10 },
  leaning_backward:      { arms: [{ s: 4, e: 10, g: 'relaxed' }, { s: 4, e: 10, g: 'relaxed' }], legs: [{ h: -6, k: 2 }, { h: 8, k: 0 }], lean: -9 },
  sitting:               { arms: [{ s: 18, e: 34, g: 'relaxed' }, { s: 18, e: 34, g: 'relaxed' }], legs: [{ h: 82, k: 84 }, { h: 82, k: 84 }], lean: 3, sit: 1 },
  sitting_floor:         { arms: [{ s: 22, e: 40, g: 'relaxed' }, { s: 22, e: 40, g: 'relaxed' }], legs: [{ h: 96, k: 100 }, { h: 96, k: 100 }], lean: 6, sit: 1 },
  looking_left:          { arms: [{ s: 8, e: 6, g: 'relaxed' }, { s: 8, e: 6, g: 'relaxed' }], legs: [{ h: 2, k: 0 }, { h: -2, k: 0 }], lean: 0 },
  looking_right:         { arms: [{ s: 8, e: 6, g: 'relaxed' }, { s: 8, e: 6, g: 'relaxed' }], legs: [{ h: 2, k: 0 }, { h: -2, k: 0 }], lean: 0 },
  crying_posture:        { arms: [{ s: 26, e: 92, g: 'palm' }, { s: 26, e: 92, g: 'palm' }], legs: [{ h: 4, k: 2 }, { h: -4, k: 2 }], lean: 8 },
  laughing_posture:      { arms: [{ s: 26, e: 58, g: 'palm' }, { s: 26, e: 58, g: 'palm' }], legs: [{ h: 3, k: 0 }, { h: -3, k: 0 }], lean: -6 },
  surprised_reaction:    { arms: [{ s: 60, e: 30, g: 'palm' }, { s: 60, e: 30, g: 'palm' }], legs: [{ h: -4, k: 0 }, { h: 4, k: 0 }], lean: -6 },
  walking:               { cycle: 'walk', lean: 2 },
  running:               { cycle: 'run', lean: 8 },
};

// A walk or a run is a closed-form cycle of the time, so seeking backwards and
// exporting give the same limbs.
function cyclePose(kind, time) {
  const period = kind === 'run' ? 0.62 : 1.0;
  const phase = ((Number(time) || 0) % period) / period * Math.PI * 2;
  const swing = kind === 'run' ? 64 : 40;
  const knee = kind === 'run' ? 80 : 48;
  const armSwing = kind === 'run' ? 62 : 34;
  const a = Math.sin(phase);
  const b = Math.sin(phase + Math.PI);
  return {
    arms: [{ s: 8 + a * armSwing, e: kind === 'run' ? 62 : 24, g: 'fist' },
      { s: 8 + b * armSwing, e: kind === 'run' ? 62 : 24, g: 'fist' }],
    legs: [{ h: a * swing, k: Math.max(0, -a) * knee },
      { h: b * swing, k: Math.max(0, -b) * knee }],
    lean: kind === 'run' ? 8 : 2,
  };
}

// The joint angles for a pose id at a time.
// The picker and the story use a few ids that differ from the rig's names.
const ALIASES = {
  pointing: 'pointing_right',
  both_fists: 'fists',
  clenched_fists: 'fists',
  threatening: 'leaning_forward',
  laughing: 'laughing_posture',
  shouting: 'leaning_forward',
  walking_cycle: 'walking',
  running_cycle: 'running',
};

export function rigFor(poseId, time) {
  const wanted = ALIASES[poseId] || poseId;
  poseId = wanted;
  const found = POSES_RIG[poseId];
  if (!found) return { ...POSES_RIG.standing_neutral, poseId: poseId || 'standing_neutral' };
  if (found.cycle) return { ...cyclePose(found.cycle, time), poseId };
  return { ...found, poseId };
}

// --- the body -----------------------------------------------------------

// One tapered limb segment, drawn from its pivot so it can never detach.
function segment(ctx, length, top, bottom, fill) {
  ctx.beginPath();
  ctx.moveTo(-top / 2, 0);
  ctx.lineTo(top / 2, 0);
  ctx.lineTo(bottom / 2, length);
  ctx.lineTo(-bottom / 2, length);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}


// A hand at the wrist, in one of five gestures.
// A tapered finger with a soft tip and a knuckle crease.
function finger(ctx, x, y, w, h) {
  const half = w / 2;
  const tip = half;
  ctx.beginPath();
  ctx.moveTo(x - half, y);
  ctx.lineTo(x - half * 0.92, y + h - tip);
  ctx.quadraticCurveTo(x - half * 0.92, y + h, x, y + h);
  ctx.quadraticCurveTo(x + half * 0.92, y + h, x + half * 0.92, y + h - tip);
  ctx.lineTo(x + half, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - half * 0.55, y + h * 0.45);
  ctx.lineTo(x + half * 0.55, y + h * 0.45);
  ctx.stroke();
}

export function hand(ctx, x, y, look, mode) {
  const skin = look.skinTone;
  const line = rgba(shade(skin, -80), 0.4);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = skin;
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;

  if (mode === 'fist') {
    // A rounded fist with four knuckle bumps along the top.
    ctx.beginPath();
    ctx.roundRect(-9, -2, 18, 15, 6);
    ctx.fill();
    ctx.stroke();
    for (let index = 0; index < 3; index += 1) {
      ctx.beginPath();
      ctx.moveTo(-6 + index * 6, 2);
      ctx.lineTo(-6 + index * 6, 10);
      ctx.stroke();
    }
    // The thumb folds across the front of the fist.
    ctx.beginPath();
    ctx.roundRect(-11, 4, 12, 6, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // The palm, with a slightly narrower wrist at the top.
  ctx.beginPath();
  ctx.moveTo(-7, -2);
  ctx.quadraticCurveTo(-9, 8, -8, 14);
  ctx.quadraticCurveTo(0, 17, 8, 14);
  ctx.quadraticCurveTo(9, 8, 7, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (mode === 'point') {
    finger(ctx, -3.8, 12, 4.4, 20);      // the long index finger
    finger(ctx, 1.4, 12, 3.6, 7);
    finger(ctx, 5.6, 12, 3.6, 7);
    finger(ctx, 9.4, 12, 3.4, 6);
  } else if (mode === 'palm') {
    finger(ctx, -6.2, 11, 3.6, 12);
    finger(ctx, -2.2, 11, 3.6, 13.5);
    finger(ctx, 1.8, 11, 3.6, 13);
    finger(ctx, 5.6, 11, 3.4, 11.5);
  } else if (mode === 'grip') {
    finger(ctx, -6.2, 11, 3.6, 8);
    finger(ctx, -2.2, 11, 3.6, 8.6);
    finger(ctx, 1.8, 11, 3.6, 8.4);
    finger(ctx, 5.6, 11, 3.4, 8);
  } else {
    finger(ctx, -6.2, 11, 3.6, 9);
    finger(ctx, -2.2, 11, 3.6, 10);
    finger(ctx, 1.8, 11, 3.6, 9.6);
    finger(ctx, 5.6, 11, 3.4, 9);
  }
  // The thumb sits on the side and points a little outward.
  ctx.save();
  ctx.translate(-9, 3);
  ctx.rotate(-0.45);
  ctx.beginPath();
  ctx.roundRect(-4, 0, 6.5, 12, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// The arm as a two-bone rig, so a pose can be given as a hand position.
const ARM_RIG = createRig([
  { id: 'root', length: 0, angle: 0 },
  { id: 'upper', parent: 'root', length: 52, angle: 90, min: -175, max: 175 },
  { id: 'fore', parent: 'upper', length: 46, angle: 0, min: -150, max: 150 },
]);

// Turn a hand target in body space into shoulder and elbow angles.
export function armAnglesFor(target, side) {
  if (!target) return null;
  const solved = solveTwoBoneIK(ARM_RIG, 'upper', 'fore',
    { x: side * Math.abs(Number(target.x) || 0), y: Number(target.y) || 0 },
    { pole: target.pole || 'down' });
  if (!solved.ok) return null;
  // The rig rests at 90 degrees (straight down); the art draws 0 as down.
  return { s: solved.angles.upper - 90, e: solved.angles.fore, ik: true };
}

// An arm from the shoulder, with an elbow pivot and a hand at the wrist.
function arm(ctx, look, side, angles) {
  const skin = look.skinTone;
  const sleeve = look.clothing;
  const shoulderX = side * 40;
  const shoulderY = 16;

  // A pose may give a hand position instead of angles; IK works it out.
  const solved = angles.target ? armAnglesFor(angles.target, side) : null;
  if (solved) angles = { ...angles, s: solved.s, e: solved.e };

  ctx.save();
  ctx.translate(shoulderX, shoulderY);
  // A left arm swings the other way for the same angle.
  // A positive shoulder angle lifts the arm AWAY from the body.
  ctx.rotate((-side * (angles.s || 0) * Math.PI) / 180);

  // Upper arm in the sleeve.
  segment(ctx, 52, 20, 17, sleeve);
  ctx.save();
  ctx.translate(0, 52);
  // The elbow bends the forearm back towards the body.
  ctx.rotate((side * (angles.e || 0) * Math.PI) / 180);
  // The sleeve edge at the elbow.
  ctx.fillStyle = shade(sleeve, -40);
  ctx.fillRect(-9, -2, 18, 4);
  // Forearm, bare.
  segment(ctx, 46, 15, 12, skin);
  ctx.save();
  ctx.translate(0, 46);
  hand(ctx, 0, 0, look, angles.g || 'relaxed');
  ctx.restore();
  ctx.restore();
  ctx.restore();
}

function torso(ctx, look) {
  const wide = ((Number(look.shoulderWidth) || 1) * (look.build === 'broad' ? 1.1 : look.build === 'slim' ? 0.92 : 1)) * 0.86;
  const shirt = look.clothing;
  const trim = look.clothingTrim;

  // Neck and trapezius, tall enough to meet the chin.
  ctx.beginPath();
  ctx.moveTo(-17, -34);
  ctx.lineTo(-24, 18);
  ctx.lineTo(24, 18);
  ctx.lineTo(17, -34);
  ctx.closePath();
  ctx.fillStyle = shade(look.skinTone, -14);
  ctx.fill();

  // The shirt: shoulders, chest, waist.
  ctx.beginPath();
  ctx.moveTo(-34 * wide, 10);
  ctx.bezierCurveTo(-58 * wide, 22, -64 * wide, 60, -60 * wide, 104);
  ctx.bezierCurveTo(-56 * wide, 132, -50 * wide, 146, -48 * wide, 158);
  ctx.lineTo(48 * wide, 158);
  ctx.bezierCurveTo(50 * wide, 146, 56 * wide, 132, 60 * wide, 104);
  ctx.bezierCurveTo(64 * wide, 60, 58 * wide, 22, 34 * wide, 10);
  ctx.closePath();
  ctx.fillStyle = shirt;
  ctx.fill();

  // An open collar, with the V of the chest showing.
  ctx.beginPath();
  ctx.moveTo(-30 * wide, 12);
  ctx.lineTo(0, 52);
  ctx.lineTo(30 * wide, 12);
  ctx.quadraticCurveTo(0, 30, -30 * wide, 12);
  ctx.closePath();
  ctx.fillStyle = shade(look.skinTone, -18);
  ctx.fill();

  // Cloth folds, so the shirt looks worn.
  ctx.strokeStyle = rgba(shade(shirt, -50), 0.55);
  ctx.lineWidth = 1.6;
  for (let index = 0; index < 4; index++) {
    const y = 66 + index * 22;
    ctx.beginPath();
    ctx.moveTo(-44 * wide + index * 4, y);
    ctx.quadraticCurveTo(0, y + 8, 44 * wide - index * 4, y + 2);
    ctx.stroke();
  }
  // A shadow down the far side.
  ctx.fillStyle = rgba(shade(shirt, -60), 0.35);
  ctx.beginPath();
  ctx.moveTo(28 * wide, 16);
  ctx.bezierCurveTo(52 * wide, 40, 58 * wide, 96, 44 * wide, 158);
  ctx.lineTo(48 * wide, 158);
  ctx.bezierCurveTo(62 * wide, 96, 58 * wide, 36, 34 * wide, 10);
  ctx.closePath();
  ctx.fill();
  // The trim on the collar edge.
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-30 * wide, 12);
  ctx.lineTo(0, 52);
  ctx.lineTo(30 * wide, 12);
  ctx.stroke();
}

// Only the waist band: the cloth itself is drawn on each thigh, so it moves
// with the legs instead of hiding them.
function dhoti(ctx, look) {
  // The waist tie.
  ctx.fillStyle = shade(look.clothing, -40);
  ctx.beginPath();
  ctx.roundRect(-50, 146, 100, 12, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-6, 146, 12, 14, 3);
  ctx.fillStyle = shade(look.clothingTrim || '#c8a060', -10);
  ctx.fill();
}

// A leg from the hip, with a knee pivot and a foot at the ankle.
// The legs, solved from foot targets when the pose carries a body state.
const POSE_TO_STATE = {
  // The standing poses are the "from" of almost every transition; without
  // them the blend had nothing to blend from and the mix was ignored.
  standing_neutral: 'standing', standing_relaxed: 'standing', standing_confident: 'standing',
  walking: 'walking', running: 'running', sitting: 'sitting', sitting_floor: 'sitting',
  standing_up: 'standing_up', turning: 'turning',
};

export function legAnglesForPose(pose) {
  const state = (pose && (pose.bodyState || POSE_TO_STATE[pose.poseId])) || null;
  const fromState = pose && pose.fromPose ? POSE_TO_STATE[pose.fromPose] : null;
  if (!state) return null;
  pose = { ...pose, bodyState: state };
  // A change of state is blended with the state it came from.
  const body = bodyFor({
    state,
    fromState: fromState && fromState !== state ? fromState : null,
    mix: Number(pose.mix) || 0,
    time: pose.time || 0,
  });
  return { body, legs: legsFor(body) };

}

function legs(ctx, look, angles, solved, state) {
  const skin = look.skinTone;
  const cloth = shade(look.clothing, 18);
  for (const side of [-1, 1]) {
    // Root cause of the sitting bug: this index did not exist, so the solved
    // IK angles were never used and every leg fell back to the old rig angles.
    const index = side < 0 ? 0 : 1;
    // The solved IK angles are the ones the body rig computed for this pose;
    // falling back to the static rig angles is what kept sitting legs folded.
    const joint = (solved && solved[index]) ? solved[index] : (side < 0 ? angles[0] : angles[1]);
    ctx.save();
    ctx.translate(side * 20, 150);
    ctx.rotate((side * (joint.h || 0) * Math.PI) / 180);
    // Thigh, covered by its own panel of dhoti cloth.
    segment(ctx, 56, 34, 26, cloth);
    ctx.strokeStyle = rgba(shade(cloth, -60), 0.5);
    ctx.lineWidth = 1.4;
    for (let fold = -1; fold <= 1; fold++) {
      ctx.beginPath();
      ctx.moveTo(fold * 8, 6);
      ctx.quadraticCurveTo(fold * 9 + 3, 28, fold * 7, 52);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(0, 56);
    ctx.rotate((side * (joint.k || 0) * Math.PI) / 180);
    // Lower leg, bare.
    segment(ctx, 52, 22, 16, shade(skin, -8));
    ctx.save();
    ctx.translate(0, 52);
    // The foot, with a sandal sole and a strap.
    ctx.fillStyle = shade(skin, -12);
    ctx.beginPath();
    ctx.roundRect(-10, -2, 22, 10, 4);
    ctx.fill();
    ctx.fillStyle = '#5a3a24';
    ctx.beginPath();
    ctx.roundRect(-11, 7, 26, 6, 3);
    ctx.fill();
    ctx.strokeStyle = '#3a2416';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(9, 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    ctx.restore();
  }
}

// --- the whole character ------------------------------------------------

export function drawDetailedCharacter(ctx, pose, params) {
  // Colours decided by character-design.js must win, or a character described
  // in words (HAIR: black) and a missing-design placeholder both render with
  // the default palette. A saved look still overrides everything.
  const base = {
    faceShape: 'oval', jawWidth: 1, browStyle: 'normal', eyeShape: 'round',
    moustache: 'none', beard: 'none', hairStyle: 'long', hairColour: '#2b2320',
    skinTone: '#f7d9c4', eyeColour: '#3fb8c8', build: 'normal', shoulderWidth: 1,
    clothing: '#6b5540', clothingTrim: '#3a2a1c', collar: 'open',
  };
  const look = { ...base, ...(params.look || {}) };
  if (!params.look || !params.look.hairColour) { if (params.hair) look.hairColour = params.hair; }
  if (!params.look || !params.look.clothing) { if (params.outfit) look.clothing = params.outfit; }
  if (!params.look || !params.look.skinTone) { if (params.skin) look.skinTone = params.skin; }
  if (!params.look || !params.look.eyeColour) { if (params.eye) look.eyeColour = params.eye; }
  const turn = Math.max(-1, Math.min(1, Number(params.turn) || 0));
  const hairColour = look.hairColour;

  // Back hair first, then the body, then the head. The whole figure moves
  // together, so a lowered hip never tears the neck open.
  const rigNow = rigFor(params.rigPoseId || params.poseId || pose.poseId || 'standing_neutral', params.time || 0);
  const solvedNow = legAnglesForPose({ ...pose, bodyState: params.bodyState, time: params.time });
  const dropNow = solvedNow ? solvedNow.body.hipDrop : (rigNow.sit ? 26 : 0);
  // The spine turns a lean into a curve: pelvis, lower, upper and chest each
  // take a share, so the torso bends instead of tilting as one block.
  // The pose's own lean comes from the rig table, and a look pose turns the
  // head on top of the neck.
  const headLook = lookForPose(pose.poseId);
  // A look direction must change the facing, not just roll the head.
  const faceTurn = faceTurnFor(turn, pose.headTurn, headLook.headTurn);
  const faceShift = faceShiftFor(headLook.headTilt, headLook.headTurn);
  const spine = spineAt({
    lean: (solvedNow ? solvedNow.body.lean : 0) + (pose.lean || 0) + (rigNow.lean || 0),
    side: (solvedNow ? solvedNow.body.side : 0) + (pose.side || 0) + (rigNow.side || 0),
    turn: (solvedNow ? solvedNow.body.turn : 0) + (pose.turn || 0) + (rigNow.lean ? 0 : 0),
    headTurn: (pose.headTurn || 0) + headLook.headTurn,
    headTilt: (pose.tilt || 0) + headLook.headTilt,
  });

  ctx.save();
  ctx.translate(180, 292 + dropNow);

  // A character with no saved design is shown as a marked placeholder, not as
  // a generic character pretending to be a real one.
  if (params.missingDesign) {
    const anchor = headAnchor(spine, 1);
    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    ctx.strokeStyle = '#f0c000';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 3;
    ctx.strokeRect(-34, -26, 68, 34);
    ctx.setLineDash([]);
    ctx.fillStyle = '#f0c000';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', 0, 0);
    ctx.restore();
  }

  if (look.hairStyle !== 'bald') {
    ctx.save();
    ctx.rotate(((pose.hairSway || 0) * Math.PI) / 180);
    ctx.fillStyle = shade(hairColour, -18);
    ctx.beginPath();
    ctx.ellipse(0, -120, 66, 80, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // The body leans and breathes as the pose says.
  ctx.save();
  ctx.translate(0, 8);
  ctx.rotate(((pose.lean || 0) * Math.PI) / 180);
  ctx.scale(1, pose.breathe || 1);

  const rig = rigFor(params.poseId || pose.poseId || 'standing_neutral', params.time || 0);
  const solvedBody = legAnglesForPose({ ...pose, bodyState: params.bodyState, time: params.time });
  const sit = 0;

  // When sitting, the legs are drawn in front of the dhoti so the feet can be
  // seen; standing and walking keep the cloth in front, as before.
  const sitting = !!(solvedBody && solvedBody.body.state === 'sitting');
  if (!sitting) {
    legs(ctx, look, rig.legs, solvedBody ? solvedBody.legs : null, solvedBody ? solvedBody.body.state : null);
  }
  // The torso is drawn inside the spine's own rotation, so the waist bends.
  ctx.save();
  // The torso bends over the waist, but a big bend slides the chest off the
  // hips and reads as falling. Cap it so the body stays over the legs.
  const bend = Math.max(-6, Math.min(6, spine.lower + spine.upper + spine.chest));
  ctx.rotate((bend * Math.PI) / 180);
  // A sideways lean tips the torso to the side as well as bending it.
  if (spine.side) {
    ctx.transform(1, 0, Math.tan(((spine.side * 0.6) * Math.PI) / 180), 1, 0, 0);
  }
  // A turn was computed but never drawn, which is why turning looked like
  // standing. Shift and shear the torso so the body reads as turned.
  if (spine.turn) {
    ctx.translate(spine.turn * 0.45, 0);
    ctx.transform(1, 0, Math.tan(((spine.turn * 0.22) * Math.PI) / 180), 1, 0, 0);
  }
  torso(ctx, look);
  dhoti(ctx, look);
  ctx.restore();
  if (sitting) {
    legs(ctx, look, rig.legs, solvedBody.legs, 'sitting');
  }
  arm(ctx, look, -1, rig.arms[0]);
  arm(ctx, look, 1, rig.arms[1]);
  ctx.restore();

  // The head, turning on the neck.
  ctx.save();
  ctx.rotate(((pose.tilt || 0) * Math.PI) / 180);
  // The neck is a joint of its own: it bends from the chest, and the head
  // turns on top of it. Drawn before the head so the head covers its top.
  const neckBend = (spine.neck || 0) * 0.5;
  ctx.save();
  ctx.rotate((neckBend * Math.PI) / 180);
  ctx.beginPath();
  ctx.moveTo(-13, 16);
  ctx.quadraticCurveTo(-12, -2, -11, -14);
  ctx.lineTo(11, -14);
  ctx.quadraticCurveTo(12, -2, 13, 16);
  ctx.closePath();
  ctx.fillStyle = shade(look.skinTone, -16);
  ctx.fill();
  ctx.restore();

  // The head sits on the neck and can turn further.
  ctx.translate(turn * 10 + (spine.turn || 0) * 0.7 + faceShift.x, 6 + faceShift.y);
  // A head roll past about 18 degrees reads as a broken neck, so it is capped.
  const headRoll = Math.max(-18, Math.min(18, spine.head || 0));
  ctx.rotate((headRoll * Math.PI) / 180);
  // The head was 0.63 wide for its height (a long narrow face). Widening it a
  // little and lowering it a little brings it to about 0.77, like anime art.
  ctx.scale((1 - Math.abs(turn) * 0.06) * 1.24, 1.02);

  hairBack(ctx, look, turn, hairColour);
  faceShape(ctx, look, faceTurn);
  ctx.fillStyle = look.skinTone;
  ctx.fill();
  ctx.save();
  faceShape(ctx, look, faceTurn);
  faceShading(ctx, look, faceTurn);
  ctx.restore();
  ctx.strokeStyle = rgba('#3a2418', 0.45);
  ctx.lineWidth = 1.6;
  faceShape(ctx, look, faceTurn);
  ctx.stroke();

  ears(ctx, look, turn);
  brows(ctx, look, pose, turn);
  // In a three-quarter view the far eye sits closer to the nose and is smaller.
  eye(ctx, -22 - turn * 10, -100, look, pose, -1, turn);
  eye(ctx, 24 - turn * 12, -100, look, pose, 1, turn);
  nose(ctx, look, faceTurn);
  beard(ctx, look, shade(hairColour, 10));
  moustache(ctx, look, turn, shade(hairColour, 12));
  mouth(ctx, pose, look);
  hair(ctx, look, turn, hairColour);

  ctx.restore();
  ctx.restore();
}
