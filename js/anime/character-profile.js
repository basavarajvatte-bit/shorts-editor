// character-profile.js - the permanent character profile: one versioned record
// for a character that is reused across stories, shots, expressions and poses.
//
// Pure JavaScript: no DOM, no storage.
//
// A profile holds the identity (what never changes silently):
//   id, name, description, appearance {hair, face, clothing, accessories, palette}
//   constraints  - the appearance rules written as short lines
//   identityVersion + identityHash - bumped/recomputed when the appearance changes
// and the attachments that may change any time:
//   referenceImageIds, expressions, poses, assetStatus, createdAt, updatedAt

export const CHARACTER_PROFILE_VERSION = 1;

export const ASSET_STATUSES = ['available', 'missing', 'invalid', 'reference-only', 'generation-required', 'unsupported'];

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const clone = (value) => JSON.parse(JSON.stringify(value));

// A small stable hash of the identity fields (same idea as identityHash in
// art/identity.js: the same look always gives the same string).
export function profileIdentityHash(profile) {
  const appearance = (profile && profile.appearance) || {};
  const text = JSON.stringify([
    appearance.hair || '', appearance.face || '', appearance.clothing || '',
    appearance.accessories || '', appearance.palette || {}, profile.constraints || [],
  ]);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + code, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

// Builds a full profile from a partial one. Missing fields take empty values;
// nothing is invented about the look.
export function createCharacterProfile(spec = {}, options = {}) {
  const now = options.now || Date.now();
  const appearance = spec.appearance || {};
  const profile = {
    version: CHARACTER_PROFILE_VERSION,
    id: String(spec.id || '').trim(),
    name: String(spec.name || spec.id || '').trim(),
    description: String(spec.description || ''),
    role: String(spec.role || ''),
    appearance: {
      hair: String(appearance.hair || ''),
      face: String(appearance.face || ''),
      clothing: String(appearance.clothing || ''),
      accessories: String(appearance.accessories || ''),
      palette: Object.assign({ hair: '', skin: '', outfit: '', accent: '' }, appearance.palette || {}),
    },
    constraints: Array.isArray(spec.constraints) ? spec.constraints.map(String) : [],
    referenceImageIds: Array.isArray(spec.referenceImageIds) ? spec.referenceImageIds.slice() : [],
    identityVersion: Number(spec.identityVersion) || 1,
    identityHash: '',
    expressions: Array.isArray(spec.expressions) ? spec.expressions.slice() : [],
    poses: Array.isArray(spec.poses) ? spec.poses.slice() : [],
    assetStatus: ASSET_STATUSES.includes(spec.assetStatus) ? spec.assetStatus : 'missing',
    createdAt: spec.createdAt || now,
    updatedAt: spec.updatedAt || now,
  };
  profile.identityHash = isText(spec.identityHash) ? spec.identityHash : profileIdentityHash(profile);
  return profile;
}

// Returns { ok, errors } for one profile.
export function validateCharacterProfile(profile) {
  const errors = [];
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return { ok: false, errors: ['The character profile is not an object.'] };
  if (profile.version !== CHARACTER_PROFILE_VERSION) {
    errors.push('Unsupported character profile version: ' + profile.version + ' (this app reads version ' + CHARACTER_PROFILE_VERSION + ').');
  }
  if (!isText(profile.id)) errors.push('A character profile needs an id.');
  if (!isText(profile.name)) errors.push('Character ' + profile.id + ' has no name.');
  if (!profile.appearance || typeof profile.appearance !== 'object') errors.push('Character ' + profile.id + ' has no appearance.');
  if (!isText(profile.identityHash)) errors.push('Character ' + profile.id + ' has no identity hash.');
  if (!Number.isInteger(profile.identityVersion) || profile.identityVersion < 1) errors.push('Character ' + profile.id + ' needs an identity version of 1 or more.');
  if (!ASSET_STATUSES.includes(profile.assetStatus)) errors.push('Character ' + profile.id + ' has an unknown asset status: ' + profile.assetStatus + '.');
  if (!Array.isArray(profile.referenceImageIds)) errors.push('Character ' + profile.id + ' referenceImageIds must be a list.');
  if (!Array.isArray(profile.constraints)) errors.push('Character ' + profile.id + ' constraints must be a list.');
  if (isText(profile.identityHash) && profile.appearance && typeof profile.appearance === 'object') {
    const expected = profileIdentityHash(profile);
    if (profile.identityHash !== expected) {
      errors.push('Character ' + profile.id + ' identity hash does not match its appearance (the look was changed without a new identity version).');
    }
  }
  return { ok: errors.length === 0, errors };
}

// The look fields that make up the identity.
const IDENTITY_FIELDS = ['hair', 'face', 'clothing', 'accessories'];

// Compares two profiles by identity only. Returns { same, fields }.
export function identityDiff(a, b) {
  const fields = [];
  const left = (a && a.appearance) || {};
  const right = (b && b.appearance) || {};
  for (const field of IDENTITY_FIELDS) {
    if (String(left[field] || '') !== String(right[field] || '')) fields.push(field);
  }
  const paletteA = left.palette || {};
  const paletteB = right.palette || {};
  for (const key of new Set([...Object.keys(paletteA), ...Object.keys(paletteB)])) {
    if (String(paletteA[key] || '') !== String(paletteB[key] || '')) fields.push('palette.' + key);
  }
  if (JSON.stringify(a && a.constraints || []) !== JSON.stringify(b && b.constraints || [])) fields.push('constraints');
  return { same: fields.length === 0, fields };
}

// Applies a change to a profile. A change to the look bumps identityVersion and
// recomputes the hash; a change to the name or description does not.
// Returns { ok, profile, identityChanged, errors }.
export function updateCharacterProfile(profile, changes = {}, options = {}) {
  const errors = [];
  if (!profile || typeof profile !== 'object') return { ok: false, profile: null, identityChanged: false, errors: ['There is no profile to change.'] };
  const now = options.now || Date.now();
  const out = clone(profile);
  const before = clone(profile);
  if (changes.name !== undefined) out.name = String(changes.name);
  if (changes.description !== undefined) out.description = String(changes.description);
  if (changes.role !== undefined) out.role = String(changes.role);
  if (changes.appearance) {
    out.appearance = Object.assign({}, out.appearance, clone(changes.appearance));
    if (changes.appearance.palette) out.appearance.palette = Object.assign({}, profile.appearance.palette, clone(changes.appearance.palette));
  }
  if (changes.constraints !== undefined) out.constraints = Array.isArray(changes.constraints) ? changes.constraints.map(String) : out.constraints;
  if (changes.referenceImageIds !== undefined) out.referenceImageIds = Array.isArray(changes.referenceImageIds) ? changes.referenceImageIds.slice() : out.referenceImageIds;
  if (changes.assetStatus !== undefined) out.assetStatus = changes.assetStatus;
  const diff = identityDiff(before, out);
  const identityChanged = !diff.same;
  if (identityChanged) {
    out.identityVersion = (Number(profile.identityVersion) || 1) + 1;
    out.identityHash = profileIdentityHash(out);
  }
  out.updatedAt = now;
  const check = validateCharacterProfile(out);
  if (!check.ok) errors.push(...check.errors);
  if (errors.length) return { ok: false, profile: null, identityChanged, errors };
  return { ok: true, profile: out, identityChanged, errors: [] };
}

// Brings an old character-library record (version 0: name, role, look,
// palette, personality, reference, identityNotes) up to a version 1 profile.
export function migrateCharacterProfile(raw, options = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, profile: null, errors: ['The character record is not an object.'] };
  if (raw.version === CHARACTER_PROFILE_VERSION) {
    const check = validateCharacterProfile(raw);
    return check.ok ? { ok: true, profile: raw, errors: [] } : { ok: false, profile: null, errors: check.errors };
  }
  if (raw.version !== undefined && raw.version !== 0) {
    return { ok: false, profile: null, errors: ['Unsupported character profile version: ' + raw.version + '.'] };
  }
  const look = String(raw.look || '');
  const palette = raw.palette || {};
  const profile = createCharacterProfile({
    id: raw.id,
    name: raw.name,
    description: look,
    role: raw.role || '',
    appearance: {
      hair: /hair/i.test(look) ? look : '',
      face: '',
      clothing: '',
      accessories: '',
      palette: {
        hair: palette.hair || '', skin: palette.skin || '', outfit: palette.outfit || '', accent: palette.accent || '',
      },
    },
    constraints: raw.identityNotes ? [String(raw.identityNotes)] : [],
    createdAt: options.now,
    updatedAt: options.now,
  }, options);
  return { ok: true, profile, errors: [] };
}

// The two main characters of Anime Studio. Their look is fixed here and is not
// changed by scenes; a change needs a new identity version (updateCharacterProfile).
export const INITIAL_PROFILES = [
  {
    id: 'aarav',
    name: 'Aarav',
    role: 'Main character',
    description: 'Young male anime character. Black, slightly messy hair, blue jacket/hoodie over a white inner shirt, dark backpack.',
    appearance: {
      hair: 'black, slightly messy hair',
      face: 'young male anime face',
      clothing: 'blue jacket or hoodie, white inner shirt',
      accessories: 'dark backpack',
      palette: { hair: '#171421', skin: '#d9a078', outfit: '#253e70', accent: '#ffffff' },
    },
    constraints: [
      'black, slightly messy hair',
      'blue jacket or hoodie',
      'white inner shirt',
      'dark backpack',
      'young male anime character',
    ],
  },
  {
    id: 'meera',
    name: 'Meera',
    role: 'Main character',
    description: 'Young female anime character. Long flowing brown hair, red scarf, white/purple outfit, small earrings.',
    appearance: {
      hair: 'long flowing brown hair',
      face: 'young female anime face',
      clothing: 'white and purple outfit',
      accessories: 'red scarf, small earrings',
      palette: { hair: '#38251e', skin: '#f5d1b8', outfit: '#9b456c', accent: '#c92d42' },
    },
    constraints: [
      'long flowing brown hair',
      'red scarf',
      'white and purple outfit',
      'small earrings',
      'young female anime character',
    ],
  },
];

export function initialProfiles(options = {}) {
  return INITIAL_PROFILES.map((spec) => createCharacterProfile(spec, options));
}

// A short plain-text line for a card.
export function profileSummary(profile) {
  return profile.name + ' · ' + (profile.referenceImageIds || []).length + ' reference image(s) · '
    + profile.assetStatus + ' · identity v' + profile.identityVersion;
}
