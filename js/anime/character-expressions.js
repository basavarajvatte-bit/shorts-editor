// character-expressions.js - the expression and pose vocabulary of a saved
// character, and what the renderer really does with each one.
//
// The status is not a guess. It comes from reading the renderer and from a
// pixel check in Chromium (2026-12-31): the same shot drawn twice, once with
// the expression (or action) and once without, and the pixels compared.
//
//   DATA_ONLY        - the name is accepted by the schema, nothing is drawn for it
//   RIG_CONNECTED    - the renderer reads the value (a rig/face table entry exists)
//   VISUALLY_RENDERED- a pixel check showed the drawn frame really changes
//   VISUALLY_VERIFIED- a person or a vision model checked the result looks right
//
// No item here is VISUALLY_VERIFIED: no human or vision-model check was run.

export const CHARACTER_EXPRESSIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'scared', 'crying'];
export const CHARACTER_POSES = ['standing', 'walking', 'running', 'jumping', 'sitting', 'turning', 'looking_left', 'looking_right', 'talking', 'waving'];
export const CAPABILITY_LEVELS = ['DATA_ONLY', 'RIG_CONNECTED', 'VISUALLY_RENDERED', 'VISUALLY_VERIFIED'];

const CHECKED = 'pixel check in Chromium 2026-12-31 (plan renderer, designed character)';

// What each expression becomes in a production plan (production-format.js).
export const EXPRESSION_TO_PLAN = {
  neutral: 'neutral', happy: 'happy', sad: 'sad', angry: 'angry',
  surprised: 'surprised', scared: 'worried', crying: 'crying',
};

// What each pose becomes in a production plan (production-format.js action).
export const POSE_TO_ACTION = {
  standing: 'idle', walking: 'walk', running: 'run', sitting: 'sit',
  turning: 'turn', looking_left: 'look_left', looking_right: 'look_right',
  talking: 'talk', waving: null, jumping: null,
};

export const EXPRESSION_CAPABILITY = {
  neutral: { status: 'VISUALLY_RENDERED', planValue: 'neutral', pixels: 0, note: 'baseline face' },
  happy: { status: 'VISUALLY_RENDERED', planValue: 'happy', pixels: 1217, note: '' },
  sad: { status: 'VISUALLY_RENDERED', planValue: 'sad', pixels: 1459, note: '' },
  angry: { status: 'VISUALLY_RENDERED', planValue: 'angry', pixels: 1360, note: '' },
  surprised: { status: 'VISUALLY_RENDERED', planValue: 'surprised', pixels: 1640, note: '' },
  scared: { status: 'VISUALLY_RENDERED', planValue: 'worried', pixels: 1226, note: 'drawn with the worried face (the renderer has no separate scared face)' },
  crying: { status: 'VISUALLY_RENDERED', planValue: 'crying', pixels: 1565, note: 'tears are not drawn; brows, eyes and mouth change' },
};

export const POSE_CAPABILITY = {
  standing: { status: 'VISUALLY_RENDERED', action: 'idle', pose: 'standing_neutral', pixels: 0, note: 'baseline pose' },
  walking: { status: 'VISUALLY_RENDERED', action: 'walk', pose: 'walking', pixels: 13441, note: 'legs are not drawn as separate parts' },
  running: { status: 'VISUALLY_RENDERED', action: 'run', pose: 'running', pixels: 21981, note: 'legs are not drawn as separate parts' },
  sitting: { status: 'VISUALLY_RENDERED', action: 'sit', pose: 'sitting', pixels: 27711, note: 'legs are not drawn as separate parts' },
  turning: { status: 'VISUALLY_RENDERED', action: 'turn', pose: 'turning', pixels: 21796, note: '' },
  looking_left: { status: 'VISUALLY_RENDERED', action: 'look_left', pose: 'looking_left', pixels: 18269, note: '' },
  looking_right: { status: 'VISUALLY_RENDERED', action: 'look_right', pose: 'looking_right', pixels: 18773, note: '' },
  talking: { status: 'DATA_ONLY', action: 'talk', pose: 'standing_neutral', pixels: 0, note: 'the plan action "talk" is drawn with the standing neutral pose; the mouth opens only with a dialogue line' },
  waving: { status: 'DATA_ONLY', action: null, pose: 'waving', pixels: 0, note: 'a "waving" pose exists in pose-system.js, but no production plan action asks for it' },
  jumping: { status: 'DATA_ONLY', action: null, pose: null, pixels: 0, note: 'there is no jumping pose in pose-system.js and no plan action for it' },
};

export function expressionCapability(id) {
  return EXPRESSION_CAPABILITY[id] || null;
}

export function poseCapability(id) {
  return POSE_CAPABILITY[id] || null;
}

// The full table, in the vocabulary order.
export function capabilityReport() {
  return {
    checked: CHECKED,
    visualVerification: { status: 'NOT_CHECKED', reason: 'no human or vision-model check was run; VISUALLY_VERIFIED is not claimed for anything' },
    expressions: CHARACTER_EXPRESSIONS.map((id) => ({ id, ...EXPRESSION_CAPABILITY[id] })),
    poses: CHARACTER_POSES.map((id) => ({ id, ...POSE_CAPABILITY[id] })),
  };
}

// Attaches the vocabulary (with its honest status) to a profile.
export function attachCapabilities(profile) {
  return Object.assign({}, profile, {
    expressions: CHARACTER_EXPRESSIONS.map((id) => ({ id, status: EXPRESSION_CAPABILITY[id].status, planValue: EXPRESSION_CAPABILITY[id].planValue })),
    poses: CHARACTER_POSES.map((id) => ({ id, status: POSE_CAPABILITY[id].status, action: POSE_CAPABILITY[id].action })),
  });
}

// Which expression to write in a production plan for a character expression.
export function planExpressionFor(id) {
  return EXPRESSION_TO_PLAN[id] || null;
}

// Which plan action to write for a character pose (null when the plan has none).
export function planActionFor(id) {
  return POSE_TO_ACTION[id] === undefined ? null : POSE_TO_ACTION[id];
}
