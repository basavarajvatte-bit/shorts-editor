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
