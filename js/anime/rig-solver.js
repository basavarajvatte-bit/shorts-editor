// rig-solver.js - a small skeletal rig with forward kinematics and two-bone
// inverse kinematics. Pure maths: no canvas, no DOM, no dependencies.
//
// The algorithms are standard and were written here after reading how the
// MIT-licensed projects animeStudio and OpenBone approach bone hierarchies and
// IK. No source code was copied from them; see THIRD_PARTY_NOTICES.md.

const EPSILON = 1e-6;

// A bone: an id, a parent, a length, and a rest angle in degrees.
export function createBone(spec = {}) {
  const id = String(spec.id || '');
  if (!id) throw new Error('A bone needs an id.');
  return {
    id,
    parent: spec.parent ? String(spec.parent) : null,
    length: Math.max(0, Number(spec.length) || 0),
    angle: Number(spec.angle) || 0,
    // Rotation limits in degrees, relative to the parent.
    min: Number.isFinite(Number(spec.min)) ? Number(spec.min) : -180,
    max: Number.isFinite(Number(spec.max)) ? Number(spec.max) : 180,
    x: Number(spec.x) || 0,
    y: Number(spec.y) || 0,
  };
}

// A rig is a flat list of bones with parents; the order is worked out here so
// a bone is always solved after its parent.
export function createRig(specs = []) {
  const bones = new Map();
  for (const spec of specs) {
    const bone = createBone(spec);
    if (bones.has(bone.id)) throw new Error('Two bones share the id ' + bone.id + '.');
    bones.set(bone.id, bone);
  }
  for (const bone of bones.values()) {
    if (bone.parent && !bones.has(bone.parent)) {
      throw new Error('Bone ' + bone.id + ' has no parent ' + bone.parent + '.');
    }
  }

  // Depth-first from the roots, so parents come first.
  const order = [];
  const visit = (id, seen) => {
    if (seen.has(id)) throw new Error('The bones form a loop at ' + id + '.');
    seen.add(id);
    order.push(id);
    for (const bone of bones.values()) {
      if (bone.parent === id) visit(bone.id, seen);
    }
  };
  for (const bone of bones.values()) {
    if (!bone.parent) visit(bone.id, new Set());
  }
  if (order.length !== bones.size) throw new Error('Some bones are not joined to a root.');

  return { bones, order };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

const toRad = (degrees) => (degrees * Math.PI) / 180;
const toDeg = (radians) => (radians * 180) / Math.PI;

// Forward kinematics: the world position and angle of every bone, from a set of
// local angles in degrees. Missing angles fall back to the rest pose.
export function forwardKinematics(rig, angles = {}) {
  const world = new Map();
  for (const id of rig.order) {
    const bone = rig.bones.get(id);
    const local = Number.isFinite(angles[id]) ? clamp(angles[id], bone.min, bone.max) : bone.angle;
    const parent = bone.parent ? world.get(bone.parent) : { x: 0, y: 0, angle: 0 };
    const angle = parent.angle + local;
    const radians = toRad(angle);
    world.set(id, {
      id,
      local,
      angle,
      // The joint sits at the parent's end, then the bone extends by its length.
      x: parent.x + Math.cos(radians) * bone.length,
      y: parent.y + Math.sin(radians) * bone.length,
      originX: parent.x,
      originY: parent.y,
    });
  }
  return world;
}

// The end point of a chain, in world space.
export function endPoint(rig, angles, id) {
  const world = forwardKinematics(rig, angles);
  const last = world.get(id);
  return last ? { x: last.x, y: last.y, angle: last.angle } : null;
}

// Two-bone IK: find the two angles that put the end of the chain on a target.
// The pole decides which way the middle joint bends.
export function solveTwoBoneIK(rig, upperId, lowerId, target, options = {}) {
  const upper = rig.bones.get(upperId);
  const lower = rig.bones.get(lowerId);
  if (!upper || !lower) return { ok: false, reason: 'unknown bone', angles: {} };
  if (!target || !Number.isFinite(Number(target.x)) || !Number.isFinite(Number(target.y))) {
    return { ok: false, reason: 'bad target', angles: {} };
  }

  const base = options.base || {};
  const world = forwardKinematics(rig, base);
  const root = upper.parent ? world.get(upper.parent) : { x: 0, y: 0, angle: 0 };
  const L1 = Math.max(EPSILON, upper.length);
  const L2 = Math.max(EPSILON, lower.length);

  const dx = Number(target.x) - root.x;
  const dy = Number(target.y) - root.y;
  const wanted = Math.hypot(dx, dy);
  // A target out of reach is pulled to the nearest reachable point.
  const reach = clamp(wanted, Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.01);
  const unreachable = wanted > L1 + L2 - 0.01 || wanted < Math.abs(L1 - L2) + 0.01;

  const toTarget = Math.atan2(dy, dx);
  const cosA = clamp((reach * reach + L1 * L1 - L2 * L2) / (2 * reach * L1), -1, 1);
  const cosB = clamp((L1 * L1 + L2 * L2 - reach * reach) / (2 * L1 * L2), -1, 1);

  const bend = (options.pole === 'down' || options.pole === -1) ? -1 : 1;
  const shoulder = toTarget - bend * Math.acos(cosA);
  const elbow = bend * (Math.PI - Math.acos(cosB));

  const angles = {
    [upperId]: clamp(toDeg(shoulder) - root.angle, upper.min, upper.max),
    [lowerId]: clamp(toDeg(elbow), lower.min, lower.max),
  };

  return { ok: true, unreachable, angles, reach: Math.round(reach * 100) / 100 };
}

// Blend two sets of angles. Missing values fall back to the first set.
export function blendPoses(from, to, amount) {
  const t = clamp(Number(amount) || 0, 0, 1);
  const out = {};
  for (const key of new Set([...Object.keys(from || {}), ...Object.keys(to || {})])) {
    const a = Number.isFinite((from || {})[key]) ? from[key] : (Number.isFinite((to || {})[key]) ? to[key] : 0);
    const b = Number.isFinite((to || {})[key]) ? to[key] : a;
    out[key] = a + (b - a) * t;
  }
  return out;
}

// A rig can be saved with a character and restored later.
export function serialiseRig(rig) {
  return {
    version: 1,
    bones: [...rig.bones.values()].map((bone) => ({ ...bone })),
  };
}

export function restoreRig(data) {
  if (!data || !Array.isArray(data.bones)) return null;
  try {
    return createRig(data.bones);
  } catch (err) {
    return null;
  }
}
