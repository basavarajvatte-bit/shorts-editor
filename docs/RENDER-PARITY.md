# Render parity: the reference formulas

The WebGL2 path and the 2D fallback must produce the same picture. This file is
the contract: one formula per parameter, implemented the same way in
`js/ai/glRender.js` (shader) and `js/ai/grade2d.js` (JavaScript).

`uv` is the position in the picture, 0..1 across and down. `c` is the colour,
0..1 per channel. `amount`, `size`, `softness` are the script values.

## The order

Both paths do exactly this, in this order:

1. **Tone and look** — everything from exposure to curves, saturation,
   vibrance, hue, split tone, look, fade and sharpen.
2. **The effects**, in the order the script lists them. Each effect is done by
   whichever engine can do it: the per-pixel ones on WebGL2, the ones that move
   pixels around in the 2D pass.
3. **The finishing steps** — vignette, grain, letterbox — **last**, always.
   The bars therefore stay clean and a glow never bleeds into them.

This order was the bug found in Stage 2d: the shader used to draw the vignette
in the same pass as the tone, which put it *before* a bloom or a blur added
afterwards in the 2D pass. The shader now has two passes (tone, finishing) and
the finishing pass always runs after every effect.

## Vignette

```
p     = (uv - 0.5) * 2          // centre 0, edge of the frame ±1
r     = length(p)               // 0 at the centre, 1.414 at a corner
r0    = size                    // where darkening starts (default 0.5)
r1    = r0 + max(0.05, softness)
t     = clamp((r - r0) / (r1 - r0), 0, 1)
c     = c * (1 - amount * t)
```

* `amount` 0..1: 0 is off, 1 is fully black at the corners.
* The falloff is **linear** between `r0` and `r1` (no smoothstep), so a canvas
  radial gradient and the shader agree exactly.
* The distance is measured in the **picture's own space**, so the shape is an
  ellipse on a non-square canvas. The 2D path draws the gradient with the
  context scaled by `width/2, height/2`, which produces exactly that ellipse.
* Multiplying by `(1 - a)` is the same as drawing black at alpha `a`, so both
  paths darken by the same amount.

## Grain

```
cell  = floor(pixel / (2 * size))     // square cells, 2 * size pixels wide
row   = floor(time * 60)              // changes 60 times a second
n     = fract(sin(cell.x * 127.1 + cell.y * 311.7 + row * 0.618) * 43758.5453)
c     = c + (n - 0.5) * amount * 0.5
```

* The noise is **centred on zero**: `n - 0.5` is in -0.5..0.5, so grain makes
  the picture neither brighter nor darker. At `amount` 1 the offset is at most
  ±0.25 (about ±64 of 255).
* `size` 0.5..3 sets the cell size; 1 means 2x2 pixel cells.
* The seed comes from the timeline time, so a paused frame is stable.
* `sin()` is not bit-identical between a GPU and JavaScript, so individual
  pixels can differ. What must match is the **mean brightness and the spread**;
  the parity test checks those for grain.

## Sharpen

```
b = (4 * c + c_left + c_right + c_up + c_down) / 8     // a light blur
c = c + (c - b) * amount * 2
```

* Five taps, one pixel away, at the edges of the frame the nearest pixel is
  reused. `amount` 0..1.

## The colour bands (HSL)

Eight bands, each with `hue`, `sat` and `lum`. For a pixel's hue:

```
weight  = smoothstep falloff, 1 at the band centre, 0 at 45 degrees away
turn    = sum(band.hue * weight) / sum(weight)        // -1..1
sat     = sum(band.sat * weight) / sum(weight)
lum     = sum(band.lum * weight) / sum(weight)
angle   = turn * 30 degrees
colour  = rotate(colour, angle) -> mix(grey, colour, 1 + sat) -> add lum * 0.35
```

`skinProtect` (0..1) scales `turn`, `sat` and `lum` down for skin hues
(`isSkinHue` in `grades.js`: hue 0-50, saturation 0.15-0.75, luma 0.25-0.92).
Both paths run this **after hue and before split tone**.

**Current limit:** the shader version exists, but one test case (two bands at
once) is 5.5 of 255 away from the 2D result, so a grade that uses the bands
runs on the **2D path** in both the preview and the export. That keeps the two
pictures identical at the cost of speed. The single-band cases already match
(0.05 to 0.07).

## Imported colour tables (LUT)

A `.cube` file is read by `js/ai/lut.js` (size 17 to 65, 0 to 1 domain, at
most 3 MB) and applied with trilinear interpolation, blended with the original
by `strength`. **The shader has no 3D texture for it yet**, so a grade with a
LUT runs on the 2D path in both preview and export — the same picture, slower.

## Everything else

The tone part of the grade (exposure, temperature, tint, brightness, contrast,
highlights, shadows, whites, blacks, lift, midtones, gain, gamma, curves) is
computed once by `gradeChannel()` in `js/ai/grades.js` and turned into three
256-entry tables by `buildLuts()`. **Both paths read those same tables**, so
they cannot drift apart.

Saturation, vibrance, hue, split tone and fade are written twice (shader and
JavaScript) and are covered by the per-feature parity test.

The per-pixel effects (pixelate, rgbSplit, scanlines, posterize, duotone,
invert) are also written twice and covered by the same test. The effects that
move pixels around (blur, zoomBlur, mirror, bloom, vhs, glitch, shake) only run
in the 2D pass, on top of the WebGL2 result, so there is nothing to compare.

## The test

`test27.js` renders a fixed gradient through both paths, one parameter at a
time, and compares:

* every other parameter: mean absolute channel difference over the frame,
  tolerance 4 of 255;
* grain: difference of mean brightness under 2, and of standard deviation
  under 3 (per-pixel noise cannot match across a GPU boundary);
* one combined case with many parameters at once: tolerance 6.
