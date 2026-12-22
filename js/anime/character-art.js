// character-art.js - a layered, detailed character drawn from a look.
// Every part is its own function, so a part can be fixed without touching the
// rest. Deterministic: no random values, the same look always draws the same.
//
// Head-local space: (0, 0) is the neck, the face rises to y = -186.
// Body-local space: (0, 0) is the base of the neck, the feet are near y = 300.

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
  ctx.moveTo(-4 + turn * 6, -188);
  ctx.bezierCurveTo(40, -186, 58 * near, -150, 58 * near, -104);
  ctx.bezierCurveTo(58 * near, -78, 50 * near, -52, 34 * jaw, -26);
  ctx.bezierCurveTo(26 * jaw, -14, 14, -6, 2 + turn * 4, -4);
  ctx.bezierCurveTo(-12, -6, -26 * jaw, -14, -34 * jaw, -26);
  ctx.bezierCurveTo(-50, -52, -58, -78, -58, -104);
  ctx.bezierCurveTo(-58, -150, -44, -186, -4 + turn * 6, -188);
  ctx.closePath();
}

// Cel shading: one flat shadow plane down the far side and under the jaw.
function faceShading(ctx, look, turn) {
  ctx.save();
  ctx.clip();
  ctx.fillStyle = rgba(shade(look.skinTone, -34), 0.55);
  ctx.beginPath();
  ctx.moveTo(-70 + turn * 26, -190);
  ctx.bezierCurveTo(-40 + turn * 26, -150, -34 + turn * 26, -70, -20 + turn * 26, -6);
  ctx.lineTo(-80, -6);
  ctx.lineTo(-80, -190);
  ctx.closePath();
  ctx.fill();

  // Sunken cheeks: a soft band under each cheekbone.
  ctx.fillStyle = rgba(shade(look.skinTone, -18), 0.4);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 40 * (side > 0 ? 1 - Math.abs(turn) * 0.2 : 1), -62, 14, 20, side * 0.3, 0, Math.PI * 2);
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
  }
}

// A narrow villain eye: heavy upper lid, dark iris, one highlight.
function eye(ctx, x, y, look, pose, side, turn) {
  const openness = Math.max(0.06, Math.min(1.2, (pose.blink === undefined ? 1 : pose.blink) * (pose.eyeOpen || 1)));
  const narrow = look.eyeShape === 'narrow' ? 0.52 : 1;
  const width = 17 * (side > 0 ? 1 - Math.abs(turn) * 0.3 : 1);
  const height = 12 * narrow * openness;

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
  ctx.beginPath();
  ctx.arc(irisX - width * 0.2, -height * 0.3, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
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
  const tilt = (pose.browTilt || 0) * 7;
  const lift = pose.browLift || 0;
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

  // Clumps, so the silhouette is uneven.
  for (let index = 0; index < 7; index++) {
    const x = -52 + index * 17;
    ctx.beginPath();
    ctx.moveTo(x, -170);
    ctx.quadraticCurveTo(x + 6, -196 - (index % 2) * 6, x + 14, -172);
    ctx.closePath();
    ctx.fill();
  }

  // Side and back hair: short stops at the jaw, long falls to the shoulders.
  const drop = short ? -20 : 200;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 56, -132);
    ctx.bezierCurveTo(side * 66, -96, side * 62, 10, side * 50, drop);
    ctx.bezierCurveTo(side * 46, -40, side * 46, -100, side * 56, -132);
    ctx.closePath();
    ctx.fill();
  }

  // A highlight band across the top.
  ctx.beginPath();
  ctx.ellipse(-14 + turn * 6, -172, 26, 6, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = rgba('#ffffff', 0.22);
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
    ctx.quadraticCurveTo(0, 5 * curve + 1, 11, 0);
    ctx.strokeStyle = '#7d3a42';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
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
    ctx.beginPath();
    ctx.ellipse(0, height * 0.55, 7, height * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#c4576a';
    ctx.fill();
  }
  ctx.restore();
}

// --- the body -----------------------------------------------------------

function hand(ctx, x, y, look, mode) {
  const skin = look.skinTone;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = skin;
  ctx.strokeStyle = rgba(shade(skin, -70), 0.45);
  ctx.lineWidth = 1;

  // The palm.
  ctx.beginPath();
  ctx.roundRect(-8, -6, 16, 18, 5);
  ctx.fill();
  ctx.stroke();

  // Four fingers and a thumb, each its own shape.
  const spread = mode === 'fist' ? 0.35 : 1;
  for (let index = 0; index < 4; index++) {
    const fx = -6 + index * 4;
    const length = (mode === 'point' && index === 0) ? 16 : 9 * spread;
    ctx.beginPath();
    ctx.roundRect(fx, 10, 3.4, length, 1.6);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(-12, 0, 5, 9, 2.2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function arm(ctx, look, side, pose) {
  const reach = 74 * (Number(look.shoulderWidth) || 1);
  const skin = look.skinTone;
  const sleeve = look.clothing;
  const lean = (pose.lean || 0) * 0.4;

  // Upper arm in the sleeve, forearm bare, so the limb reads as two parts.
  ctx.beginPath();
  ctx.moveTo(side * 34, 12);
  ctx.quadraticCurveTo(side * (reach + 6), 54, side * (reach + 4), 96 + lean);
  ctx.quadraticCurveTo(side * (reach - 12), 100 + lean, side * (reach - 14), 90 + lean);
  ctx.quadraticCurveTo(side * (reach - 12), 48, side * 26, 14);
  ctx.closePath();
  ctx.fillStyle = sleeve;
  ctx.fill();

  // The sleeve edge.
  ctx.strokeStyle = rgba(shade(sleeve, -60), 0.5);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(side * (reach + 4), 96 + lean);
  ctx.quadraticCurveTo(side * (reach - 12), 100 + lean, side * (reach - 14), 90 + lean);
  ctx.stroke();

  // Forearm.
  ctx.beginPath();
  ctx.moveTo(side * (reach - 2), 94 + lean);
  ctx.quadraticCurveTo(side * (reach - 4), 130, side * (reach - 6), 150);
  ctx.lineTo(side * (reach - 18), 150);
  ctx.quadraticCurveTo(side * (reach - 18), 128, side * (reach - 14), 92);
  ctx.closePath();
  ctx.fillStyle = skin;
  ctx.fill();

  hand(ctx, side * (reach - 12), 152, look, pose.hand || 'relaxed');
}

function torso(ctx, look) {
  const wide = (Number(look.shoulderWidth) || 1) * (look.build === 'broad' ? 1.1 : look.build === 'slim' ? 0.92 : 1);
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

function dhoti(ctx, look) {
  const cloth = shade(look.clothing, 18);
  // A wrapped lower garment with a waist band and folds.
  ctx.beginPath();
  ctx.moveTo(-48, 150);
  ctx.lineTo(48, 150);
  ctx.bezierCurveTo(54, 196, 46, 240, 40, 262);
  ctx.lineTo(-40, 262);
  ctx.bezierCurveTo(-46, 240, -54, 196, -48, 150);
  ctx.closePath();
  ctx.fillStyle = cloth;
  ctx.fill();

  // Folds.
  ctx.strokeStyle = rgba(shade(cloth, -60), 0.5);
  ctx.lineWidth = 1.6;
  for (let index = -2; index <= 2; index++) {
    ctx.beginPath();
    ctx.moveTo(index * 16, 156);
    ctx.quadraticCurveTo(index * 20 + 6, 210, index * 14, 260);
    ctx.stroke();
  }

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

function legs(ctx, look) {
  const skin = look.skinTone;
  for (const side of [-1, 1]) {
    // Lower legs below the dhoti.
    ctx.beginPath();
    ctx.roundRect(side * 20 - 9, 258, 18, 42, 7);
    ctx.fillStyle = shade(skin, -8);
    ctx.fill();
    // A sandal with a sole and a strap.
    ctx.beginPath();
    ctx.roundRect(side * 20 - 12, 296, 24, 9, 3);
    ctx.fillStyle = '#5a3a24';
    ctx.fill();
    ctx.strokeStyle = '#3a2416';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(side * 20 - 9, 300);
    ctx.lineTo(side * 20 + 9, 298);
    ctx.stroke();
  }
}

// --- the whole character ------------------------------------------------

export function drawDetailedCharacter(ctx, pose, params) {
  const look = {
    faceShape: 'oval', jawWidth: 1, browStyle: 'normal', eyeShape: 'round',
    moustache: 'none', beard: 'none', hairStyle: 'long', hairColour: '#2b2320',
    skinTone: '#f7d9c4', eyeColour: '#3fb8c8', build: 'normal', shoulderWidth: 1,
    clothing: '#6b5540', clothingTrim: '#3a2a1c', collar: 'open', ...(params.look || {}),
  };
  const turn = Math.max(-1, Math.min(1, Number(params.turn) || 0));
  const hairColour = look.hairColour;

  // Back hair first, then the body, then the head.
  ctx.save();
  ctx.translate(180, 292);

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

  torso(ctx, look);
  dhoti(ctx, look);
  legs(ctx, look);
  for (const side of [-1, 1]) arm(ctx, look, side, pose);
  ctx.restore();

  // The head, turning on the neck.
  ctx.save();
  ctx.rotate(((pose.tilt || 0) * Math.PI) / 180);
  ctx.translate(turn * 10, 6);
  ctx.scale((1 - Math.abs(turn) * 0.06) * 1.1, 1.1);

  faceShape(ctx, look, turn);
  ctx.fillStyle = look.skinTone;
  ctx.fill();
  ctx.save();
  faceShape(ctx, look, turn);
  faceShading(ctx, look, turn);
  ctx.restore();
  ctx.strokeStyle = rgba('#3a2418', 0.45);
  ctx.lineWidth = 1.6;
  faceShape(ctx, look, turn);
  ctx.stroke();

  ears(ctx, look, turn);
  brows(ctx, look, pose, turn);
  // In a three-quarter view the far eye sits closer to the nose and is smaller.
  eye(ctx, -22 - turn * 10, -100, look, pose, -1, turn);
  eye(ctx, 24 - turn * 12, -100, look, pose, 1, turn);
  nose(ctx, look, turn);
  beard(ctx, look, shade(hairColour, 10));
  moustache(ctx, look, turn, shade(hairColour, 12));
  mouth(ctx, pose, look);
  hair(ctx, look, turn, hairColour);

  ctx.restore();
  ctx.restore();
}
