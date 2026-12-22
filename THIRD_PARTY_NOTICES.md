# Third-party notices

## Bundled in this repository

### transformers.js (Captions only)

- Source: https://github.com/huggingface/transformers.js
- Licence: Apache License 2.0
- Location: `vendor/`
- Used by: the Captions feature (Phase 6). Not used by the anime pipeline.
- Version and SHA-256: see `vendor/README.md`.

## Code adapted from open-source projects

### Rig and IK maths — `js/anime/rig-solver.js`

- **Sources read:** animeStudio (https://github.com/denerFernandes/animeStudio,
  **MIT**) and OpenBone (https://github.com/UXCentury/open-bone, **MIT**).
- **What was taken:** the *approach* only — a flat bone list with parent ids, a
  depth-first solve order, and the standard two-bone IK law-of-cosines with a
  pole vector. **No source code was copied**; the file was written here from the
  published algorithms.
- **Obligation:** if any of their code is ever copied in, their copyright line
  and MIT text must be added here and in `LICENSES/`.
- Both projects are MIT, which permits reuse with attribution.

## Assets

All artwork in the anime app is drawn procedurally by code in this repository.
No third-party artwork, character design, font, sound or video is included.
