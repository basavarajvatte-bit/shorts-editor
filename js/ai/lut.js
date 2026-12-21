// lut.js - read a .cube colour lookup table and use it. Pure: no DOM.
// Limits from the brief: at most 3 MB, size 17 to 65.

export const MAX_LUT_BYTES = 3 * 1024 * 1024;
export const MIN_LUT_SIZE = 17;
export const MAX_LUT_SIZE = 65;

// Reads the text of a .cube file.
// Returns { ok, lut, error } where lut is { size, data } and data is a flat
// list of r, g, b for every entry, in the order the file gives them.
export function parseCube(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, error: 'The file is empty.' };
  }
  if (text.length > MAX_LUT_BYTES) {
    return { ok: false, error: 'This LUT file is too big. The limit is 3 MB.' };
  }

  let size = 0;
  const values = [];
  const lines = text.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    const upper = line.toUpperCase();
    if (upper.startsWith('TITLE')) continue;
    if (upper.startsWith('DOMAIN_MIN') || upper.startsWith('DOMAIN_MAX')) {
      // Only the usual 0..1 domain is supported; anything else is refused
      // rather than silently misapplied.
      const parts = line.split(/\s+/).slice(1).map(Number);
      const wanted = upper.startsWith('DOMAIN_MIN') ? 0 : 1;
      if (parts.length !== 3 || parts.some((value) => Math.abs(value - wanted) > 1e-6)) {
        return { ok: false, error: 'Only LUTs that run from 0 to 1 are supported.' };
      }
      continue;
    }
    if (upper.startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/\s+/);
      const value = Number(parts[1]);
      if (!Number.isFinite(value)) return { ok: false, error: 'The LUT size is not a number.' };
      if (value < MIN_LUT_SIZE || value > MAX_LUT_SIZE) {
        return { ok: false, error: 'A LUT size must be between ' + MIN_LUT_SIZE + ' and ' + MAX_LUT_SIZE + '.' };
      }
      size = Math.round(value);
      continue;
    }
    if (upper.startsWith('LUT_1D_SIZE')) {
      return { ok: false, error: 'One-dimensional LUTs are not supported. Use a 3D LUT.' };
    }

    const parts = line.split(/\s+/);
    if (parts.length !== 3) {
      return { ok: false, error: 'Line "' + line.slice(0, 24) + '" is not three numbers.' };
    }
    for (const part of parts) {
      const value = Number(part);
      if (!Number.isFinite(value)) return { ok: false, error: 'Line "' + line.slice(0, 24) + '" is not three numbers.' };
      values.push(value);
    }
  }

  if (!size) return { ok: false, error: 'The file does not say LUT_3D_SIZE.' };
  const expected = size * size * size * 3;
  if (values.length !== expected) {
    return { ok: false, error: 'The file has ' + Math.round(values.length / 3) + ' colours but needs ' + (size * size * size) + '.' };
  }

  return { ok: true, lut: { size, data: values } };
}

// A LUT that changes nothing, for the tests and for checking a file.
export function identityCube(size = 17) {
  const lines = ['TITLE "identity"', 'LUT_3D_SIZE ' + size];
  // .cube files run blue slowest, then green, then red fastest.
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        lines.push(
          (r / (size - 1)).toFixed(6) + ' ' + (g / (size - 1)).toFixed(6) + ' ' + (b / (size - 1)).toFixed(6),
        );
      }
    }
  }
  return lines.join('\n');
}

// The same file with the colours flipped, for the second test.
export function invertedCube(size = 17) {
  const lines = ['TITLE "inverted"', 'LUT_3D_SIZE ' + size];
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        lines.push(
          (1 - r / (size - 1)).toFixed(6) + ' ' + (1 - g / (size - 1)).toFixed(6) + ' ' + (1 - b / (size - 1)).toFixed(6),
        );
      }
    }
  }
  return lines.join('\n');
}

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

// Reads one entry of the table, with the file's blue-slowest order.
function entry(lut, r, g, b) {
  const size = lut.size;
  const index = ((b * size + g) * size + r) * 3;
  return [lut.data[index], lut.data[index + 1], lut.data[index + 2]];
}

// The colour after the LUT, blended with the original by "strength".
// Trilinear, so a small LUT still looks smooth.
export function applyLut(r, g, b, lut, strength = 1) {
  if (!lut || !lut.data || !lut.size) return [r, g, b];
  const amount = clamp01(strength);
  if (amount <= 0) return [r, g, b];

  const size = lut.size;
  const max = size - 1;
  const x = clamp01(r) * max;
  const y = clamp01(g) * max;
  const z = clamp01(b) * max;

  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const x1 = Math.min(max, x0 + 1);
  const y1 = Math.min(max, y0 + 1);
  const z1 = Math.min(max, z0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const fz = z - z0;

  const mix = (a, b2, t) => a + (b2 - a) * t;

  const c000 = entry(lut, x0, y0, z0);
  const c100 = entry(lut, x1, y0, z0);
  const c010 = entry(lut, x0, y1, z0);
  const c110 = entry(lut, x1, y1, z0);
  const c001 = entry(lut, x0, y0, z1);
  const c101 = entry(lut, x1, y0, z1);
  const c011 = entry(lut, x0, y1, z1);
  const c111 = entry(lut, x1, y1, z1);

  const out = [0, 0, 0];
  for (let channel = 0; channel < 3; channel++) {
    const bottom = mix(mix(c000[channel], c100[channel], fx), mix(c010[channel], c110[channel], fx), fy);
    const top = mix(mix(c001[channel], c101[channel], fx), mix(c011[channel], c111[channel], fx), fy);
    const value = mix(bottom, top, fz);
    out[channel] = r === undefined ? value : (channel === 0 ? r : channel === 1 ? g : b) + (value - (channel === 0 ? r : channel === 1 ? g : b)) * amount;
  }
  return out;
}
