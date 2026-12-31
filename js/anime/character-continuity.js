// character-continuity.js - checks that a production keeps the same character
// identities from the Character Library across its manifest and its shots.
//
// What it checks is METADATA consistency: stable ids, identity hash, identity
// version, reference asset ids. It does not look at the pixels of a face.
// Visual identity (does the drawn character really look like the reference
// photo?) is reported separately and is NOT_CHECKED: no face-recognition or
// vision model is connected.
//
// Pure JavaScript: no DOM, no storage.

import { assetStatus } from './asset-registry.js';

const isText = (value) => typeof value === 'string' && value.trim() !== '';

function profileMap(profiles) {
  const map = new Map();
  if (Array.isArray(profiles)) for (const profile of profiles) if (profile && profile.id) map.set(profile.id, profile);
  else if (profiles && typeof profiles === 'object') for (const key of Object.keys(profiles)) map.set(key, profiles[key]);
  return map;
}

// input: { manifest, graph, profiles, assets }
// Returns { ok, errors, warnings, metadata, visual }.
export function checkContinuity(input = {}) {
  const { manifest, graph, assets } = input;
  const profiles = profileMap(input.profiles);
  const errors = [];
  const warnings = [];
  const seen = new Set();
  const manifestIds = new Set();

  for (const character of (manifest && manifest.characters) || []) {
    if (!character || !isText(character.id)) { errors.push('A manifest character has no id.'); continue; }
    if (seen.has(character.id)) errors.push('Duplicate character id in the manifest: ' + character.id + '.');
    seen.add(character.id);
    manifestIds.add(character.id);
    const profile = profiles.get(character.id);
    if (!profile) {
      if (character.library === true) {
        // The manifest says this character comes from the Character Library,
        // so a missing profile is a real problem (unknown id or missing data).
        errors.push('Unknown character id "' + character.id + '": the manifest marks it as a Character Library character, but its profile is missing from the library.');
      } else {
        // A plan-only character keeps the app's default design for its id; it
        // is not a library identity and is only noted.
        warnings.push('Character "' + character.id + '" is not in the Character Library (it is drawn from the plan only).');
      }
      continue;
    }
    if (isText(character.identityHash) && character.identityHash !== profile.identityHash) {
      errors.push('Character "' + character.id + '": the manifest identity hash does not match the library profile (the identity changed).');
    }
    if (character.identityVersion !== undefined && character.identityVersion !== profile.identityVersion) {
      errors.push('Character "' + character.id + '": identity version changed (manifest v' + character.identityVersion + ', library v' + profile.identityVersion + ').');
    }
    const refs = Array.isArray(profile.referenceImageIds) ? profile.referenceImageIds : [];
    if (!refs.length) {
      if (profile.assetStatus === 'available') {
        errors.push('Character "' + character.id + '": the profile says its reference is available, but it has no reference image id.');
      } else {
        warnings.push('Character "' + character.id + '": no reference image imported yet.');
      }
    }
    for (const assetId of refs) {
      if (!assets) continue; // no asset registry given: existence cannot be judged
      const status = assetStatus(assets, assetId);
      if (status === 'missing') errors.push('Character "' + character.id + '": reference asset "' + assetId + '" is missing.');
      else if (status === 'invalid') errors.push('Character "' + character.id + '": reference asset "' + assetId + '" is invalid.');
      else if (status !== 'available') warnings.push('Character "' + character.id + '": reference asset "' + assetId + '" is ' + status + '.');
    }
  }

  // Shot level: a shot may only name characters the manifest has, and its
  // identity hash must be the library profile's hash.
  for (const shot of (graph && graph.shots) || []) {
    const tracks = (shot.deterministic && shot.deterministic.characters) || [];
    for (const track of tracks) {
      if (!manifestIds.has(track.characterId)) {
        errors.push('Shot ' + shot.id + ' uses character "' + track.characterId + '" which is not in the manifest.');
        continue;
      }
      const profile = profiles.get(track.characterId);
      if (profile && isText(track.identityHash) && track.identityHash !== profile.identityHash) {
        errors.push('Shot ' + shot.id + ': character "' + track.characterId + '" was drawn with a different identity hash than the library profile.');
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    metadata: { consistent: errors.length === 0, characters: manifestIds.size, libraryProfiles: profiles.size },
    visual: {
      status: 'NOT_CHECKED',
      reason: 'no face-recognition or vision model is connected; the pixels of the drawn character are not compared with the reference photo',
    },
  };
}

// One plain line for a status message.
export function continuitySummary(result) {
  if (!result) return 'No character continuity check was run.';
  const parts = ['Characters: ' + result.metadata.characters + ' · metadata ' + (result.metadata.consistent ? 'consistent' : result.errors.length + ' problem(s)')];
  if (result.warnings.length) parts.push(result.warnings.length + ' note(s)');
  parts.push('visual identity: ' + result.visual.status);
  return parts.join(' · ');
}
