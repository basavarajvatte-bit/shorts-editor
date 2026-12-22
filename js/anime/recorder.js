// recorder.js - the choices the recorder needs, as pure functions.

const MIME_PREFERENCE = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

// The first type this browser can record, in the order we prefer.
// isTypeSupported is passed in, so this can be tested without a browser.
export function pickMime(isTypeSupported) {
  if (typeof isTypeSupported !== 'function') return '';
  for (const type of MIME_PREFERENCE) {
    try {
      if (isTypeSupported(type)) return type;
    } catch (err) {
      // try the next one
    }
  }
  return '';
}

// The file extension that goes with a mime type.
export function extensionFor(mime) {
  return String(mime || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm';
}

const SIZES = {
  '9:16': { normal: { width: 720, height: 1280 }, high: { width: 1080, height: 1920 } },
  '1:1': { normal: { width: 720, height: 720 }, high: { width: 1080, height: 1080 } },
  '16:9': { normal: { width: 1280, height: 720 }, high: { width: 1920, height: 1080 } },
};

// The export size for a shape and a quality.
export function exportSize(aspect = '9:16', quality = 'normal') {
  const shape = SIZES[aspect] || SIZES['9:16'];
  const size = shape[quality === 'high' ? 'high' : 'normal'];
  return { width: size.width, height: size.height };
}

// Roughly how big the file will be, for the size line before exporting.
export function estimateBytes(bitrate, seconds) {
  return Math.round(((Number(bitrate) || 0) + 128000) * Math.max(0, Number(seconds) || 0) / 8);
}
