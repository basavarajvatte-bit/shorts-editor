// production-format.js - the versioned, declarative plan an AI Director produces.
// The app never executes generated JavaScript; it validates this data and renders it.

export const FORMAT_VERSION = 1;

// Reasonable limits, so one pasted plan cannot freeze a phone.
export const LIMITS = {
  characters: 12,
  scenes: 60,
  shotsPerScene: 40,
  tracksPerShot: 12,
  planBytes: 1024 * 1024,
};

// What the renderer can actually do today. An action outside this list is an error,
// never silently swapped for something else.
export const SUPPORTED_ACTIONS = [
  'idle', 'walk', 'run', 'sit', 'stand_up', 'turn', 'look_left', 'look_right',
  'look_up', 'look_down', 'talk', 'gesture',
];
// 'crying' was added in Anime Studio 2.0 Phase 3: the face renderer already
// draws it (expression-system.js) and the character library lists it.
export const SUPPORTED_EXPRESSIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'worried', 'laugh', 'crying'];
export const SUPPORTED_SHOTS = ['close', 'medium', 'wide', 'establishing'];
export const SUPPORTED_TRANSITIONS = ['cut', 'fade'];

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

function checkTrack(track, where, characters, errors) {
  if (!track || typeof track !== 'object') { errors.push(where + ': missing character track'); return; }
  if (!characters.includes(track.characterId)) {
    errors.push(where + ': unknown character "' + track.characterId + '"');
  }
  const action = track.action || 'idle';
  if (!SUPPORTED_ACTIONS.includes(action)) {
    errors.push(where + ': action "' + action + '" is not supported by the renderer');
  }
  if (track.expression && !SUPPORTED_EXPRESSIONS.includes(track.expression)) {
    errors.push(where + ': expression "' + track.expression + '" is not supported');
  }
  if (!isNumber(track.start) || track.start < 0) errors.push(where + ': start time is missing or negative');
  if (!isNumber(track.duration) || track.duration <= 0) errors.push(where + ': duration must be greater than zero');
  if (track.dialogue && typeof track.dialogue !== 'string') errors.push(where + ': dialogue must be text');
  // Optional travel: a character may move from one x to another across the track.
  if (track.from !== undefined || track.to !== undefined) {
    if (!isNumber(track.from) || !isNumber(track.to)) {
      errors.push(where + ': travel needs numeric from and to positions');
    } else if (Math.abs(track.to - track.from) < 1) {
      errors.push(where + ': travel needs two different positions');
    }
  }
}

// Rejects oversized input before any parsing work happens.
export function checkInputSize(text) {
  const size = typeof text === 'string' ? text.length : 0;
  if (!size) return { ok: false, errors: ['Paste production code first.'] };
  if (size > LIMITS.planBytes) {
    return { ok: false, errors: ['This production code is too large (' + size + ' characters, the limit is ' + LIMITS.planBytes + ').'] };
  }
  return { ok: true, size };
}

// Returns { ok, plan } or { ok: false, errors } - never a half-valid plan.
export function validateProduction(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['The plan is empty.'] };
  if (raw.version !== FORMAT_VERSION) {
    errors.push('Unsupported plan version: ' + raw.version + ' (this app reads version ' + FORMAT_VERSION + ')');
  }
  const characters = Array.isArray(raw.characters) ? raw.characters : [];
  if (!characters.length) errors.push('The plan has no characters.');
  if (characters.length > LIMITS.characters) {
    errors.push('Too many characters: ' + characters.length + ' (the limit is ' + LIMITS.characters + ').');
  }
  const ids = [];
  for (const character of characters) {
    if (!character || !character.id) { errors.push('A character has no id.'); continue; }
    if (ids.includes(character.id)) errors.push('Duplicate character id: ' + character.id);
    ids.push(character.id);
    if (!character.name) errors.push('Character ' + character.id + ' has no name.');
  }
  const scenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  if (!scenes.length) errors.push('The plan has no scenes.');
  if (scenes.length > LIMITS.scenes) {
    errors.push('Too many scenes: ' + scenes.length + ' (the limit is ' + LIMITS.scenes + ').');
  }
  let sceneStart = 0;
  for (const scene of scenes) {
    const where = 'Scene ' + (scene && scene.id ? scene.id : '(no id)');
    if (!scene || !scene.id) { errors.push(where + ': missing scene id'); continue; }
    const shots = Array.isArray(scene.shots) ? scene.shots : [];
    if (!shots.length) { errors.push(where + ': has no shots'); continue; }
    if (shots.length > LIMITS.shotsPerScene) {
      errors.push(where + ': too many shots (' + shots.length + ', limit ' + LIMITS.shotsPerScene + ')');
    }
    if (scene.start !== undefined && scene.start !== sceneStart) {
      errors.push(where + ': starts at ' + scene.start + ' but the previous scene ends at ' + sceneStart);
    }
    let shotStart = scene.start === undefined ? sceneStart : scene.start;
    for (const shot of shots) {
      const shotWhere = where + ' shot ' + (shot && shot.id ? shot.id : '(no id)');
      if (!shot || !shot.id) { errors.push(shotWhere + ': missing shot id'); continue; }
      if (shot.shot && !SUPPORTED_SHOTS.includes(shot.shot)) {
        errors.push(shotWhere + ': camera shot "' + shot.shot + '" is not supported');
      }
      if (shot.transition && !SUPPORTED_TRANSITIONS.includes(shot.transition)) {
        errors.push(shotWhere + ': transition "' + shot.transition + '" is not supported');
      }
      if (!isNumber(shot.duration) || shot.duration <= 0) {
        errors.push(shotWhere + ': duration must be greater than zero');
      } else {
        shotStart += shot.duration;
      }
      const tracks = Array.isArray(shot.characters) ? shot.characters : [];
      if (!tracks.length) errors.push(shotWhere + ': no character tracks');
      if (tracks.length > LIMITS.tracksPerShot) {
        errors.push(shotWhere + ': too many character tracks (' + tracks.length + ', limit ' + LIMITS.tracksPerShot + ')');
      }
      for (const track of tracks) checkTrack(track, shotWhere, ids, errors);
    }
    sceneStart = shotStart;
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, plan: raw, duration: sceneStart };
}

// Total length in seconds, or 0 when the plan is invalid.
export function planDuration(plan) {
  const result = validateProduction(plan);
  return result.ok ? result.duration : 0;
}

// The characters a plan needs that it does not define.
export function unresolvedCharacters(plan, known) {
  const have = new Set((known || []).map((c) => (c && c.id) || c));
  const wanted = new Set();
  for (const scene of (plan && plan.scenes) || []) {
    for (const shot of (scene && scene.shots) || []) {
      for (const track of (shot && shot.characters) || []) {
        if (track && track.characterId) wanted.add(track.characterId);
      }
    }
  }
  return Array.from(wanted).filter((id) => !have.has(id));
}
