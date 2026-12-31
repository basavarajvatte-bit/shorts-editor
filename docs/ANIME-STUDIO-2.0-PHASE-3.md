# Anime Studio 2.0 — Phase 3: permanent character identity, reference art, integration

Phase 3 gives Anime Studio a real Character Library: two versioned profiles
(Aarav and Meera) saved in IndexedDB, their reference photos stored as image
bytes, and a production manifest / shot graph that lock those identities.

## Modules

| File | Job |
|---|---|
| `js/anime/character-profile.js` | the profile schema (v1), identity hash, identity version, migration from the old character-library records, the two initial profiles |
| `js/anime/character-store.js` | IndexedDB: `characterProfiles` + `characterImages`; replace/clear/delete; image checks; legacy import |
| `js/anime/character-expressions.js` | the expression and pose vocabulary with an honest capability level per item |
| `js/anime/character-continuity.js` | checks the manifest and the shots against the library profiles (metadata); visual identity is reported NOT_CHECKED |
| `js/anime/character-library.js` | the Character Library UI on the main page (cards, photo import, replace, edit, select) |
| `js/anime/last-promise.js` | "The Last Promise" demo plan (Aarav + Meera, 4 shots, 12 s) and its button |

## Identity

A profile's identity is its appearance (hair, face, clothing, accessories,
palette) plus the written constraints. `identityHash` is a hash of those fields;
`identityVersion` starts at 1. `updateCharacterProfile` bumps the version and
recomputes the hash when the look changes, and leaves both alone when only the
name or the description changes. A profile whose hash does not match its
appearance is refused by `validateCharacterProfile`.

## Reference photos

The file picker gives the app a file; the app keeps the bytes
(`Uint8Array`) in `characterImages` under a stable asset id `ref:<character>:<n>`
with mime, size and a byte hash. Replacing a photo writes the new image, moves
the profile to it and removes that character's previous photo in one
IndexedDB transaction; another character's photos are never touched. A file that
is empty, not `image/*`, or larger than 12 MB is refused with a plain message.
An image whose bytes no longer match its stored hash is reported `invalid`.

## Production integration

`productionFromPlan(plan, { profiles, referenceAssets })`:

- a plan character whose id is a library profile takes the profile's
  `identityHash` and `identityVersion`; the manifest character gets
  `library: true` and `reference: <first reference asset id>`
- the profile's reference images become manifest assets of kind `reference`
  (status + evidence), so the manifest validates its own references
- the shot graph draws every shot with the same identity hash

`checkContinuity({ manifest, graph, profiles, assets })` reports: unknown
character id (a `library: true` character with no profile), duplicate character
id, changed identity hash, changed identity version, missing/invalid reference
asset, a profile marked available with no image id, and a shot that names an
unknown character or a different identity hash. A plan-only character (not in
the library) is a note, not an error, so existing plans still run.

The executor runs this check before a production starts and again before a saved
checkpoint is reused: a changed identity starts a new render instead of
resuming with the old one.

## Expression and pose capability

`character-expressions.js` lists, for every vocabulary item, what the renderer
really does with it. The levels were decided by a pixel check
(`tools/visual/expression-pixels.mjs`, Chromium, 2026-12-31): the same shot
drawn with and without the value, pixels compared.

- expressions neutral, happy, sad, angry, surprised, scared (drawn as worried),
  crying: VISUALLY_RENDERED
- poses standing, walking, running, sitting, turning, looking_left,
  looking_right: VISUALLY_RENDERED
- poses talking, waving, jumping: DATA_ONLY (no plan action draws them)
- nothing is VISUALLY_VERIFIED: no human or vision-model check was run
