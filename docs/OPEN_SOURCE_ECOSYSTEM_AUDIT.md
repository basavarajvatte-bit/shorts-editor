# Open-source ecosystem audit (A2.8.0)

An inventory of open-source projects that could improve this app, with licences
checked against the repositories themselves. **Only what was actually inspected
is listed.** Nothing here is copied into the application.

## What was inspected, and how

- Licence text read on the project's own repository (`LICENSE` file or README).
- Feature lists read from the repository README, not from marketing pages.
- **Not inspected this turn:** the source trees of the desktop applications
  (Blender, Krita, Synfig, Pencil2D, OpenToonz, Tahoma2D). Their licences are
  marked as *reported*, not verified, and they are category C or D regardless,
  because none of them can run inside GitHub Pages.

## The categories

- **A — direct integration:** permissive licence, runs in a browser, fits the
  static-hosting architecture.
- **B — adaptation:** the algorithms or file formats are useful, the code is not
  usable as a library.
- **C — reference only:** useful architecture or art pipeline, cannot run here.
- **D — reject:** licence or platform makes it unsuitable.

## Inventory

| Project | Source | Licence (verified) | Language | Runs in browser | Category |
| --- | --- | --- | --- | --- | --- |
| animeStudio | github.com/denerFernandes/animeStudio | **MIT** (LICENSE read) | TypeScript, pnpm | Yes, but needs a build step | **A/B** |
| OpenBone | github.com/UXCentury/open-bone | **MIT** (README + openbone.io) | TypeScript + native runtimes | Yes (web player) | **A/B** |
| Bone 2D | github.com/iamgatz/Bone-2D | **MIT** for code; **name and logo reserved** (TRADEMARK.md) | JavaScript | Yes | **A/B** |
| Randabones | github.com/kyradais/randabones | **MIT** | JavaScript, no deps | Yes | **A/B** |
| IceBones | github.com/jwp72/icebones | *not verified* | *not inspected* | unknown | **?** |
| Rigby2D | rigby2d.com | *not verified — the site is not a source repository* | unknown | unknown | **?** |
| OpenToonz | github.com/opentoonz/opentoonz | **BSD 3-Clause** (LICENSE read, A2.0) | C++ desktop | No | **C** |
| Tahoma2D | github.com/tahoma2d/tahoma2d | **Modified BSD** (LICENSE read, A2.0) | C++ desktop | No | **C** |
| AnimateDiff | github.com/guoyww/AnimateDiff | **Apache-2.0** code; **model weights have their own terms** | Python + GPU | No | **C** (optional provider only) |
| Blender | github.com/blender/blender | *reported GPL-2.0-or-later, not verified this turn* | C/C++ desktop | No | **D** (GPL, desktop) |
| Krita | github.com/KDE/krita | *reported GPL-3.0, not verified this turn* | C++ desktop | No | **D** |
| Synfig | github.com/synfig/synfig | *reported GPL-2.0+, not verified this turn* | C++ desktop | No | **D** |
| Pencil2D | github.com/pencil2d/pencil | *reported GPL-2.0, not verified this turn* | C++ desktop | No | **D** |

## The finding that matters most

**animeStudio (MIT) is aimed at almost exactly our problem**: "characters from a
description, rigs with IK and physics, scenes written as JSON, rendered to SVG
and video". It is MIT, so its code may be reused with attribution. It is built
with pnpm and TypeScript, so it **cannot be dropped into this repository as-is**
— this project is deliberately "no bundler, no npm, no build step". Any reuse
must be a **hand-adapted algorithm**, not a dependency.

The same is true of OpenBone, Bone 2D and Randabones: all MIT, all browser-based
skeletal editors, all built with toolchains we do not use. Their **file formats
and rig maths** are the useful part.

## What we can legally integrate

1. **Rig and IK maths** from animeStudio or OpenBone, re-written in our own
   modules (MIT allows this with attribution in `THIRD_PARTY_NOTICES.md`).
2. **Spine 4.3 / DragonBones import** as a *format reference* from Bone 2D —
   the format is documented publicly; the code is MIT with reserved branding.
3. **mp4-muxer / webm-muxer (MIT)**, which OpenBone lists, as a future way to
   join clips without real-time recording — but that is a bundled dependency and
   needs its size measured first.
4. **MediaPipe Tasks Vision (Apache-2.0)** for pose estimation, if we ever add
   "animate from a video". It is a large download and would have to be optional.

## What cannot be integrated

- **Blender, Krita, Synfig, Pencil2D, OpenToonz, Tahoma2D** — desktop C++
  applications, and GPL for the first four. They stay reference material.
- **AnimateDiff or any diffusion model** — needs a GPU and Python; only reachable
  as an optional external provider the owner runs, never bundled.
- **Any model weights** — a separate licence from code, never committed here.

## Honest limits of this audit

- The list is **not** exhaustive; it covers the projects named in the brief plus
  what their READMEs pointed to.
- **IceBones and Rigby2D were not inspected** — no verified licence.
- The four GPL desktop applications are marked *reported* because their licence
  files were not opened this turn.
- No performance measurements were taken, because nothing was installed.
