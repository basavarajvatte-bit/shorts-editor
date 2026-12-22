// composition.js - where each character stands in a 16:9 anime frame.
// Pure maths: the same cast, shot and frame always give the same staging.

// How large a character is drawn for each shot, and where their feet sit.
const SHOT_STAGE = {
  extremeWide: { scale: 0.55, ground: 0.86, spread: 0.34 },
  wide: { scale: 0.72, ground: 0.9, spread: 0.3 },
  environment: { scale: 0.66, ground: 0.88, spread: 0.32 },
  full: { scale: 0.92, ground: 0.94, spread: 0.26 },
  twoCharacter: { scale: 0.86, ground: 0.94, spread: 0.24 },
  medium: { scale: 1.0, ground: 0.98, spread: 0.22 },
  staticDialogue: { scale: 1.0, ground: 0.98, spread: 0.22 },
  characterFocus: { scale: 1.06, ground: 1.0, spread: 0.2 },
  mediumCloseUp: { scale: 1.2, ground: 1.05, spread: 0.18 },
  closeUp: { scale: 1.4, ground: 1.12, spread: 0.16 },
  extremeCloseUp: { scale: 1.75, ground: 1.22, spread: 0.14 },
  overShoulder: { scale: 1.3, ground: 1.1, spread: 0.2 },
};

export function stageFor(shot) {
  return SHOT_STAGE[shot] || SHOT_STAGE.medium;
}

// Even spacing across the frame for 1 to 4 people.
function offsets(count, spread) {
  if (count <= 1) return [0];
  if (count === 2) return [-spread, spread];
  if (count === 3) return [-spread, 0, spread];
  return [-spread, -spread / 3, spread / 3, spread];
}

// The staging for a cast in one frame.
export function composition(count, shot, frame = { width: 1280, height: 720 }) {
  const stage = stageFor(shot);
  const width = Number(frame.width) || 1280;
  const height = Number(frame.height) || 720;
  const list = [];
  const people = Math.max(0, Math.min(6, Number(count) || 0));
  const points = offsets(people, stage.spread);
  const feet = height * stage.ground;

  for (let index = 0; index < people; index++) {
    const x = width / 2 + points[index] * width;
    // The character is drawn from a waist anchor, so the feet land on the
    // ground plane instead of floating.
    const y = feet - 150 * stage.scale;
    list.push({
      x: Math.round(x),
      y: Math.round(y),
      scale: stage.scale,
      // True when the whole figure fits inside the frame.
      inside: x > 40 && x < width - 40 && y > 0 && y < height,
    });
  }
  return list;
}

// A one-line description of the staging, for the page and the tests.
export function describeComposition(count, shot) {
  const stage = stageFor(shot);
  return count + ' character' + (count === 1 ? '' : 's') + ' in a ' + shot
    + ' shot at scale ' + stage.scale;
}
