// grades.js - colour work as data and maths. Pure: no canvas, no DOM.
//
// The processing order is fixed by the brief (5.6):
// exposure -> temperature/tint -> brightness/contrast -> highlights/shadows/
// whites/blacks -> lift/midtones/gain -> gamma -> curves -> saturation/
// vibrance/hue -> splitTone -> look -> lut -> fade -> sharpen
// (then effects, then vignette, grain, letterbox - those live in grade2d.js).

export const NEUTRAL_GRADE = {
  exposure: 0, brightness: 0, contrast: 0, saturation: 0, vibrance: 0,
  temperature: 0, tint: 0, hue: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0,
  gamma: 1, fade: 0, sharpen: 0,
};

// The 18 looks (5.7). Each is a plain recipe of grade fields. Tuned so that
// strength 1 is clearly visible and strength 0.5 is subtle.
import { applyLut } from './lut.js';

// The eight colour bands, in degrees. Shared by both render paths.
export const HSL_BANDS = [
  { name: 'red', centre: 0 },
  { name: 'orange', centre: 30 },
  { name: 'yellow', centre: 60 },
  { name: 'green', centre: 120 },
  { name: 'aqua', centre: 180 },
  { name: 'blue', centre: 240 },
  { name: 'purple', centre: 280 },
  { name: 'magenta', centre: 320 },
];

// How much a hue belongs to a band: 1 at the centre, 0 half way to the next.
export function bandWeight(hue, centre) {
  let distance = Math.abs(((hue - centre + 540) % 360) - 180);
  distance = 180 - distance; // 0 at the centre, 180 at the opposite colour
  const reach = 45;          // smooth falloff, no banding
  if (distance >= reach) return 0;
  const t = 1 - distance / reach;
  return t * t * (3 - 2 * t);
}

// The HSL change for one hue: how much to turn it, colour it and lighten it.
export function hslShift(hue, hsl) {
  if (!hsl) return { hue: 0, sat: 0, lum: 0 };
  let turn = 0;
  let sat = 0;
  let lum = 0;
  let total = 0;
  for (const band of HSL_BANDS) {
    const change = hsl[band.name];
    if (!change) continue;
    const weight = bandWeight(hue, band.centre);
    if (!weight) continue;
    turn += (change.hue || 0) * weight;
    sat += (change.sat || 0) * weight;
    lum += (change.lum || 0) * weight;
    total += weight;
  }
  if (!total) return { hue: 0, sat: 0, lum: 0 };
  return { hue: turn / total, sat: sat / total, lum: lum / total };
}

// Is this a skin hue? Used by skinProtect and by the analysis.
export function isSkinHue(hue, saturation, luma) {
  return hue >= 0 && hue <= 50 && saturation > 0.15 && saturation < 0.75 && luma > 0.25 && luma < 0.92;
}

export const LOOK_RECIPES = {
  natural_boost: { contrast: 0.1, saturation: 0.08, vibrance: 0.14, shadows: 0.04 },
  vivid_pop: { contrast: 0.18, saturation: 0.22, vibrance: 0.2, brightness: 0.02 },
  matte_fade: { fade: 0.26, contrast: -0.12, saturation: -0.08, shadows: 0.1 },
  cinematic_teal_orange: { temperature: 0.16, tint: -0.04, contrast: 0.13, saturation: 0.04, shadows: -0.04, splitTone: { shadows: '#0a3d62', highlights: '#ff9f43', balance: 0.1, strength: 0.38 } },
  warm_golden_hour: { temperature: 0.24, brightness: 0.04, saturation: 0.1, highlights: 0.07 },
  cool_blue_night: { temperature: -0.24, tint: -0.03, brightness: -0.05, shadows: -0.08, contrast: 0.07 },
  vintage_film: { fade: 0.18, saturation: -0.16, temperature: 0.1, contrast: -0.06, splitTone: { shadows: '#4a3b2a', highlights: '#f2e6c9', balance: 0, strength: 0.26 } },
  bleach_bypass: { contrast: 0.26, saturation: -0.34, brightness: 0.04, highlights: 0.08 },
  noir_bw: { saturation: -1, contrast: 0.16, shadows: -0.04 },
  high_contrast_bw: { saturation: -1, contrast: 0.3, brightness: 0.02 },
  pastel_dream: { fade: 0.24, saturation: -0.12, brightness: 0.06, temperature: 0.08, contrast: -0.14 },
  cyberpunk_neon: { saturation: 0.24, contrast: 0.16, splitTone: { shadows: '#00e5ff', highlights: '#ff2d95', balance: 0.15, strength: 0.48 }, tint: 0.08 },
  old_sepia: { saturation: -0.5, temperature: 0.26, tint: 0.06, fade: 0.12, contrast: -0.04 },
  moody_green: { tint: -0.16, saturation: -0.1, brightness: -0.04, contrast: 0.08, shadows: -0.06 },
  drama_hdr: { contrast: 0.24, shadows: 0.16, highlights: -0.12, sharpen: 0.3, saturation: 0.06 },
  sunset_pink: { temperature: 0.16, tint: 0.12, highlights: 0.08, saturation: 0.12, fade: 0.08 },
  clean_bright: { brightness: 0.08, contrast: 0.07, saturation: 0.04, shadows: 0.05 },
  soft_glow: { brightness: 0.05, contrast: -0.08, fade: 0.1, highlights: 0.1, saturation: 0.03 },
};

export const LOOK_NAMES = Object.keys(LOOK_RECIPES);

// Mix two numbers, where strength 0 is the first value.
function mix(a, b, strength) {
  return a + (b - a) * strength;
}

// A look at a strength, as a plain grade object.
export function lookGrade(name, strength = 1) {
  const recipe = LOOK_RECIPES[name];
  if (!recipe) return {};
  const amount = Math.max(0, Math.min(1, strength));
  const out = {};
  for (const [key, value] of Object.entries(recipe)) {
    if (typeof value === 'number') out[key] = mix(0, value, amount);
    else if (key === 'splitTone') out.splitTone = { ...value, strength: (value.strength || 0) * amount };
  }
  return out;
}

// Fills in every field so later maths never sees undefined.
export function normaliseGrade(grade) {
  const source = grade || {};
  const result = { ...NEUTRAL_GRADE };
  for (const key of Object.keys(NEUTRAL_GRADE)) {
    if (typeof source[key] === 'number' && Number.isFinite(source[key])) result[key] = source[key];
  }
  if (source.vignette && typeof source.vignette === 'object') {
    result.vignette = {
      amount: Number(source.vignette.amount) || 0,
      size: source.vignette.size === undefined ? 0.5 : Number(source.vignette.size),
      softness: source.vignette.softness === undefined ? 0.5 : Number(source.vignette.softness),
    };
  }
  if (source.grain && typeof source.grain === 'object') {
    result.grain = { amount: Number(source.grain.amount) || 0, size: Number(source.grain.size) || 1 };
  }
  if (source.letterbox && typeof source.letterbox === 'object') {
    result.letterbox = {
      ratio: Number(source.letterbox.ratio) || 1.78,
      color: source.letterbox.color || '#000000',
    };
  }
  if (source.splitTone && typeof source.splitTone === 'object') result.splitTone = { ...source.splitTone };
  if (source.curves && typeof source.curves === 'object') result.curves = source.curves;
  if (source.hsl && typeof source.hsl === 'object') result.hsl = source.hsl;
  if (source.lut) result.lut = source.lut;
  if (source.lutData) result.lutData = source.lutData;
  if (typeof source.skinProtect === 'number') result.skinProtect = source.skinProtect;
  if (source.lift) result.lift = source.lift;
  if (source.midtones) result.midtones = source.midtones;
  if (source.gain) result.gain = source.gain;
  return result;
}

// A grade and a look, combined: the look is added on top of the user's grade.
export function combineGrades(grade, look) {
  const base = normaliseGrade(grade);
  if (!look || !look.name || !look.strength) return base;
  const fromLook = lookGrade(look.name, look.strength);
  const result = { ...base };
  for (const [key, value] of Object.entries(fromLook)) {
    if (typeof value === 'number') {
      const neutral = NEUTRAL_GRADE[key] === undefined ? 0 : NEUTRAL_GRADE[key];
      result[key] = (result[key] === undefined ? neutral : result[key]) + value;
    } else if (key === 'splitTone') {
      result.splitTone = { ...(base.splitTone || {}), ...value };
    }
  }
  return result;
}

// Smooth monotone curve through the given points (0..1 in, 0..1 out).
export function curveValue(points, x) {
  const list = (Array.isArray(points) ? points : [])
    .filter((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .sort((a, b) => a[0] - b[0]);
  if (list.length < 2) return x;
  if (x <= list[0][0]) return list[0][1];
  const last = list[list.length - 1];
  if (x >= last[0]) return last[1];

  for (let i = 1; i < list.length; i++) {
    const right = list[i];
    if (x <= right[0]) {
      const left = list[i - 1];
      const span = right[0] - left[0];
      if (span <= 0) return right[1];
      const t = (x - left[0]) / span;
      // Smooth step, so the curve has no corners.
      const smooth = t * t * (3 - 2 * t);
      return left[1] + (right[1] - left[1]) * smooth;
    }
  }
  return last[1];
}

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

// The grade for one channel value, in the documented order.
// channel: 0 red, 1 green, 2 blue.
export function gradeChannel(value, channel, grade) {
  const g = grade;
  let v = clamp01(value);

  // exposure (stops)
  v = v * Math.pow(2, g.exposure);

  // temperature and tint
  const temp = g.temperature;
  const tint = g.tint;
  const channelTemp = channel === 0 ? temp * 0.12 : channel === 2 ? -temp * 0.12 : 0;
  const channelTint = channel === 1 ? -tint * 0.1 : tint * 0.05;
  v = v + channelTemp + channelTint;

  // brightness and contrast
  v = v + g.brightness;
  v = (v - 0.5) * (1 + g.contrast) + 0.5;

  // highlights, shadows, whites, blacks
  const highlightWeight = clamp01((v - 0.5) * 2);
  const shadowWeight = clamp01((0.5 - v) * 2);
  v = v + g.highlights * highlightWeight * 0.5 - g.shadows * shadowWeight * 0.5;
  v = v + g.whites * highlightWeight * 0.3;
  v = v + g.blacks * shadowWeight * 0.3;

  // lift, midtones, gain (colour wheels)
  const lift = g.lift && Number.isFinite(g.lift[['r', 'g', 'b'][channel]]) ? g.lift[['r', 'g', 'b'][channel]] : 0;
  const mid = g.midtones && Number.isFinite(g.midtones[['r', 'g', 'b'][channel]]) ? g.midtones[['r', 'g', 'b'][channel]] : 0;
  const gain = g.gain && Number.isFinite(g.gain[['r', 'g', 'b'][channel]]) ? g.gain[['r', 'g', 'b'][channel]] : 0;
  v = v + lift * 0.1 + mid * 0.1 * (1 - Math.abs(v - 0.5) * 2) + gain * 0.1 * v;

  // gamma
  v = Math.pow(clamp01(v), 1 / (g.gamma || 1));

  // curves
  if (g.curves) {
    const master = g.curves.master;
    const single = g.curves[['r', 'g', 'b'][channel]];
    if (Array.isArray(master) && master.length >= 2) v = curveValue(master, clamp01(v));
    if (Array.isArray(single) && single.length >= 2) v = curveValue(single, clamp01(v));
  }

  return clamp01(v);
}

// Saturation, vibrance, hue and split tone need all three channels together.
export function gradePixel(r, g, b, grade) {
  const lr = gradeChannel(r, 0, grade);
  const lg = gradeChannel(g, 1, grade);
  const lb = gradeChannel(b, 2, grade);

  let grey = lr * 0.2126 + lg * 0.7152 + lb * 0.0722;
  let outR = lr;
  let outG = lg;
  let outB = lb;

  // saturation
  const sat = 1 + grade.saturation;
  outR = grey + (outR - grey) * sat;
  outG = grey + (outG - grey) * sat;
  outB = grey + (outB - grey) * sat;

  // vibrance: less effect on already strong colours
  if (grade.vibrance) {
    const max = Math.max(outR, outG, outB);
    const min = Math.min(outR, outG, outB);
    const strength = 1 - (max - min);
    const factor = 1 + grade.vibrance * strength;
    grey = outR * 0.2126 + outG * 0.7152 + outB * 0.0722;
    outR = grey + (outR - grey) * factor;
    outG = grey + (outG - grey) * factor;
    outB = grey + (outB - grey) * factor;
  }

  // hue rotation
  if (grade.hue) {
    const angle = (grade.hue * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const nr = outR * (0.213 + cos * 0.787 - sin * 0.213)
      + outG * (0.715 - cos * 0.715 - sin * 0.715)
      + outB * (0.072 - cos * 0.072 + sin * 0.928);
    const ng = outR * (0.213 - cos * 0.213 + sin * 0.143)
      + outG * (0.715 + cos * 0.285 + sin * 0.140)
      + outB * (0.072 - cos * 0.072 - sin * 0.283);
    const nb = outR * (0.213 - cos * 0.213 - sin * 0.787)
      + outG * (0.715 - cos * 0.715 + sin * 0.715)
      + outB * (0.072 + cos * 0.928 + sin * 0.072);
    outR = nr;
    outG = ng;
    outB = nb;
  }

  // HSL bands: change one colour family only.
  if (grade.hsl) {
    const hslInfo = rgbToHueSat(outR, outG, outB);
    const shift = hslShift(hslInfo.hue, grade.hsl);
    if (shift.hue || shift.sat || shift.lum) {
      const protect = grade.skinProtect ? (isSkinHue(hslInfo.hue, hslInfo.saturation, hslInfo.luma) ? 1 - grade.skinProtect : 1) : 1;
      if (protect > 0) {
        const turn = (shift.hue * 30 * protect * Math.PI) / 180;
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        const nr = outR * (0.213 + cos * 0.787 - sin * 0.213)
          + outG * (0.715 - cos * 0.715 - sin * 0.715)
          + outB * (0.072 - cos * 0.072 + sin * 0.928);
        const ng = outR * (0.213 - cos * 0.213 + sin * 0.143)
          + outG * (0.715 + cos * 0.285 + sin * 0.140)
          + outB * (0.072 - cos * 0.072 - sin * 0.283);
        const nb = outR * (0.213 - cos * 0.213 - sin * 0.787)
          + outG * (0.715 - cos * 0.715 + sin * 0.715)
          + outB * (0.072 + cos * 0.928 + sin * 0.072);
        outR = nr;
        outG = ng;
        outB = nb;

        const grey2 = outR * 0.2126 + outG * 0.7152 + outB * 0.0722;
        const satFactor = 1 + shift.sat * protect;
        outR = grey2 + (outR - grey2) * satFactor;
        outG = grey2 + (outG - grey2) * satFactor;
        outB = grey2 + (outB - grey2) * satFactor;

        const lift = shift.lum * protect * 0.35;
        outR += lift;
        outG += lift;
        outB += lift;
      }
    }
  }

  // an imported colour table
  if (grade.lutData && grade.lut) {
    const strength = grade.lut.strength === undefined ? 1 : grade.lut.strength;
    const mapped = applyLut(clamp01(outR), clamp01(outG), clamp01(outB), grade.lutData, strength);
    outR = mapped[0];
    outG = mapped[1];
    outB = mapped[2];
  }

  // split tone: tint the shadows and the highlights differently
  if (grade.splitTone && grade.splitTone.strength) {
    const shadowColor = hexToRgb(grade.splitTone.shadows || '#000000');
    const highlightColor = hexToRgb(grade.splitTone.highlights || '#ffffff');
    const amount = Math.max(0, Math.min(1, grade.splitTone.strength));
    const balance = Number(grade.splitTone.balance) || 0;
    const luma = outR * 0.2126 + outG * 0.7152 + outB * 0.0722;
    const shadowWeight = clamp01(1 - luma * 2 + balance);
    const highlightWeight = clamp01(luma * 2 - balance);
    outR += ((shadowColor.r - 0.5) * shadowWeight + (highlightColor.r - 0.5) * highlightWeight) * amount * 0.35;
    outG += ((shadowColor.g - 0.5) * shadowWeight + (highlightColor.g - 0.5) * highlightWeight) * amount * 0.35;
    outB += ((shadowColor.b - 0.5) * shadowWeight + (highlightColor.b - 0.5) * highlightWeight) * amount * 0.35;
  }

  // fade: lift the blacks
  if (grade.fade) {
    const amount = grade.fade;
    outR = outR * (1 - amount) + amount * 0.22;
    outG = outG * (1 - amount) + amount * 0.22;
    outB = outB * (1 - amount) + amount * 0.22;
  }

  return [clamp01(outR), clamp01(outG), clamp01(outB)];
}

// Hue and saturation from linear-ish 0..1 channels.
export function rgbToHueSat(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  if (delta > 0) {
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
  }
  if (hue < 0) hue += 360;
  const saturation = max === 0 ? 0 : delta / max;
  return { hue, saturation, luma: 0.2126 * r + 0.7152 * g + 0.0722 * b };
}

export function hexToRgb(hex) {
  const text = String(hex || '#000000').replace('#', '');
  const full = text.length === 3 ? text.split('').map((c) => c + c).join('') : text.slice(0, 6);
  const value = parseInt(full, 16);
  if (!Number.isFinite(value)) return { r: 0, g: 0, b: 0 };
  return {
    r: ((value >> 16) & 255) / 255,
    g: ((value >> 8) & 255) / 255,
    b: (value & 255) / 255,
  };
}

// Is this grade the neutral one (nothing to do)?
export function isNeutral(grade) {
  const g = normaliseGrade(grade);
  for (const key of Object.keys(NEUTRAL_GRADE)) {
    if (key === 'gamma') {
      if (Math.abs(g.gamma - 1) > 1e-6) return false;
    } else if (Math.abs(g[key] || 0) > 1e-6) return false;
  }
  if (g.curves) return false;
  if (g.lut && g.lutData) return false;
  if (g.lift || g.midtones || g.gain) return false;
  if (g.splitTone && Math.abs(g.splitTone.strength || 0) > 1e-6) return false;
  if (g.hsl) {
    for (const band of Object.values(g.hsl)) {
      if (!band) continue;
      if (Math.abs(band.hue || 0) > 1e-6 || Math.abs(band.sat || 0) > 1e-6 || Math.abs(band.lum || 0) > 1e-6) return false;
    }
  }
  return true;
}
