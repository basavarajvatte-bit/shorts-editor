# Integration roadmap (A2.8.0)

How open-source work could be brought into this app, in small phases that can be
tested on their own. **Nothing here is implemented yet.** No dependency is added,
no module is replaced, and the cache version does not change.

## The rule that shapes every phase

This app has **no bundler, no npm and no build step**, and it must stay that way
for GitHub Pages. So no phase may "add a library" in the usual sense. A phase may
only:

- **hand-adapt an algorithm** from a permissive project into a module of ours, or
- **read a documented file format** (Spine, DragonBones) with our own parser.

Anything that needs `pnpm install` is out by construction.

## Ranking, by usefulness for "prompt → anime"

| Rank | Capability | Why it matters most | Source (verified licence) |
| --- | --- | --- | --- |
| 1 | **Full-body rig with IK** | the single biggest visual gap: our arms and legs are jointed but stiff | animeStudio, OpenBone (both MIT) |
| 2 | **Character designs from a description** | stops three names becoming three pink clones | animeStudio (MIT) |
| 3 | **Facial rig + visemes** | mouth shapes tied to the actual words, not just loudness | OpenBone, animeStudio (MIT) |
| 4 | **Mesh deformation** | clothing and hair that bend instead of sliding | OpenBone (MIT) |
| 5 | **Bone-based animation clips** | walk/run cycles authored once and reused | Bone 2D, Randabones (MIT) |
| 6 | **Physics for hair and cloth** | secondary motion that makes a still frame feel alive | animeStudio (MIT) |
| 7 | **Pose from video** | "act it out on your phone" | MediaPipe (Apache-2.0) |
| 8 | **Clip joining without real-time capture** | a 3-minute story would export in seconds, not minutes | mp4-muxer / webm-muxer (MIT) |

## Phases

### Phase 1 — Rig and IK (recommended first)

- **Source:** animeStudio (MIT) for the bone/IK maths; OpenBone (MIT) as a
  second reading.
- **Integrate:** a `js/anime/rig-solver.js` with two-bone IK, joint limits and
  pose targets, replacing the fixed angle tables in `character-art.js`.
- **Files:** new `rig-solver.js`; edits to `character-art.js`, `pose-system.js`.
- **Licence:** MIT — add the original copyright to `THIRD_PARTY_NOTICES.md` and
  `LICENSES/`.
- **Dependencies:** none (pure maths).
- **Risk:** pose angles that look right in data but wrong on screen — we have
  been bitten by exactly this twice.
- **Tests:** IK reaches its target within 1 px; joint limits respected; same
  input, same output; every existing pose still renders.
- **Visual check:** six poses rendered and **looked at**, not pixel-counted.
- **Rollback:** the new solver sits behind a flag; deleting one file restores
  the current behaviour.

### Phase 2 — Designs from a description

- **Source:** animeStudio's "characters from a description" approach (MIT).
- **Integrate:** a `character-look` builder that reads age, build, clothing and
  hair words and fills the look record — so Jai, Veeru and Thakur stop being
  identical.
- **Files:** `character-look.js`, `character-design.js`, `story-parser.js`.
- **Tests:** the same description always yields the same look; two different
  descriptions differ in at least three fields; no field is invented when the
  story says nothing.
- **Rollback:** the builder is additive; an empty description gives today's
  defaults.

### Phase 3 — Facial rig and visemes

- **Source:** OpenBone's state-machine approach (MIT) for expression blending;
  animeStudio's lip-sync cues for visemes.
- **Files:** `expression-system.js`, `lipsync.js`, `character-art.js`.
- **Tests:** five visemes differ in mouth geometry; a blended expression is the
  weighted average of its two ends; silence closes the mouth.
- **Rollback:** keep the current loudness-based `mouthAt()` as the fallback when
  no viseme data exists.

### Phase 4 — Mesh deformation

- **Source:** OpenBone (MIT).
- **Integrate:** a small weighted-mesh deformer for the dhoti and hair only.
- **Risk:** the highest performance cost of any phase on a phone.
- **Tests:** deformation is deterministic; vertex count is bounded; frame time
  measured before and after.
- **Rollback:** flag per garment.

### Phase 5 — Animation clips

- **Source:** Bone 2D and Randabones (MIT) for the clip data model.
- **Files:** `animation-engine.js`, new `clips.js`.
- **Tests:** a clip plays identically forwards and backwards; clips loop without
  a jump; an unknown clip falls back to the idle pose.
- **Rollback:** clips are additive to the existing keyframes.

### Phase 6 — Physics for hair and cloth

- **Source:** animeStudio (MIT).
- **Risk:** must be a closed-form function of time, or export and preview will
  disagree. **No integration into a simulated state.**
- **Tests:** the same timestamp always gives the same shape.

### Phase 7 — Pose from video

- **Source:** MediaPipe Tasks Vision (Apache-2.0).
- **Risk:** a large optional download; must never load on first visit.
- **Rollback:** the feature is off unless the user opens it.

### Phase 8 — Clip joining

- **Source:** mp4-muxer / webm-muxer (MIT).
- **Benefit:** exports stop being real-time.
- **Risk:** a bundled dependency; measure the size before adopting.

## What is deliberately not planned

- **Diffusion or any AI image generation.** No model runs here, and the app says
  so. Only an optional provider the owner configures could ever change that.
- **Desktop applications as dependencies** (Blender, Krita, Synfig, Pencil2D,
  OpenToonz, Tahoma2D). They cannot run on GitHub Pages.
- **Replacing a working module** just because another project exists. The audio
  clock, the export recorder and the story parser stay.

## Recommended first phase

**Phase 1, rig and IK.** It is pure maths, needs no dependency, is the biggest
visible gap, and it can be tested without a browser — which is exactly the shape
of work that has gone well in this project so far.
