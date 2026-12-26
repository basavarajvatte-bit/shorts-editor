// identity.js - the canonical character identity profile and its lock.
// Pure JavaScript: every rule here can be tested without a browser.

export const PROFILE_VERSION = 1;

export const EYE_SHAPES = ['round', 'almond', 'sharp'];
export const BROW_SHAPES = ['soft', 'straight', 'arched'];
export const MOUTH_SHAPES = ['small', 'wide'];
export const LIGHTING = ['day', 'sunset', 'night', 'rainy', 'dawn'];

const DEFAULTS = {
  face: {
    skin: '#ffe0c8', skinShade: '#f0bfa0', iris: '#3b7dd8', irisDark: '#1f3f7a', irisLight: '#8fd0ff',
    eyeShape: 'round', eyeSize: 1, eyeSpacing: 1, browShape: 'soft', mouthShape: 'small', age: 16,
  },
  hair: { style: 'long', color: '#3a2a22', dark: '#241713', light: 'rgba(255,220,170,0.55)', volume: 1 },
  body: { height: 520, headRatio: 1, shoulderWidth: 1 },
  clothing: { shirt: '#3f6df0', shirtDark: '#2a4bb5', skirt: '#2c3e50', shoes: '#2b2b33', accessory: 'none' },
  style: { lineWidth: 1, shading: 'soft', lighting: 'day' },
};

const clone = (value) => JSON.parse(JSON.stringify(value));

function pick(source, fallback) {
  const out = {};
  for (const key of Object.keys(fallback)) {
    const value = source && source[key] !== undefined ? source[key] : fallback[key];
    out[key] = typeof fallback[key] === 'number' ? Number(value) || fallback[key] : value;
  }
  return out;
}

// A small stable hash of the identity fields, so the same design always gives
// the same string and a changed design gives a different one.
export function identityHash(profile) {
  const text = JSON.stringify([
    profile.face, profile.hair, profile.body, profile.clothing, profile.style,
  ]);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    h1 = (h1 ^ text.charCodeAt(i)) * 16777619 >>> 0;
    h2 = (h2 + text.charCodeAt(i) * (i + 7)) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

// Builds a full canonical profile from a partial spec. Missing fields take the
// defaults, so every character always has the complete design.
export function createProfile(spec = {}) {
  const id = String(spec.id || '').trim();
  if (!id) throw new Error('A character profile needs an id.');
  const profile = {
    id,
    version: PROFILE_VERSION,
    name: spec.name || id,
    face: pick(spec.face, DEFAULTS.face),
    hair: pick(spec.hair, DEFAULTS.hair),
    body: pick(spec.body, DEFAULTS.body),
    clothing: pick(spec.clothing, DEFAULTS.clothing),
    style: pick(spec.style, DEFAULTS.style),
  };
  profile.hash = identityHash(profile);
  return profile;
}

// Freezes the identity so scene code cannot change it by accident.
export function lockIdentity(profile) {
  const copy = clone(profile);
  const lock = (obj) => { Object.freeze(obj); return obj; };
  ['face', 'hair', 'body', 'clothing', 'style'].forEach((key) => lock(copy[key]));
  return Object.freeze(copy);
}

// A scene can override expression, pose, view and lighting, but never the
// identity: the overrides are returned separately, the base stays untouched.
export function applyOverrides(profile, overrides = {}) {
  const base = clone(profile);
  const allowed = ['expression', 'pose', 'view', 'lighting', 'blink', 'look'];
  const used = {};
  for (const key of allowed) {
    if (overrides[key] !== undefined) used[key] = overrides[key];
  }
  if (used.lighting) base.style = { ...base.style, lighting: used.lighting };
  return { profile: base, overrides: used };
}

const FIELDS = [
  ['face', ['skin', 'skinShade', 'iris', 'irisDark', 'irisLight', 'eyeShape', 'eyeSize', 'eyeSpacing', 'browShape', 'mouthShape', 'age']],
  ['hair', ['style', 'color', 'dark', 'light', 'volume']],
  ['body', ['height', 'headRatio', 'shoulderWidth']],
  ['clothing', ['shirt', 'shirtDark', 'skirt', 'shoes', 'accessory']],
  // lighting is a scene override, not part of the identity, so it is not compared
  ['style', ['lineWidth', 'shading']],
];

// Compares a scene's character parameters against the canonical profile.
export function validateIdentity(canonical, candidate) {
  const diffs = [];
  if (!canonical || !candidate) return { ok: false, diffs: [{ field: 'profile', expected: 'present', got: 'missing' }] };
  if (candidate.id !== canonical.id) {
    diffs.push({ field: 'id', expected: canonical.id, got: candidate.id });
  }
  for (const [group, keys] of FIELDS) {
    for (const key of keys) {
      const a = canonical[group] ? canonical[group][key] : undefined;
      const b = candidate[group] ? candidate[group][key] : undefined;
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        diffs.push({ field: group + '.' + key, expected: a, got: b });
      }
    }
  }
  return { ok: diffs.length === 0, diffs };
}

// A copy with a new id: the design stays, the identity is new.
export function duplicateProfile(profile, newId) {
  const copy = clone(profile);
  copy.id = String(newId);
  copy.name = String(newId);
  copy.hash = identityHash(copy);
  return copy;
}

// ---- storage text (what a saved character looks like) ----
export function serializeProfile(profile) {
  return JSON.stringify({ v: PROFILE_VERSION, profile });
}

// Reads saved text back. Old versions and broken text are handled, not thrown.
export function parseProfile(text) {
  let data;
  try {
    data = JSON.parse(String(text));
  } catch (error) {
    return { ok: false, error: 'This saved character is damaged and could not be read.' };
  }
  if (!data || typeof data !== 'object' || !data.profile) {
    return { ok: false, error: 'This saved character has no profile.' };
  }
  if (Number(data.v) !== PROFILE_VERSION) {
    return { ok: false, error: 'This character was saved by an older version (' + data.v + ') and cannot be loaded as it is.', oldVersion: data.v };
  }
  try {
    const profile = createProfile(data.profile);
    const expected = data.profile.hash;
    if (expected && expected !== profile.hash) {
      return { ok: false, error: 'This saved character does not match its own fingerprint (it was edited).' };
    }
    return { ok: true, profile };
  } catch (error) {
    return { ok: false, error: error.message || 'This saved character is not valid.' };
  }
}
