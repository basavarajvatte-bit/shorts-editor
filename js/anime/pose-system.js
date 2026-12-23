// pose-system.js - the named poses, as numbers the renderer can use.
// Pure. A pose never changes a character's permanent design.

// Which parts the current renderer can actually draw. Anything outside this
// list is kept in the pose and reported as a limitation, never faked.
export const RENDERED_PARTS = ['head tilt', 'head turn hint', 'body lean', 'shoulder lift', 'stage position'];

function pose(id, name, values, limitations = []) {
  return {
    id,
    name,
    head: { tilt: values.tilt || 0, turn: values.turn || 0 },
    body: { lean: values.lean || 0, lift: values.lift || 0, shoulder: values.shoulder || 0 },
    arms: values.arms || 'down',
    legs: values.legs || 'stand',
    stage: { dx: values.dx || 0, dy: values.dy || 0 },
    description: values.description || '',
    limitations,
  };
}

const ARM_LIMIT = 'arms are not drawn as separate parts yet';
const LEG_LIMIT = 'legs are not drawn as separate parts yet';

export const POSES = [
  pose('standing_neutral', 'Standing neutral', { description: 'Upright, relaxed.' }),
  pose('standing_relaxed', 'Standing relaxed', { tilt: 2, lean: 1, shoulder: -1, description: 'Weight on one foot.' }),
  pose('standing_confident', 'Standing confidently', { lean: -2, lift: 1, shoulder: 2, arms: 'hips', description: 'Chest out.' }, [ARM_LIMIT]),
  pose('sitting', 'Sitting', { lean: 2, lift: -6, legs: 'sit', description: 'On a chair.' }, [LEG_LIMIT]),
  pose('sitting_floor', 'Sitting on floor', { lean: 4, lift: -10, legs: 'floor', description: 'Cross-legged.' }, [LEG_LIMIT]),
  pose('walking', 'Walking', { tilt: -1, lean: 1, legs: 'walk', description: 'Mid step.' }, [LEG_LIMIT]),
  pose('running', 'Running', { tilt: -3, lean: 6, legs: 'run', description: 'Leaning into it.' }, [LEG_LIMIT]),
  pose('looking_left', 'Looking left', { turn: -1, tilt: -2, description: 'Head turned left.' }),
  pose('looking_right', 'Looking right', { turn: 1, tilt: 2, description: 'Head turned right.' }),
  pose('looking_down', 'Looking down', { tilt: 4, description: 'Chin down.' }),
  pose('looking_up', 'Looking up', { tilt: -4, description: 'Chin up.' }),
  pose('leaning_forward', 'Leaning forward', { lean: 8, tilt: 3, description: 'Towards the other person.' }),
  pose('leaning_backward', 'Leaning backward', { lean: -7, tilt: -2, description: 'Pulling away.' }),
  pose('turning', 'Turning to the side', { lean: 0, turn: 26, side: 0, arms: 'down', description: 'Body and head turn to the side.' }),
  pose('fists', 'Both fists raised', { lean: 2, shoulder: 2, arms: 'fists', description: 'Fists up.' }),
  pose('hands_on_hips', 'Hands on hips', { lean: -2, shoulder: 3, arms: 'hips', description: 'Hands on hips.' }, [ARM_LIMIT]),
  pose('arms_crossed', 'Arms crossed', { lean: -1, shoulder: 2, arms: 'crossed', description: 'Arms folded.' }, [ARM_LIMIT]),
  pose('waving', 'Waving', { tilt: -2, shoulder: 3, arms: 'wave', description: 'One hand up.' }, [ARM_LIMIT]),
  pose('pointing', 'Pointing', { lean: 3, shoulder: 2, arms: 'point', description: 'Pointing ahead.' }, [ARM_LIMIT]),
  pose('surprised_reaction', 'Surprised reaction', { tilt: -5, lean: -5, lift: 2, description: 'Jerking back.' }),
  pose('crying_posture', 'Crying posture', { tilt: 6, lean: 6, lift: -4, shoulder: -3, description: 'Shoulders down, head low.' }),
  pose('laughing_posture', 'Laughing posture', { tilt: -3, lean: -4, lift: 2, shoulder: 2, description: 'Head back.' }),
];

const BY_ID = new Map(POSES.map((entry) => [entry.id, entry]));

export function poseIds() {
  return POSES.map((entry) => entry.id);
}

export function isPose(id) {
  return BY_ID.has(String(id || ''));
}

export function getPose(id) {
  return BY_ID.get(String(id || '')) || BY_ID.get('standing_neutral');
}

// What the renderer cannot show for this pose, in plain words.
export function poseLimitations(id) {
  const found = getPose(id);
  return found.limitations.slice();
}

// The numbers for the renderer at a blend between two poses, 0..1.
export function blendPoses(fromId, toId, amount) {
  const from = getPose(fromId);
  const to = getPose(toId);
  const t = Math.max(0, Math.min(1, Number(amount) || 0));
  const mix = (a, b) => a + (b - a) * t;
  return {
    tilt: mix(from.head.tilt, to.head.tilt),
    turn: mix(from.head.turn, to.head.turn),
    lean: mix(from.body.lean, to.body.lean),
    lift: mix(from.body.lift, to.body.lift),
    shoulder: mix(from.body.shoulder, to.body.shoulder),
    dx: mix(from.stage.dx, to.stage.dx),
    dy: mix(from.stage.dy, to.stage.dy),
    // Arms and legs are reported, not drawn.
    arms: t < 0.5 ? from.arms : to.arms,
    legs: t < 0.5 ? from.legs : to.legs,
    poseId: t < 0.5 ? from.id : to.id,
  };
}
