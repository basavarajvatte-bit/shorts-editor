// gradeStats.js - look at a frame as numbers. Pure: takes pixel data, no DOM.
// These numbers are what Claude reads, and what the auto grade works from.

// The bands the HSL tool uses, in degrees on the colour wheel.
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

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function round(value, places = 3) {
  const factor = Math.pow(10, places);
  return Math.round(value * factor) / factor;
}

// Hue in degrees, saturation 0..1 and luma 0..1 for one colour.
export function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const delta = max - min;

  let hue = 0;
  if (delta > 0) {
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
  }
  if (hue < 0) hue += 360;

  const saturation = max === 0 ? 0 : delta / max;
  return { hue, saturation, luma };
}

// The percentiles of a sorted list, 0..1.
function percentile(sorted, fraction) {
  if (!sorted.length) return 0;
  const index = clamp(Math.round(fraction * (sorted.length - 1)), 0, sorted.length - 1);
  return sorted[index];
}

// All the numbers for one frame.
// pixels: Uint8ClampedArray of RGBA, step: sample every Nth pixel.
export function frameStats(pixels, width, height, step = 3) {
  if (!pixels || !pixels.length) return null;

  const pixelCount = Math.floor(pixels.length / 4);
  const stride = Math.max(1, step);
  const lumas = [];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumLuma = 0;
  let sumSat = 0;
  let sumSatSq = 0;
  let count = 0;
  let skin = 0;
  let clippedBlack = 0;
  let clippedWhite = 0;
  const channelR = [];
  const channelG = [];
  const channelB = [];

  for (let i = 0; i < pixelCount; i += stride) {
    const offset = i * 4;
    const r = pixels[offset] / 255;
    const g = pixels[offset + 1] / 255;
    const b = pixels[offset + 2] / 255;

    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const { hue, saturation } = rgbToHsl(r, g, b);

    lumas.push(luma);
    channelR.push(r);
    channelG.push(g);
    channelB.push(b);

    sumR += r;
    sumG += g;
    sumB += b;
    sumLuma += luma;
    sumSat += saturation;
    sumSatSq += saturation * saturation;
    count++;

    if (luma < 0.02) clippedBlack++;
    if (luma > 0.98) clippedWhite++;

    // A rough skin test: orange-red hue, moderate saturation, not too dark.
    if (hue >= 0 && hue <= 50 && saturation > 0.15 && saturation < 0.75 && luma > 0.25 && luma < 0.92) {
      skin++;
    }
  }

  if (!count) return null;

  lumas.sort((a, b) => a - b);
  channelR.sort((a, b) => a - b);
  channelG.sort((a, b) => a - b);
  channelB.sort((a, b) => a - b);

  const meanLuma = sumLuma / count;
  const meanSat = sumSat / count;
  const satSpread = Math.sqrt(Math.max(0, sumSatSq / count - meanSat * meanSat));

  const p2 = percentile(lumas, 0.02);
  const p50 = percentile(lumas, 0.5);
  const p98 = percentile(lumas, 0.98);

  // Gray-world: a cast shows up as one channel being stronger than the others.
  const meanR = sumR / count;
  const meanG = sumG / count;
  const meanB = sumB / count;
  const average = (meanR + meanG + meanB) / 3 || 1;

  // temperature scale in the schema is -1 (cool) .. 1 (warm)
  const warmCool = clamp(((meanR - meanB) / average) * 1.2, -1, 1);
  // tint scale is -1 (green) .. 1 (magenta)
  const greenMagenta = clamp((((meanR + meanB) / 2 - meanG) / average) * 1.6, -1, 1);

  return {
    count,
    meanLuma: round(meanLuma),
    p2: round(p2),
    p50: round(p50),
    p98: round(p98),
    contrast: round(clamp((p98 - p2) / 0.9, 0, 2), 2),
    clippedBlack: round(clippedBlack / count, 4),
    clippedWhite: round(clippedWhite / count, 4),
    meanSaturation: round(meanSat),
    saturationSpread: round(satSpread),
    meanR: round(meanR),
    meanG: round(meanG),
    meanB: round(meanB),
    cast: { warmCool: round(warmCool, 2), greenMagenta: round(greenMagenta, 2) },
    skinShare: round(skin / count, 4),
  };
}

// Plain English, from the numbers.
export function diagnose(stats) {
  const list = [];
  if (!stats) return list;

  if (stats.meanLuma < 0.32) list.push('underexposed');
  if (stats.meanLuma > 0.68) list.push('overexposed');
  if (stats.clippedBlack > 0.06) list.push('crushed blacks');
  if (stats.clippedWhite > 0.04) list.push('blown highlights');
  if (stats.contrast < 0.55) list.push('flat/low contrast');
  if (stats.contrast > 1.35) list.push('very high contrast');
  if (stats.cast.warmCool > 0.12) list.push('too warm');
  if (stats.cast.warmCool < -0.12) list.push('too cool');
  if (stats.cast.greenMagenta < -0.1) list.push('green cast');
  if (stats.cast.greenMagenta > 0.12) list.push('magenta cast');
  if (stats.meanSaturation < 0.22) list.push('washed out');
  if (stats.meanSaturation > 0.55) list.push('oversaturated');
  if (!list.length) list.push('looks balanced');
  return list;
}

// Merge several frames into one set of numbers (scene averages).
export function mergeStats(list) {
  const frames = (list || []).filter(Boolean);
  if (!frames.length) return null;
  if (frames.length === 1) return frames[0];

  const total = frames.reduce((sum, item) => sum + item.count, 0) || 1;
  const weighted = (key) => frames.reduce((sum, item) => sum + (item[key] || 0) * item.count, 0) / total;

  return {
    count: total,
    meanLuma: round(weighted('meanLuma')),
    p2: round(weighted('p2')),
    p50: round(weighted('p50')),
    p98: round(weighted('p98')),
    contrast: round(weighted('contrast'), 2),
    clippedBlack: round(weighted('clippedBlack'), 4),
    clippedWhite: round(weighted('clippedWhite'), 4),
    meanSaturation: round(weighted('meanSaturation')),
    saturationSpread: round(weighted('saturationSpread')),
    meanR: round(weighted('meanR')),
    meanG: round(weighted('meanG')),
    meanB: round(weighted('meanB')),
    cast: {
      warmCool: round(weighted('cast') === 0 ? 0 : frames.reduce((sum, item) => sum + item.cast.warmCool * item.count, 0) / total, 2),
      greenMagenta: round(frames.reduce((sum, item) => sum + item.cast.greenMagenta * item.count, 0) / total, 2),
    },
    skinShare: round(weighted('skinShare'), 4),
  };
}

// The auto grade: numbers that move a frame toward a natural look.
export function autoGradeFrom(stats, strength = 0.7) {
  if (!stats) return { grade: {}, summary: '' };
  const amount = clamp(Number(strength), 0, 1);
  if (amount <= 0) return { grade: {}, summary: 'Nothing to change.' };

  const TARGET_LUMA = 0.45;
  const TARGET_P2 = 0.03;
  const TARGET_P98 = 0.95;
  const TARGET_SAT = 0.32;

  // Exposure in stops: how far the middle is from the target.
  let exposure = Math.log2(TARGET_LUMA / Math.max(0.02, stats.meanLuma));
  // Do not crush a frame that is already close.
  exposure = clamp(exposure, -1.5, 1.5);

  // Keep the blacks and whites inside the frame.
  if (stats.p2 > TARGET_P2 && stats.meanLuma < TARGET_LUMA) exposure = Math.min(exposure, 1.2);
  if (stats.p98 < TARGET_P98 && stats.meanLuma > TARGET_LUMA) exposure = Math.max(exposure, -1.2);

  // Contrast: a flat frame gets more, a very contrasty one gets less.
  let contrast = 0;
  if (stats.contrast < 0.8) contrast = clamp((0.9 - stats.contrast) * 0.6, 0, 0.3);
  if (stats.contrast > 1.2) contrast = clamp((1.2 - stats.contrast) * 0.4, -0.25, 0);

  // White balance: take the cast out.
  let temperature = clamp(-stats.cast.warmCool, -0.4, 0.4);
  let tint = clamp(-stats.cast.greenMagenta, -0.3, 0.3);

  // Saturation: bring it near a natural level, but be gentle with skin.
  let saturation = clamp((TARGET_SAT - stats.meanSaturation) * 0.8, -0.25, 0.25);
  if (stats.skinShare > 0.18) {
    // A lot of skin in frame: do not push colour or warmth as hard.
    saturation *= 0.5;
    temperature *= 0.7;
    tint *= 0.7;
  }

  const grade = {
    exposure: round(exposure * amount, 2),
    contrast: round(contrast * amount, 2),
    temperature: round(temperature * amount, 2),
    tint: round(tint * amount, 2),
    saturation: round(saturation * amount, 2),
  };

  return { grade, summary: describeAuto(grade) };
}

// What the auto grade did, in words a person can check.
export function describeAuto(grade) {
  const parts = [];
  if (Math.abs(grade.exposure || 0) >= 0.1) {
    parts.push((grade.exposure > 0 ? 'Brightened by ' : 'Darkened by ')
      + Math.abs(grade.exposure).toFixed(1) + ' stops');
  }
  if (Math.abs(grade.contrast || 0) >= 0.05) {
    parts.push((grade.contrast > 0 ? 'added' : 'reduced') + ' contrast');
  }
  if (Math.abs(grade.temperature || 0) >= 0.05) {
    parts.push(grade.temperature > 0 ? 'warmed it slightly' : 'cooled it slightly');
  }
  if (Math.abs(grade.tint || 0) >= 0.05) {
    parts.push(grade.tint > 0 ? 'took out some green' : 'took out some magenta');
  }
  if (Math.abs(grade.saturation || 0) >= 0.05) {
    parts.push(grade.saturation > 0 ? 'added colour' : 'toned the colour down');
  }
  if (!parts.length) return 'No change was needed.';
  return parts.join(', ') + '.';
}

// Match one clip to another: compare the two sets of numbers and write a grade.
export function matchGrade(fromStats, toStats, strength = 1) {
  if (!fromStats || !toStats) return { grade: {}, summary: '' };
  const amount = clamp(Number(strength), 0, 1);

  // Brightness: the ratio of the means, as stops.
  const exposure = clamp(Math.log2(Math.max(0.02, toStats.meanLuma) / Math.max(0.02, fromStats.meanLuma)), -1.5, 1.5);

  // Colour balance: per channel, how much stronger the target is.
  const gainR = clamp(toStats.meanR / Math.max(0.02, fromStats.meanR), 0.6, 1.6);
  const gainB = clamp(toStats.meanB / Math.max(0.02, fromStats.meanB), 0.6, 1.6);
  const temperature = clamp((gainR - gainB) * 0.5, -0.4, 0.4);

  const targetGreenVsOthers = toStats.meanG - (toStats.meanR + toStats.meanB) / 2;
  const sourceGreenVsOthers = fromStats.meanG - (fromStats.meanR + fromStats.meanB) / 2;
  const tint = clamp((targetGreenVsOthers - sourceGreenVsOthers) * -1.6, -0.3, 0.3);

  const contrast = clamp((toStats.contrast - fromStats.contrast) * 0.4, -0.3, 0.3);
  const saturation = clamp((toStats.meanSaturation - fromStats.meanSaturation) * 0.7, -0.3, 0.3);

  const grade = {
    exposure: round(exposure * amount, 2),
    temperature: round(temperature * amount, 2),
    tint: round(tint * amount, 2),
    contrast: round(contrast * amount, 2),
    saturation: round(saturation * amount, 2),
  };

  return { grade, summary: 'Matched the other clip: ' + describeAuto(grade).toLowerCase() };
}

// How far apart two frames look, for the tests and for "did it get better?".
export function colourDistance(a, b) {
  if (!a || !b) return null;
  const luma = Math.abs(a.meanLuma - b.meanLuma);
  const r = Math.abs(a.meanR - b.meanR);
  const g = Math.abs(a.meanG - b.meanG);
  const bl = Math.abs(a.meanB - b.meanB);
  const sat = Math.abs(a.meanSaturation - b.meanSaturation);
  return round(luma * 2 + r + g + bl + sat, 4);
}
