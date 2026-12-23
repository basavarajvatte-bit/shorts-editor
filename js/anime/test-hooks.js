// test-hooks.js - the small pure parts behind the test-only hooks, so they can
// be tested without a browser. Nothing here touches the renderer.

// Check a requested blend before the renderer is asked to draw it.
export function validateBlend(from, to, mix, isKnownPose) {
  const fromPose = String(from === undefined || from === null ? '' : from);
  const toPose = String(to === undefined || to === null ? '' : to);
  if (!fromPose) return { ok: false, error: 'A starting pose is needed.' };
  if (!toPose) return { ok: false, error: 'An ending pose is needed.' };
  if (typeof isKnownPose === 'function') {
    if (!isKnownPose(fromPose)) return { ok: false, error: 'Unknown starting pose: ' + fromPose };
    if (!isKnownPose(toPose)) return { ok: false, error: 'Unknown ending pose: ' + toPose };
  }
  const amount = Number(mix);
  if (!Number.isFinite(amount)) return { ok: false, error: 'The blend amount must be a number.' };
  return { ok: true, blend: { from: fromPose, to: toPose, mix: Math.max(0, Math.min(1, amount)) } };
}

// A deep copy of a frame snapshot, so a caller cannot change the renderer's own
// state by editing what it was given.
export function snapshotFrame(frame) {
  if (!frame || frame.available === false) {
    return { available: false, reason: (frame && frame.reason) || 'No frame has been drawn yet.' };
  }
  return JSON.parse(JSON.stringify(frame));
}

// What a frame must contain to be useful for diagnosis.
export function frameSummary(frame) {
  if (!frame || frame.available === false) return { available: false, characters: [] };
  const drawn = Array.isArray(frame.drawn) ? frame.drawn : [];
  return {
    available: true,
    sceneCharacters: frame.sceneCharacters,
    frameCharacters: frame.frameCharacters,
    drawn: drawn.length,
    completed: drawn.filter((entry) => entry.drawn).length,
    withoutDesign: drawn.filter((entry) => entry.drawn && !entry.hasLook).map((entry) => entry.id),
    missingDesign: drawn.filter((entry) => !entry.drawn).map((entry) => entry.id),
    ids: drawn.map((entry) => entry.id),
  };
}

// Which rendering path a transition request should take. The ends of a
// transition must be the plain poses themselves; only the middle blends.
export function chooseBlendPath(override) {
  if (!override || !override.from || !override.to) {
    return { mode: 'none', from: null, to: null, mix: 0 };
  }
  const amount = Number(override.mix);
  if (!Number.isFinite(amount)) {
    return { mode: 'none', from: null, to: null, mix: 0 };
  }
  const clamped = Math.max(0, Math.min(1, amount));
  if (clamped <= 0) return { mode: 'source', from: override.from, to: override.to, mix: 0 };
  if (clamped >= 1) return { mode: 'destination', from: override.from, to: override.to, mix: 1 };
  return { mode: 'blend', from: override.from, to: override.to, mix: clamped };
}

// Where the face is pointing. A look direction must turn the face, not only
// roll the head, so this is kept pure and tested.
export function faceTurnFor(bodyTurn, poseHeadTurn, lookHeadTurn) {
  const body = Number(bodyTurn) || 0;
  const head = (Number(poseHeadTurn) || 0) + (Number(lookHeadTurn) || 0);
  const facing = Math.max(-1, Math.min(1, head / 30));
  return Math.max(-1, Math.min(1, body + facing));
}

// How far the face slides inside the head, so up and down read as a gaze change.
export function faceShiftFor(lookHeadTilt, lookHeadTurn) {
  return {
    x: (Number(lookHeadTurn) || 0) * 0.12,
    y: (Number(lookHeadTilt) || 0) * 0.35,
  };
}

// Where the "missing design" marker belongs: just above the head, in the same
// character space the head is drawn in, so it follows lean, turn and scale.
export function headAnchor(spine, scale) {
  const lean = ((Number(spine && spine.lower) || 0) + (Number(spine && spine.upper) || 0)
    + (Number(spine && spine.chest) || 0)) * (Math.PI / 180);
  const turn = Number(spine && spine.turn) || 0;
  const height = 200 * (Number(scale) || 1);
  return {
    x: turn * 0.9 + Math.sin(lean) * height * 0.5,
    y: -height - Math.cos(lean) * 6,
  };
}
