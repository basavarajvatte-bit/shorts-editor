// rig-draw.js - draws a character from its rig joints, using the Phase 1-3 art
// (face, hair, clothes) so the identity stays the same while the body moves.
import { createSkeleton, solveSkeleton, poseAngles, secondaryMotion, footContacts } from './rig.js';
import { drawAnimeFace } from './face.js';

function limb(ctx, a, b, width, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawHairBack(ctx, profile, head, r, sway) {
  const hair = profile.hair || {};
  ctx.fillStyle = hair.dark || '#241713';
  if (hair.style === 'long' || hair.style === 'twintails' || hair.style === 'wavy' || hair.style === 'curly') {
    ctx.beginPath();
    ctx.moveTo(head.x - r * 1.15, head.y + r * 0.1);
    ctx.quadraticCurveTo(head.x - r * 1.45 + sway * r * 4, head.y + r * 1.3, head.x - r * 0.95 + sway * r * 6, head.y + r * 2.3);
    ctx.quadraticCurveTo(head.x + sway * r * 6, head.y + r * 2.6, head.x + r * 0.95 + sway * r * 6, head.y + r * 2.3);
    ctx.quadraticCurveTo(head.x + r * 1.45 + sway * r * 4, head.y + r * 1.3, head.x + r * 1.15, head.y + r * 0.1);
    ctx.quadraticCurveTo(head.x, head.y - r * 1.3, head.x - r * 1.15, head.y + r * 0.1);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHairFront(ctx, profile, head, r, sway) {
  const hair = profile.hair || {};
  ctx.fillStyle = hair.color || '#3a2a22';
  ctx.beginPath();
  ctx.moveTo(head.x - r * 1.12, head.y - r * 0.2);
  ctx.quadraticCurveTo(head.x - r * 1.2, head.y - r * 1.5, head.x, head.y - r * 1.52);
  ctx.quadraticCurveTo(head.x + r * 1.2, head.y - r * 1.5, head.x + r * 1.12, head.y - r * 0.2);
  ctx.quadraticCurveTo(head.x + r * 0.95, head.y - r * 0.7, head.x + r * 0.62, head.y - r * 0.95);
  ctx.quadraticCurveTo(head.x + r * 0.42, head.y - r * 0.42, head.x + r * 0.16, head.y - r * 1.05);
  ctx.quadraticCurveTo(head.x - r * 0.14, head.y - r * 0.38, head.x - r * 0.44, head.y - r * 1.0);
  ctx.quadraticCurveTo(head.x - r * 0.72, head.y - r * 0.4, head.x - r * 0.95, head.y - r * 0.72);
  ctx.closePath();
  ctx.fill();
  // side strands with a little sway
  ctx.strokeStyle = hair.color || '#3a2a22';
  ctx.lineWidth = r * 0.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(head.x - r * 1.0, head.y - r * 0.1);
  ctx.quadraticCurveTo(head.x - r * 1.16 + sway * r * 3, head.y + r * 0.9, head.x - r * 0.86 + sway * r * 4, head.y + r * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(head.x + r * 1.0, head.y - r * 0.1);
  ctx.quadraticCurveTo(head.x + r * 1.16 + sway * r * 3, head.y + r * 0.9, head.x + r * 0.86 + sway * r * 4, head.y + r * 1.5);
  ctx.stroke();
  // highlight band
  ctx.strokeStyle = hair.light || 'rgba(255,220,170,0.55)';
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  ctx.moveTo(head.x - r * 0.78, head.y - r * 1.0);
  ctx.quadraticCurveTo(head.x - r * 0.1, head.y - r * 1.32, head.x + r * 0.62, head.y - r * 1.08);
  ctx.stroke();
}

// Draws the rigged character. (x, y) is the ground point under the feet.
export function drawRigCharacter(ctx, profile, options = {}) {
  const height = Number(options.height) || 520;
  const x = Number(options.x) || 0;
  const y = Number(options.y) || 0;
  const time = Number(options.time) || 0;
  const pose = options.pose || 'idle';
  const speed = Number(options.speed) || 1;
  const view = options.view || 'front';
  const skel = createSkeleton(profile, height);
  const angles = options.angles || poseAngles(pose, time, speed, view);
  const joints = solveSkeleton(skel, angles);
  const sec = secondaryMotion(angles, time, 1);
  const face = profile.face || {};
  const clothing = profile.clothing || {};
  const r = skel.headR;

  ctx.save();
  ctx.translate(x, y);
  // a mirror for the side/back views (the art stays the same, the turn flips it)
  const flip = view === 'back' ? -1 : 1;
  ctx.scale(flip, 1);

  // ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(joints.pelvis.x, 0, skel.shoulderW * 2.2, skel.foot * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();

  const skin = face.skin || '#ffe0c8';
  const shirt = clothing.shirt || '#3f6df0';
  const shirtDark = clothing.shirtDark || '#2a4bb5';
  const skirt = clothing.skirt || '#2c3e50';
  const shoes = clothing.shoes || '#2b2b33';

  // ---- chair (when sitting on one) ----
  if (options.chair || pose === 'sitChair' || pose === 'standUp') {
    const seatY = joints.pelvis.y + height * 0.03;
    const seatW = skel.shoulderW * 2.3;
    ctx.fillStyle = '#7a5230';
    // seat
    ctx.fillRect(joints.pelvis.x - seatW * 0.55, seatY, seatW, height * 0.022);
    // backrest
    ctx.fillRect(joints.pelvis.x - seatW * 0.55, seatY - height * 0.19, height * 0.022, height * 0.19);
    // legs
    ctx.fillRect(joints.pelvis.x - seatW * 0.5, seatY, height * 0.018, -seatY - height * 0.02);
    ctx.fillRect(joints.pelvis.x + seatW * 0.5 - height * 0.018, seatY, height * 0.018, -seatY - height * 0.02);
  }

  // ---- back arm first (behind the torso) ----
  limb(ctx, joints.shoulderR, joints.elbowR, height * 0.055, shirtDark);
  limb(ctx, joints.elbowR, joints.wristR, height * 0.05, skin);

  // ---- legs ----
  limb(ctx, joints.hipL, joints.kneeL, height * 0.075, skin);
  limb(ctx, joints.kneeL, joints.ankleL, height * 0.062, skin);
  limb(ctx, joints.hipR, joints.kneeR, height * 0.075, skin);
  limb(ctx, joints.kneeR, joints.ankleR, height * 0.062, skin);
  // feet
  for (const side of ['L', 'R']) {
    const ankle = joints['ankle' + side];
    ctx.fillStyle = shoes;
    ctx.beginPath();
    ctx.ellipse(ankle.x + skel.foot * 0.45, ankle.y + skel.foot * 0.18, skel.foot * 0.75, skel.foot * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- skirt / hips ----
  ctx.fillStyle = skirt;
  ctx.beginPath();
  ctx.moveTo(joints.pelvis.x - skel.hipW * 1.5, joints.pelvis.y - height * 0.02);
  ctx.lineTo(joints.pelvis.x + skel.hipW * 1.5, joints.pelvis.y - height * 0.02);
  ctx.lineTo(joints.pelvis.x + skel.hipW * 1.9 + sec.clothSway * height, joints.pelvis.y + height * 0.10);
  ctx.lineTo(joints.pelvis.x - skel.hipW * 1.9 + sec.clothSway * height, joints.pelvis.y + height * 0.10);
  ctx.closePath();
  ctx.fill();

  // ---- torso (narrower when seen from the side) ----
  const chest = joints.chest;
  const pelvis = joints.pelvis;
  const bodyScale = view === 'side' ? 0.55 : 1;
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.moveTo(chest.x - skel.shoulderW * 1.05 * bodyScale, chest.y);
  ctx.lineTo(chest.x + skel.shoulderW * 1.05 * bodyScale, chest.y);
  ctx.lineTo(pelvis.x + skel.hipW * 1.35 * bodyScale, pelvis.y);
  ctx.lineTo(pelvis.x - skel.hipW * 1.35 * bodyScale, pelvis.y);
  ctx.closePath();
  ctx.fill();
  // collar
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = height * 0.008;
  ctx.beginPath();
  ctx.moveTo(chest.x - skel.shoulderW * 0.45, chest.y);
  ctx.lineTo(chest.x, chest.y + height * 0.05);
  ctx.lineTo(chest.x + skel.shoulderW * 0.45, chest.y);
  ctx.stroke();

  // ---- neck and head ----
  limb(ctx, joints.neck, joints.head, height * 0.05, skin);
  const head = joints.head;
  drawHairBack(ctx, profile, head, r, sec.hairSway);
  if (view === 'back') {
    ctx.fillStyle = profile.hair.color || '#3a2a22';
    ctx.beginPath();
    ctx.ellipse(head.x, head.y, r * 1.08, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (view === 'side') {
    // profile head: one eye, a small nose, hair covering the back of the head
    ctx.fillStyle = face.skin || '#ffe0c8';
    ctx.beginPath();
    ctx.ellipse(head.x, head.y, r * 0.92, r * 1.02, 0, 0, Math.PI * 2);
    ctx.fill();
    // nose
    ctx.beginPath();
    ctx.moveTo(head.x + r * 0.9, head.y + r * 0.05);
    ctx.lineTo(head.x + r * 1.16, head.y + r * 0.2);
    ctx.lineTo(head.x + r * 0.86, head.y + r * 0.26);
    ctx.closePath();
    ctx.fill();
    // one eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(head.x + r * 0.42, head.y - r * 0.02, r * 0.22, r * 0.26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = face.iris || '#3b7dd8';
    ctx.beginPath(); ctx.arc(head.x + r * 0.5, head.y - r * 0.02, r * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#101828';
    ctx.beginPath(); ctx.arc(head.x + r * 0.52, head.y - r * 0.02, r * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(head.x + r * 0.44, head.y - r * 0.09, r * 0.05, 0, Math.PI * 2); ctx.fill();
    // eyebrow + mouth
    ctx.strokeStyle = '#2a1b14';
    ctx.lineWidth = r * 0.07;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(head.x + r * 0.22, head.y - r * 0.36);
    ctx.lineTo(head.x + r * 0.6, head.y - r * 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(head.x + r * 0.5, head.y + r * 0.52);
    ctx.lineTo(head.x + r * 0.82, head.y + r * 0.5);
    ctx.stroke();
    // hair over the back half of the head
    ctx.fillStyle = profile.hair.color || '#3a2a22';
    ctx.beginPath();
    ctx.moveTo(head.x - r * 1.0, head.y + r * 0.9);
    ctx.quadraticCurveTo(head.x - r * 1.3, head.y - r * 1.2, head.x + r * 0.1, head.y - r * 1.28);
    ctx.quadraticCurveTo(head.x + r * 0.62, head.y - r * 1.15, head.x + r * 0.34, head.y - r * 0.72);
    ctx.quadraticCurveTo(head.x - r * 0.12, head.y - r * 0.9, head.x - r * 0.5, head.y + r * 0.4);
    ctx.closePath();
    ctx.fill();
  } else {
    drawAnimeFace(ctx, {
      x: head.x, y: head.y, r,
      expression: options.expression || 'neutral',
      intensity: options.intensity,
      blink: options.blink,
      look: view === 'side' ? 1 : view === 'three-quarter' ? 0.5 : 0,
      skin, iris: face.iris,
      eyeSize: face.eyeSize, eyeSpacing: face.eyeSpacing, eyeShape: face.eyeShape,
      browShape: face.browShape, mouthShape: face.mouthShape,
      age: face.age,
      mouthOpen: options.mouthOpen,
    });
    drawHairFront(ctx, profile, head, r, sec.hairSway);
  }
  if (view === 'side' && (profile.hair.style === 'long' || profile.hair.style === 'ponytail' || profile.hair.style === 'twintails')) {
    // the long hair hangs behind the head only, so the face stays visible
    ctx.fillStyle = profile.hair.dark || '#241713';
    ctx.beginPath();
    ctx.moveTo(head.x - r * 0.95, head.y - r * 0.5);
    ctx.quadraticCurveTo(head.x - r * 1.55 + sec.hairSway * r * 4, head.y + r * 1.0, head.x - r * 1.05 + sec.hairSway * r * 5, head.y + r * 2.2);
    ctx.quadraticCurveTo(head.x - r * 0.75, head.y + r * 1.2, head.x - r * 0.72, head.y + r * 0.1);
    ctx.closePath();
    ctx.fill();
  }

  // ---- front arm (in front of the torso) ----
  limb(ctx, joints.shoulderL, joints.elbowL, height * 0.055, shirt);
  limb(ctx, joints.elbowL, joints.wristL, height * 0.05, skin);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(joints.handL.x, joints.handL.y, height * 0.026, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(joints.handR.x, joints.handR.y, height * 0.026, 0, Math.PI * 2);
  ctx.fill();

  // ---- debug overlay ----
  if (options.debug) {
    ctx.strokeStyle = 'rgba(90,220,255,0.9)';
    ctx.lineWidth = 2;
    const bones = [
      ['pelvis', 'spine'], ['spine', 'chest'], ['chest', 'neck'], ['neck', 'head'],
      ['chest', 'shoulderL'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['wristL', 'handL'],
      ['chest', 'shoulderR'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'], ['wristR', 'handR'],
      ['pelvis', 'hipL'], ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['ankleL', 'footL'],
      ['pelvis', 'hipR'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'], ['ankleR', 'footR'],
    ];
    for (const [a, b] of bones) {
      ctx.beginPath();
      ctx.moveTo(joints[a].x, joints[a].y);
      ctx.lineTo(joints[b].x, joints[b].y);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd54a';
    for (const name of Object.keys(joints)) {
      ctx.beginPath();
      ctx.arc(joints[name].x, joints[name].y, height * 0.012, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // ground line + contact points (drawn unflipped)
  if (options.showGround) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - height * 0.6, y);
    ctx.lineTo(x + height * 0.6, y);
    ctx.stroke();
    const contacts = footContacts(joints);
    ctx.fillStyle = '#6fe08a';
    for (const side of ['L', 'R']) {
      ctx.beginPath();
      ctx.arc(x + (joints['ankle' + side].x * flip), y + contacts[side], height * 0.012, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  return { joints, angles, skel };
}
