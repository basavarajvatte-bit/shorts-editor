// character.js - layered anime character art: hair (back + front), head, neck,
// clothing with folds, arms, legs, shoes. Works in one unit space: (x, y) is
// the point between the feet and h is the full body height.

import { drawAnimeFace } from './face.js';

export const HAIR_STYLES = ['long', 'short', 'ponytail', 'twintails', 'spiky', 'wavy', 'curly', 'layered'];
export const CHARACTER_VIEWS = ['front', 'three-quarter', 'side', 'back'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hairBack(ctx, h, style, colors) {
  const r = h * 0.115;
  ctx.fillStyle = colors.hairDark;
  if (style === 'long') {
    ctx.beginPath();
    ctx.moveTo(-r * 1.35, -h + r * 1.6);
    ctx.quadraticCurveTo(-r * 1.75, -h + r * 5.2, -r * 1.05, -h + r * 7.4);
    ctx.quadraticCurveTo(0, -h + r * 8.2, r * 1.05, -h + r * 7.4);
    ctx.quadraticCurveTo(r * 1.75, -h + r * 5.2, r * 1.35, -h + r * 1.6);
    ctx.quadraticCurveTo(0, -h + r * 0.9, -r * 1.35, -h + r * 1.6);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'twintails') {
    // two tails, one on each side
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * r * 1.0, -h + r * 1.5);
      ctx.quadraticCurveTo(side * r * 2.4, -h + r * 3.0, side * r * 1.9, -h + r * 6.0);
      ctx.quadraticCurveTo(side * r * 1.2, -h + r * 4.0, side * r * 0.8, -h + r * 2.4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'wavy' || style === 'curly') {
    // soft waves behind the shoulders
    const bumps = style === 'curly' ? 7 : 5;
    ctx.beginPath();
    ctx.moveTo(-r * 1.3, -h + r * 1.6);
    for (let i = 0; i <= bumps; i += 1) {
      const f = i / bumps;
      ctx.quadraticCurveTo(-r * (1.7 + 0.2 * Math.sin(i * 2)), -h + r * (1.9 + f * 4.6), -r * (1.25 - 0.1 * (i % 2)), -h + r * (2.3 + f * 4.4));
    }
    ctx.lineTo(r * 1.25, -h + r * 6.7);
    for (let i = bumps; i >= 0; i -= 1) {
      const f = i / bumps;
      ctx.quadraticCurveTo(r * (1.7 + 0.2 * Math.sin(i * 2)), -h + r * (1.9 + f * 4.6), r * (1.25 - 0.1 * (i % 2)), -h + r * (2.3 + f * 4.4));
    }
    ctx.closePath();
    ctx.fill();
  } else if (style === 'ponytail') {
    ctx.beginPath();
    ctx.moveTo(r * 1.1, -h + r * 1.6);
    ctx.quadraticCurveTo(r * 2.8, -h + r * 3.0, r * 2.4, -h + r * 6.2);
    ctx.quadraticCurveTo(r * 1.5, -h + r * 4.0, r * 0.9, -h + r * 2.6);
    ctx.closePath();
    ctx.fill();
  }
}

function hairFront(ctx, h, style, colors) {
  const r = h * 0.115;
  const cx = 0;
  const cy = -h + r * 1.75;

  // the main hair cap with a side fringe
  ctx.fillStyle = colors.hair;
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.12, cy + r * 0.35);
  ctx.quadraticCurveTo(cx - r * 1.2, cy - r * 1.35, cx, cy - r * 1.42);
  ctx.quadraticCurveTo(cx + r * 1.2, cy - r * 1.35, cx + r * 1.12, cy + r * 0.35);
  ctx.quadraticCurveTo(cx + r * 0.95, cy - r * 0.15, cx + r * 0.62, cy - r * 0.42);
  ctx.quadraticCurveTo(cx + r * 0.42, cy + r * 0.10, cx + r * 0.16, cy - r * 0.52);
  ctx.quadraticCurveTo(cx - r * 0.14, cy + r * 0.16, cx - r * 0.44, cy - r * 0.48);
  ctx.quadraticCurveTo(cx - r * 0.72, cy + r * 0.10, cx - r * 0.95, cy - r * 0.20);
  ctx.closePath();
  ctx.fill();

  if (style === 'spiky') {
    ctx.beginPath();
    for (let i = -3; i <= 3; i += 1) {
      const sx = cx + i * r * 0.36;
      ctx.moveTo(sx - r * 0.16, cy - r * 1.1);
      ctx.lineTo(sx, cy - r * (1.62 + (i % 2 ? 0.16 : 0)));
      ctx.lineTo(sx + r * 0.16, cy - r * 1.1);
    }
    ctx.fill();
  }

  // hair highlight band
  ctx.strokeStyle = colors.hairLight;
  ctx.lineWidth = r * 0.12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.78, cy - r * 0.78);
  ctx.quadraticCurveTo(cx - r * 0.1, cy - r * 1.10, cx + r * 0.62, cy - r * 0.86);
  ctx.stroke();

  // side strands over the cheeks
  ctx.strokeStyle = colors.hair;
  ctx.lineWidth = r * 0.20;
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.0, cy + r * 0.05);
  ctx.quadraticCurveTo(cx - r * 1.16, cy + r * 0.95, cx - r * 0.86, cy + r * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + r * 1.0, cy + r * 0.05);
  ctx.quadraticCurveTo(cx + r * 1.16, cy + r * 0.95, cx + r * 0.86, cy + r * 1.5);
  ctx.stroke();
}

function drawAccessory(ctx, h, r, accessory, colors) {
  const headY = -h + r * 1.75;
  if (accessory === 'glasses') {
    ctx.strokeStyle = '#2b2b33';
    ctx.lineWidth = r * 0.06;
    ctx.beginPath();
    ctx.arc(-r * 0.44, headY - r * 0.02, r * 0.34, 0, Math.PI * 2);
    ctx.moveTo(r * 0.78, headY - r * 0.02);
    ctx.arc(r * 0.44, headY - r * 0.02, r * 0.34, 0, Math.PI * 2);
    ctx.moveTo(-r * 0.10, headY - r * 0.02);
    ctx.lineTo(r * 0.10, headY - r * 0.02);
    ctx.stroke();
  } else if (accessory === 'beard') {
    ctx.fillStyle = colors.hair || '#d8d8e0';
    ctx.beginPath();
    ctx.ellipse(0, headY + r * 0.72, r * 0.62, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (accessory === 'crown') {
    ctx.fillStyle = '#ffd54a';
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, headY - r * 0.9);
    ctx.lineTo(-r * 0.55, headY - r * 1.45);
    ctx.lineTo(-r * 0.22, headY - r * 1.05);
    ctx.lineTo(0, headY - r * 1.62);
    ctx.lineTo(r * 0.22, headY - r * 1.05);
    ctx.lineTo(r * 0.55, headY - r * 1.45);
    ctx.lineTo(r * 0.8, headY - r * 0.9);
    ctx.closePath();
    ctx.fill();
  } else if (accessory === 'hat') {
    ctx.fillStyle = colors.shirtDark || '#2a4bb5';
    ctx.beginPath();
    ctx.ellipse(0, headY - r * 0.95, r * 1.3, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, headY - r * 1.35, r * 0.75, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (accessory === 'scarf') {
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.ellipse(0, headY + r * 0.95, r * 0.9, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Draws one full-body character. (x, y) is the floor point under the feet.
export function drawAnimeCharacter(ctx, spec = {}) {
  const h = Number(spec.height) || 520;
  const x = Number(spec.x) || 0;
  const y = Number(spec.y) || 0;
  const r = h * 0.115 * (Number(spec.headRatio) || 1);
  const shoulder = Number(spec.shoulderWidth) || 1;
  const hair = HAIR_STYLES.includes(spec.hairStyle) ? spec.hairStyle : 'long';
  const view = CHARACTER_VIEWS.includes(spec.view) ? spec.view : 'front';
  const colors = {
    hair: spec.hair || '#3a2a22',
    hairDark: spec.hairDark || '#241713',
    hairLight: spec.hairLight || 'rgba(255,220,170,0.55)',
    skin: spec.skin || '#ffe0c8',
    shirt: spec.shirt || '#3f6df0',
    shirtDark: spec.shirtDark || '#2a4bb5',
    skirt: spec.skirt || '#2c3e50',
    shoes: spec.shoes || '#2b2b33',
    iris: spec.iris || '#3b7dd8',
  };

  const headY = -h + r * 1.75;
  const shoulderY = -h + h * 0.30;
  const waistY = -h + h * 0.55;
  const hipY = -h + h * 0.66;
  const kneeY = -h + h * 0.83;
  const turn = view === 'side' ? 0.55 : view === 'three-quarter' ? 0.28 : 0;

  ctx.save();
  ctx.translate(x, y);

  // soft ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 0, h * 0.22, h * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();

  hairBack(ctx, h, hair, colors);

  // ---- legs ----
  ctx.fillStyle = colors.skin;
  roundRect(ctx, -h * 0.085, hipY, h * 0.075, h * 0.30, h * 0.032); ctx.fill();
  roundRect(ctx, h * 0.010, hipY, h * 0.075, h * 0.30, h * 0.032); ctx.fill();
  // knee shading line
  ctx.strokeStyle = 'rgba(0,0,0,0.10)';
  ctx.lineWidth = h * 0.006;
  ctx.beginPath();
  ctx.moveTo(-h * 0.085, kneeY); ctx.lineTo(-h * 0.010, kneeY);
  ctx.moveTo(h * 0.010, kneeY); ctx.lineTo(h * 0.085, kneeY);
  ctx.stroke();
  // shoes
  ctx.fillStyle = colors.shoes;
  roundRect(ctx, -h * 0.10, -h * 0.035, h * 0.09, h * 0.035, h * 0.015); ctx.fill();
  roundRect(ctx, h * 0.012, -h * 0.035, h * 0.09, h * 0.035, h * 0.015); ctx.fill();

  // ---- skirt / trousers ----
  ctx.fillStyle = colors.skirt;
  ctx.beginPath();
  ctx.moveTo(-h * 0.115, waistY);
  ctx.lineTo(h * 0.115, waistY);
  ctx.lineTo(h * 0.155, hipY + h * 0.10);
  ctx.lineTo(-h * 0.155, hipY + h * 0.10);
  ctx.closePath();
  ctx.fill();
  // cloth folds
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = h * 0.008;
  ctx.beginPath();
  ctx.moveTo(-h * 0.06, waistY + h * 0.02);
  ctx.lineTo(-h * 0.09, hipY + h * 0.09);
  ctx.moveTo(h * 0.02, waistY + h * 0.02);
  ctx.lineTo(h * 0.05, hipY + h * 0.09);
  ctx.stroke();

  // ---- torso (shirt) ----
  ctx.save();
  ctx.scale(shoulder, 1);
  const torso = ctx.createLinearGradient(-h * 0.12, shoulderY, h * 0.12, waistY);
  torso.addColorStop(0, colors.shirt);
  torso.addColorStop(1, colors.shirtDark);
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.moveTo(-h * 0.115, shoulderY);
  ctx.quadraticCurveTo(-h * 0.135, waistY - h * 0.08, -h * 0.105, waistY);
  ctx.lineTo(h * 0.105, waistY);
  ctx.quadraticCurveTo(h * 0.135, waistY - h * 0.08, h * 0.115, shoulderY);
  ctx.quadraticCurveTo(0, shoulderY - h * 0.035, -h * 0.115, shoulderY);
  ctx.closePath();
  ctx.fill();

  // collar and shirt shading
  ctx.fillStyle = 'rgba(0,0,0,0.09)';
  ctx.beginPath();
  ctx.ellipse(h * 0.075, waistY - h * 0.06, h * 0.035, h * 0.08, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = h * 0.008;
  ctx.beginPath();
  ctx.moveTo(-h * 0.05, shoulderY + h * 0.005);
  ctx.lineTo(0, shoulderY + h * 0.05);
  ctx.lineTo(h * 0.05, shoulderY + h * 0.005);
  ctx.stroke();
  ctx.restore();

  // ---- arms ----
  ctx.fillStyle = colors.shirt;
  roundRect(ctx, -h * 0.175, shoulderY + h * 0.01, h * 0.06, h * 0.20, h * 0.03); ctx.fill();
  roundRect(ctx, h * 0.115, shoulderY + h * 0.01, h * 0.06, h * 0.20, h * 0.03); ctx.fill();
  ctx.fillStyle = colors.skin;
  roundRect(ctx, -h * 0.172, shoulderY + h * 0.20, h * 0.055, h * 0.10, h * 0.026); ctx.fill();
  roundRect(ctx, h * 0.118, shoulderY + h * 0.20, h * 0.055, h * 0.10, h * 0.026); ctx.fill();

  // ---- neck ----
  ctx.fillStyle = colors.skin;
  roundRect(ctx, -h * 0.035, headY + r * 0.85, h * 0.07, h * 0.075, h * 0.02); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  roundRect(ctx, -h * 0.035, headY + r * 0.85, h * 0.07, h * 0.03, h * 0.01); ctx.fill();

  // ---- head ----
  if (view === 'back') {
    // Back view: hair covers the head, so no face is drawn.
    ctx.fillStyle = colors.hair;
    ctx.beginPath();
    ctx.ellipse(0, headY, r * 1.08, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.hairDark;
    ctx.beginPath();
    ctx.ellipse(0, headY + r * 0.5, r * 0.85, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = colors.hairLight;
    ctx.lineWidth = r * 0.12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, headY - r * 0.6);
    ctx.quadraticCurveTo(0, headY - r * 0.9, r * 0.7, headY - r * 0.6);
    ctx.stroke();
  } else {
    drawAnimeFace(ctx, {
      x: 0,
      y: headY,
      r,
      expression: spec.expression || 'neutral',
      blink: spec.blink === undefined ? 1 : spec.blink,
      look: view === 'side' ? 1 : view === 'three-quarter' ? 0.5 : 0,
      skin: colors.skin,
      iris: colors.iris,
      eyeSize: spec.eyeSize,
      eyeSpacing: spec.eyeSpacing,
      eyeShape: spec.eyeShape,
      browShape: spec.browShape,
      mouthShape: spec.mouthShape,
      intensity: spec.intensity,
      age: spec.age,
    });
    hairFront(ctx, h, hair, colors);
  }
  if (spec.accessory) drawAccessory(ctx, h, r, spec.accessory, colors);

  ctx.restore();
  return { headY, r };
}


// A head-and-shoulders portrait: the same face and hair, drawn large.
export function drawAnimePortrait(ctx, spec = {}) {
  const r = Number(spec.r) || 200;
  const x = Number(spec.x) || 0;
  const y = Number(spec.y) || 0;
  const hair = HAIR_STYLES.includes(spec.hairStyle) ? spec.hairStyle : 'long';
  const colors = {
    hair: spec.hair || '#3a2a22',
    hairDark: spec.hairDark || '#241713',
    hairLight: spec.hairLight || 'rgba(255,220,170,0.55)',
    skin: spec.skin || '#ffe0c8',
    iris: spec.iris || '#3b7dd8',
  };

  ctx.save();
  ctx.translate(x, y);
  // shoulders
  ctx.fillStyle = spec.shirt || '#3f6df0';
  ctx.beginPath();
  ctx.ellipse(0, r * 2.5, r * 2.1, r * 1.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.skin;
  roundRect(ctx, -r * 0.32, r * 0.85, r * 0.64, r * 0.9, r * 0.2);
  ctx.fill();

  // hair behind the head: a soft shape that stops at the shoulders
  ctx.fillStyle = colors.hairDark;
  ctx.beginPath();
  ctx.moveTo(-r * 1.12, r * 0.1);
  ctx.quadraticCurveTo(-r * 1.42, r * 1.1, -r * 0.95, r * 1.85);
  ctx.quadraticCurveTo(0, r * 2.15, r * 0.95, r * 1.85);
  ctx.quadraticCurveTo(r * 1.42, r * 1.1, r * 1.12, r * 0.1);
  ctx.quadraticCurveTo(0, -r * 1.35, -r * 1.12, r * 0.1);
  ctx.closePath();
  ctx.fill();

  drawAnimeFace(ctx, {
    x: 0, y: 0, r,
    expression: spec.expression || 'smile',
    blink: spec.blink === undefined ? 1 : spec.blink,
    look: Number(spec.look) || 0,
    skin: colors.skin,
    iris: colors.iris,
  });

  // front hair: fringe and side strands, scaled to this radius
  ctx.fillStyle = colors.hair;
  ctx.beginPath();
  ctx.moveTo(-r * 1.12, -r * 0.2);
  ctx.quadraticCurveTo(-r * 1.2, -r * 1.5, 0, -r * 1.52);
  ctx.quadraticCurveTo(r * 1.2, -r * 1.5, r * 1.12, -r * 0.2);
  ctx.quadraticCurveTo(r * 0.95, -r * 0.7, r * 0.62, -r * 0.95);
  ctx.quadraticCurveTo(r * 0.42, -r * 0.42, r * 0.16, -r * 1.05);
  ctx.quadraticCurveTo(-r * 0.14, -r * 0.38, -r * 0.44, -r * 1.0);
  ctx.quadraticCurveTo(-r * 0.72, -r * 0.4, -r * 0.95, -r * 0.72);
  ctx.closePath();
  ctx.fill();
  // highlight band
  ctx.strokeStyle = colors.hairLight;
  ctx.lineWidth = r * 0.12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, -r * 1.0);
  ctx.quadraticCurveTo(-r * 0.1, -r * 1.32, r * 0.62, -r * 1.08);
  ctx.stroke();
  // side strands
  ctx.strokeStyle = colors.hair;
  ctx.lineWidth = r * 0.2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.0, -r * 0.1);
  ctx.quadraticCurveTo(-r * 1.16, r * 0.9, -r * 0.86, r * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(r * 1.0, -r * 0.1);
  ctx.quadraticCurveTo(r * 1.16, r * 0.9, r * 0.86, r * 1.5);
  ctx.stroke();

  ctx.restore();
}


// Draws a character from its canonical identity profile. Expression, view and
// pose are scene overrides: they never change the profile itself.
export function drawProfileCharacter(ctx, profile, options = {}) {
  const face = profile.face || {};
  const hair = profile.hair || {};
  const body = profile.body || {};
  const clothing = profile.clothing || {};
  return drawAnimeCharacter(ctx, {
    x: options.x || 0,
    y: options.y || 0,
    height: options.height || body.height || 520,
    hairStyle: hair.style,
    hair: hair.color,
    hairDark: hair.dark,
    hairLight: hair.light,
    skin: face.skin,
    iris: face.iris,
    shirt: clothing.shirt,
    shirtDark: clothing.shirtDark,
    skirt: clothing.skirt,
    shoes: clothing.shoes,
    expression: options.expression || 'neutral',
    view: options.view || 'front',
    blink: options.blink,
    eyeSize: face.eyeSize,
    eyeSpacing: face.eyeSpacing,
    eyeShape: face.eyeShape,
    browShape: face.browShape,
    mouthShape: face.mouthShape,
    headRatio: body.headRatio,
    shoulderWidth: body.shoulderWidth,
    accessory: clothing.accessory,
    intensity: options.intensity,
    age: face.age,
  });
}
