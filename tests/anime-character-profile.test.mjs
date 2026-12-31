// tests/anime-character-profile.test.mjs - the permanent character profile:
// schema, identity hash, identity version, migration (Phase 3).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_PROFILE_VERSION, INITIAL_PROFILES, createCharacterProfile, validateCharacterProfile, profileIdentityHash,
  identityDiff, updateCharacterProfile, migrateCharacterProfile, initialProfiles, profileSummary,
} from '../js/anime/character-profile.js';

const aarav = () => createCharacterProfile(INITIAL_PROFILES[0], { now: 1000 });

test('Aarav and Meera are the two initial profiles, with the look from the brief', () => {
  const list = initialProfiles({ now: 1000 });
  assert.deepEqual(list.map((p) => p.id), ['aarav', 'meera']);
  assert.deepEqual(list.map((p) => p.name), ['Aarav', 'Meera']);
  assert.match(list[0].appearance.hair, /black/i);
  assert.match(list[0].appearance.clothing, /blue jacket/i);
  assert.match(list[0].appearance.clothing, /white inner shirt/i);
  assert.match(list[0].appearance.accessories, /backpack/i);
  assert.match(list[1].appearance.hair, /brown/i);
  assert.match(list[1].appearance.accessories, /red scarf/i);
  assert.match(list[1].appearance.clothing, /white and purple/i);
  assert.match(list[1].appearance.accessories, /earrings/i);
});

test('a fresh profile is valid and has a stable identity hash', () => {
  const profile = aarav();
  assert.equal(profile.version, CHARACTER_PROFILE_VERSION);
  assert.equal(validateCharacterProfile(profile).ok, true, JSON.stringify(validateCharacterProfile(profile).errors));
  assert.equal(profile.identityVersion, 1);
  assert.equal(profile.identityHash, profileIdentityHash(profile));
  assert.equal(profileIdentityHash(aarav()), profile.identityHash);
  assert.equal(profile.referenceImageIds.length, 0);
  assert.equal(profile.assetStatus, 'missing');
});

test('a profile without a name or with a tampered hash is refused', () => {
  const noName = { ...aarav(), name: '' };
  assert.equal(validateCharacterProfile(noName).ok, false);
  const tampered = { ...aarav(), appearance: { ...aarav().appearance, hair: 'red hair' } };
  const result = validateCharacterProfile(tampered);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /hash/i.test(e)));
});

test('changing the look bumps the identity version and the hash', () => {
  const before = aarav();
  const changed = updateCharacterProfile(before, { appearance: { hair: 'blue hair' } }, { now: 2000 });
  assert.equal(changed.ok, true, JSON.stringify(changed.errors));
  assert.equal(changed.identityChanged, true);
  assert.equal(changed.profile.identityVersion, 2);
  assert.notEqual(changed.profile.identityHash, before.identityHash);
  assert.equal(changed.profile.updatedAt, 2000);
  assert.equal(before.identityVersion, 1, 'the old profile is not changed');
});

test('changing the description does not change the identity', () => {
  const before = aarav();
  const changed = updateCharacterProfile(before, { description: 'Aarav, a little older now.' }, { now: 2000 });
  assert.equal(changed.ok, true);
  assert.equal(changed.identityChanged, false);
  assert.equal(changed.profile.identityVersion, 1);
  assert.equal(changed.profile.identityHash, before.identityHash);
  assert.equal(changed.profile.description, 'Aarav, a little older now.');
});

test('identityDiff names the fields that changed', () => {
  const a = aarav();
  const b = { ...a, appearance: { ...a.appearance, accessories: 'no backpack', palette: { ...a.appearance.palette, outfit: '#000000' } } };
  const diff = identityDiff(a, b);
  assert.equal(diff.same, false);
  assert.deepEqual(diff.fields.sort(), ['accessories', 'palette.outfit']);
  assert.equal(identityDiff(a, a).same, true);
});

test('an old character-library record migrates to a version 1 profile', () => {
  const legacy = {
    id: 'aarav', name: 'Aarav', role: 'Main character',
    look: 'Messy black hair, blue jacket/hoodie, white inner shirt, dark backpack.',
    palette: { hair: '#171421', outfit: '#253e70', accent: '#ffffff' },
    personality: ['calm', 'brave', 'determined'],
    reference: 'The Last Promise rooftop reference artwork',
    identityNotes: 'Keep the same black hairstyle, face shape, blue outerwear and backpack across shots.',
  };
  const migrated = migrateCharacterProfile(legacy, { now: 1000 });
  assert.equal(migrated.ok, true, JSON.stringify(migrated.errors));
  const profile = migrated.profile;
  assert.equal(profile.version, CHARACTER_PROFILE_VERSION);
  assert.equal(profile.id, 'aarav');
  assert.equal(profile.description, legacy.look);
  assert.match(profile.appearance.hair, /hair/i);
  assert.equal(profile.appearance.palette.outfit, '#253e70');
  assert.equal(profile.constraints.length, 1);
  assert.equal(validateCharacterProfile(profile).ok, true);
  // the old record said "reference artwork" but had no image bytes: no image is claimed
  assert.deepEqual(profile.referenceImageIds, []);
  assert.equal(profile.assetStatus, 'missing');
});

test('a current profile passes through migration untouched and a future one is refused', () => {
  const current = aarav();
  assert.equal(migrateCharacterProfile(current).ok, true);
  assert.equal(migrateCharacterProfile({ ...current, version: 9 }).ok, false);
  assert.equal(migrateCharacterProfile(null).ok, false);
});

test('the summary line names the character, images, status and identity version', () => {
  assert.equal(profileSummary(aarav()), 'Aarav · 0 reference image(s) · missing · identity v1');
});
