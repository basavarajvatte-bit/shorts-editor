// schema.js - the ONE description of the Edit Script format, version 1.
//
// Nothing else describes the format: the validator reads this to check a
// script, the guide generator reads it to tell Claude what is possible, and the
// tests read it to make sure nothing is missing.
//
// Every node has:
//   type      object | array | number | string | bool | enum | color | time
//   status    live | partial | planned | unsupported
//   desc      one plain sentence for Claude and for the guide
//   example   one short example value as text
//   default   the neutral value (missing means this)
//   min/max   numbers only (clamped with a warning unless strict)
//   values    enum only
//   strict    true = out of range is an error, not a clamp
//   keyframes 'planned' when this number may not be keyframed yet
//   fields    object children
//   item      array element shape
//   variants  for arrays of objects chosen by "type"

export const FORMAT = 'shorts-editor-script';
export const SCHEMA_VERSION = 1;

export const LIMITS = {
  scriptBytes: 300 * 1024,
  depth: 8,
  timelineItems: 60,
  layers: 60,
  adjustments: 10,
  effectsPerItem: 8,
  keyframes: 50,
  cues: 400,
  outputSeconds: 600,
  warnOutputSeconds: 180,
  stringChars: 2000,
  nameChars: 60,
  notesChars: 500,
  idChars: 24,
  sources: { video: 5, image: 20, audio: 6, font: 3, lut: 3 },
};

// The 18 built-in looks (5.7). Recipes live in looks.js when Stage 2 needs
// them; here only the names and moods, because the guide must list them.
export const LOOKS = [
  { name: 'natural_boost', mood: 'a clean, slightly stronger version of the original' },
  { name: 'vivid_pop', mood: 'bright and punchy, good for fun clips' },
  { name: 'matte_fade', mood: 'soft, faded blacks, like old film' },
  { name: 'cinematic_teal_orange', mood: 'blue shadows and warm skin, movie look' },
  { name: 'warm_golden_hour', mood: 'warm sunset light' },
  { name: 'cool_blue_night', mood: 'cold night mood' },
  { name: 'vintage_film', mood: 'old photo colours with a little grain' },
  { name: 'bleach_bypass', mood: 'strong contrast, washed colours' },
  { name: 'noir_bw', mood: 'black and white film noir' },
  { name: 'high_contrast_bw', mood: 'hard black and white' },
  { name: 'pastel_dream', mood: 'light pastel colours' },
  { name: 'cyberpunk_neon', mood: 'neon magenta and cyan' },
  { name: 'old_sepia', mood: 'brown old-photo tone' },
  { name: 'moody_green', mood: 'dark green, tense mood' },
  { name: 'drama_hdr', mood: 'strong detail and contrast' },
  { name: 'sunset_pink', mood: 'pink and orange sunset' },
  { name: 'clean_bright', mood: 'bright and clear, for tutorials' },
  { name: 'soft_glow', mood: 'gentle glow, dreamy' },
];

const P = 'planned'; // shorthand for the fields that are still to come
const L = 'live';

// The three numbers every HSL band has.
function bandFields() {
  return {
    hue: { type: 'number', min: -1, max: 1, default: 0, status: L, keyframes: L, desc: 'Turn this band towards the next colour.', example: '0' },
    sat: { type: 'number', min: -1, max: 1, default: 0, status: L, keyframes: L, desc: 'More or less colour in this band.', example: '0.2' },
    lum: { type: 'number', min: -1, max: 1, default: 0, status: L, keyframes: L, desc: 'Lighter or darker in this band.', example: '0' },
  };
}

const gradeFields = {
  exposure: { type: 'number', min: -3, max: 3, default: 0, status: L, desc: 'Light in stops.', example: '0.3' },
  brightness: { type: 'number', min: -1, max: 1, default: 0, status: L, desc: 'Overall lightness.', example: '0.1' },
  contrast: { type: 'number', min: -1, max: 1, default: 0, status: L, desc: 'Difference between dark and light.', example: '0.2' },
  saturation: { type: 'number', min: -1, max: 1, default: 0, status: L, desc: 'Colour strength; -1 is black and white.', example: '0.15' },
  vibrance: { type: 'number', min: -1, max: 1, default: 0, status: L, desc: 'Colour strength that leaves skin alone.', example: '0.1' },
  temperature: { type: 'number', min: -1, max: 1, default: 0, status: L, desc: 'Cooler (blue) to warmer (orange).', example: '0.2' },
  tint: { type: 'number', min: -1, max: 1, default: 0, status: L, desc: 'Green to magenta.', example: '0' },
  hue: { type: 'number', min: -180, max: 180, default: 0, status: L, desc: 'Turn all colours around the wheel.', example: '0' },
  highlights: { type: 'number', min: -1, max: 1, default: 0, status: L, desc: 'Bright parts only.', example: '0' },
  shadows: { type: 'number', min: -1, max: 1, default: 0, status: L, desc: 'Dark parts only.', example: '0' },
  whites: { type: 'number', min: -1, max: 1, default: 0, status: L, desc: 'The brightest points.', example: '0' },
  blacks: { type: 'number', min: -1, max: 1, default: 0, status: L, desc: 'The darkest points.', example: '0' },
  gamma: { type: 'number', min: 0.3, max: 3, default: 1, status: L, desc: 'Middle brightness curve.', example: '1' },
  fade: { type: 'number', min: 0, max: 1, default: 0, status: L, desc: 'Lifts the blacks for a matte look.', example: '0.2' },
  sharpen: { type: 'number', min: 0, max: 1, default: 0, status: L, desc: 'Crisper edges.', example: '0.3' },
  vignette: { type: 'object', status: L, desc: 'Dark corners.', example: '{"amount":0.4}', fields: {
    amount: { type: 'number', min: 0, max: 1, default: 0, status: L, desc: 'How dark.', example: '0.4' },
    size: { type: 'number', min: 0, max: 1, default: 0.5, status: L, desc: 'How big the clear middle is.', example: '0.5' },
    softness: { type: 'number', min: 0, max: 1, default: 0.5, status: L, desc: 'How soft the edge is.', example: '0.5' },
  } },
  grain: { type: 'object', status: L, desc: 'Film grain.', example: '{"amount":0.2}', fields: {
    amount: { type: 'number', min: 0, max: 1, default: 0, status: L, desc: 'How much grain.', example: '0.2' },
    size: { type: 'number', min: 0.5, max: 3, default: 1, status: L, desc: 'Grain size.', example: '1' },
  } },
  letterbox: { type: 'object', status: L, strict: true, desc: 'Cinema bars.', example: '{"ratio":2.35}', fields: {
    ratio: { type: 'number', min: 1.33, max: 3, default: 1.78, status: L, strict: true, desc: 'Bar ratio.', example: '2.35' },
    color: { type: 'color', default: '#000000', status: L, desc: 'Bar colour.', example: '"#000000"' },
  } },
  auto: { type: 'object', status: L, desc: 'Fix the exposure, colour cast, contrast and saturation from the app\'s analysis of the footage. The numbers are written into the grade when the script is applied.', example: '{"strength":0.7}', fields: {
    exposure: { type: 'bool', default: true, status: L, desc: 'Fix the brightness.', example: 'true' },
    whiteBalance: { type: 'bool', default: true, status: L, desc: 'Take out a colour cast.', example: 'true' },
    contrast: { type: 'bool', default: true, status: L, desc: 'Fix a flat or harsh picture.', example: 'true' },
    saturation: { type: 'bool', default: true, status: L, desc: 'Bring the colour to a natural level.', example: 'true' },
    strength: { type: 'number', min: 0, max: 1, default: 0.7, status: L, desc: 'How much of the fix to apply.', example: '0.7' },
  } },
  matchTo: { type: 'object', status: L, desc: 'Match this clip to another clip, so clips from different lights look like one scene.', example: '{"clip":"c1","strength":0.8}', fields: {
    clip: { type: 'string', maxLength: LIMITS.idChars, status: L, desc: 'The id of the clip to match.', example: '"c1"' },
    strength: { type: 'number', min: 0, max: 1, default: 1, status: L, desc: 'How closely to match.', example: '0.8' },
  } },
  hsl: { type: 'object', status: L, desc: 'Change one colour band only: red, orange, yellow, green, aqua, blue, purple, magenta.', example: '{"red":{"hue":-0.1,"sat":0.2}}', fields: {
    red: { type: 'object', status: L, desc: 'The red band.', example: '{"hue":0,"sat":0}', fields: bandFields() },
    orange: { type: 'object', status: L, desc: 'The orange band.', example: '{"hue":0,"sat":0}', fields: bandFields() },
    yellow: { type: 'object', status: L, desc: 'The yellow band.', example: '{"hue":0,"sat":0}', fields: bandFields() },
    green: { type: 'object', status: L, desc: 'The green band.', example: '{"hue":0,"sat":0}', fields: bandFields() },
    aqua: { type: 'object', status: L, desc: 'The aqua band.', example: '{"hue":0,"sat":0}', fields: bandFields() },
    blue: { type: 'object', status: L, desc: 'The blue band.', example: '{"hue":0,"sat":0}', fields: bandFields() },
    purple: { type: 'object', status: L, desc: 'The purple band.', example: '{"hue":0,"sat":0}', fields: bandFields() },
    magenta: { type: 'object', status: L, desc: 'The magenta band.', example: '{"hue":0,"sat":0}', fields: bandFields() },
  } },
  skinProtect: { type: 'number', min: 0, max: 1, default: 0, status: L, keyframes: L, desc: 'Leave skin tones alone: 1 means the looks and saturation changes barely touch faces.', example: '0.6' },
  look: { type: 'object', status: L, desc: 'A built-in look.', example: '{"name":"vivid_pop","strength":0.6}', fields: {
    name: { type: 'enum', values: LOOKS.map((l) => l.name), status: L, desc: 'Look name.', example: '"vivid_pop"' },
    strength: { type: 'number', min: 0, max: 1, default: 1, status: L, keyframes: P, desc: 'How strong.', example: '0.6' },
  } },
  lut: { type: 'object', status: L, desc: 'A colour LUT the user imported with Add LUT.', example: '{"source":"L1","strength":1}', fields: {
    source: { type: 'string', status: L, desc: 'LUT label like L1.', example: '"L1"' },
    strength: { type: 'number', min: 0, max: 1, default: 1, status: L, keyframes: L, desc: 'How strong.', example: '0.8' },
  } },
};

const effectNames = [
  'blur', 'zoomBlur', 'pixelate', 'rgbSplit', 'glitch', 'shake', 'mirror',
  'bloom', 'vhs', 'scanlines', 'posterize', 'duotone', 'invert',
];

export const SCHEMA = {
  format: { type: 'string', const: FORMAT, status: L, desc: 'Always "shorts-editor-script".', example: '"shorts-editor-script"' },
  version: { type: 'number', const: 1, status: L, desc: 'Always 1.', example: '1' },
  mode: { type: 'enum', values: ['replace', 'update'], default: 'replace', status: L, desc: 'replace = whole edit, update = only what you mention.', example: '"replace"' },
  name: { type: 'string', maxLength: LIMITS.nameChars, status: L, desc: 'Short title of the edit.', example: '"Beach day"' },
  notes: { type: 'string', maxLength: LIMITS.notesChars, status: L, desc: 'A note for the user; the app ignores it.', example: '"Made it faster"' },

  canvas: { type: 'object', status: 'live', desc: 'Canvas shape and background.', example: '{"aspect":"9:16"}', fields: {
    aspect: { type: 'enum', values: ['9:16', '1:1', '4:5', '16:9'], default: '9:16', status: L, desc: 'Video shape: 9:16 = 1080x1920, 1:1 = 1080x1080, 4:5 = 1080x1350, 16:9 = 1920x1080.', example: '"9:16"' },
    background: { type: 'color', default: '#000000', status: L, desc: 'Colour behind the video, seen in bars and fades.', example: '"#000000"' },
  } },

  timeline: { type: 'array', max: LIMITS.timelineItems, status: L, desc: 'The clips, in order.', example: '[{"source":"V1","in":0,"out":5}]', item: {
    id: { type: 'string', maxLength: LIMITS.idChars, status: L, desc: 'Short name for this clip, used by update mode.', example: '"c1"' },
    type: { type: 'enum', values: ['clip', 'freeze', 'color'], default: 'clip', status: L, desc: 'clip = video, freeze = still frame, color = solid card.', example: '"clip"' },
    at: { type: 'time', status: L, desc: 'For a freeze: which moment of the source to hold.', example: '2.5' },
    duration: { type: 'number', min: 0.2, max: 30, default: 1, status: L, desc: 'For a freeze or a colour card: how long it stays.', example: '1.5' },
    color: { type: 'color', default: '#000000', status: L, desc: 'For a colour card: its colour.', example: '"#101018"' },
    source: { type: 'string', status: L, desc: 'Video label like V1.', example: '"V1"' },
    in: { type: 'time', status: L, desc: 'Start inside the file, in seconds.', example: '0' },
    out: { type: 'time', status: L, desc: 'End inside the file, in seconds.', example: '5' },
    volume: { type: 'number', min: 0, max: 2, default: 1, status: L, keyframes: P, desc: 'Clip sound level.', example: '1' },
    muted: { type: 'bool', default: false, status: L, desc: 'Silence this clip.', example: 'false' },
    speed: { type: 'number', min: 0.1, max: 8, default: 1, status: L, desc: 'Playback speed; the clip gets shorter or longer.', example: '0.5' },
    fit: { type: 'enum', values: ['fill', 'fit', 'blurfill'], default: 'fill', status: L, desc: 'fill = cover and crop, fit = whole frame with bars, blurfill = whole frame over a blurred copy.', example: '"fill"' },
    fadeIn: { type: 'number', min: 0, max: 3, default: 0, status: L, desc: 'Picture only for now: fades in from the background.', example: '0.5' },
    fadeOut: { type: 'number', min: 0, max: 3, default: 0, status: L, desc: 'Picture only for now: fades out to the background.', example: '0.5' },
    transform: { type: 'object', status: L, desc: 'Move, scale, rotate the picture. May move over time.', example: '{"scale":1.1}', fields: {
      scale: { type: 'number', min: 0.2, max: 8, default: 1, status: L, keyframes: L, desc: 'Size; 1.0 to 1.15 is a slow zoom.', example: '1.1' },
      x: { type: 'number', min: 0, max: 1, default: 0.5, status: L, keyframes: L, desc: 'Centre across.', example: '0.5' },
      y: { type: 'number', min: 0, max: 1, default: 0.5, status: L, keyframes: L, desc: 'Centre down.', example: '0.5' },
      rotation: { type: 'number', min: -360, max: 360, default: 0, status: L, keyframes: L, desc: 'Degrees clockwise.', example: '0' },
      opacity: { type: 'number', min: 0, max: 1, default: 1, status: L, keyframes: L, desc: 'See-through.', example: '1' },
      flipX: { type: 'bool', default: false, status: L, desc: 'Mirror left-right.', example: 'false' },
      flipY: { type: 'bool', default: false, status: L, desc: 'Mirror top-bottom.', example: 'false' },
      crop: { type: 'object', status: L, desc: 'Cut the edges off the frame.', example: '{"l":0.1}', fields: {
        l: { type: 'number', min: 0, max: 0.9, default: 0, status: L, desc: 'Left.', example: '0' },
        t: { type: 'number', min: 0, max: 0.9, default: 0, status: L, desc: 'Top.', example: '0' },
        r: { type: 'number', min: 0, max: 0.9, default: 0, status: L, desc: 'Right.', example: '0' },
        b: { type: 'number', min: 0, max: 0.9, default: 0, status: L, desc: 'Bottom.', example: '0' },
      } },
    } },
    grade: { type: 'object', status: L, desc: 'Colour work.', example: '{"contrast":0.2}', fields: gradeFields },
    effects: { type: 'array', max: LIMITS.effectsPerItem, status: L, desc: 'Extra effects in order.', example: '[{"type":"blur","radius":6}]', item: {
      type: { type: 'enum', values: effectNames, status: L, desc: 'Effect name.', example: '"blur"' },
      enabled: { type: 'bool', default: true, status: L, desc: 'Turn it off without deleting.', example: 'true' },
      radius: { type: 'number', min: 0, max: 60, default: 0, status: L, keyframes: L, desc: 'blur and bloom: how soft.', example: '6' },
      amount: { type: 'number', min: 0, max: 1, default: 0, status: L, keyframes: L, desc: 'zoomBlur, rgbSplit and vhs: how strong.', example: '0.2' },
      cx: { type: 'number', min: 0, max: 1, default: 0.5, status: L, desc: 'zoomBlur: centre across.', example: '0.5' },
      cy: { type: 'number', min: 0, max: 1, default: 0.5, status: L, desc: 'zoomBlur: centre down.', example: '0.5' },
      size: { type: 'number', min: 2, max: 120, default: 8, status: L, keyframes: L, desc: 'pixelate: block size in px.', example: '12' },
      angle: { type: 'number', min: 0, max: 360, default: 0, status: L, keyframes: L, desc: 'rgbSplit: direction.', example: '0' },
      intensity: { type: 'number', min: 0, max: 1, default: 0.5, status: L, keyframes: L, desc: 'glitch, shake, vhs and scanlines: how strong.', example: '0.5' },
      speed: { type: 'number', min: 0.1, max: 20, default: 1, status: L, desc: 'glitch and shake: how fast it moves.', example: '1' },
      mode: { type: 'enum', values: ['left', 'right', 'top', 'bottom', 'quad'], default: 'left', status: L, desc: 'mirror: which half is copied.', example: '"left"' },
      strength: { type: 'number', min: 0, max: 2, default: 1, status: L, keyframes: L, desc: 'bloom, duotone and invert: how much.', example: '0.5' },
      threshold: { type: 'number', min: 0, max: 1, default: 0.6, status: L, desc: 'bloom: which bright parts glow.', example: '0.6' },
      count: { type: 'number', min: 50, max: 1000, default: 200, status: L, desc: 'scanlines: how many lines.', example: '200' },
      levels: { type: 'number', min: 2, max: 16, default: 4, status: L, desc: 'posterize: how many steps.', example: '4' },
      dark: { type: 'color', default: '#000000', status: L, desc: 'duotone: the dark end colour.', example: '"#102040"' },
      light: { type: 'color', default: '#ffffff', status: L, desc: 'duotone: the light end colour.', example: '"#ffd0a0"' },
    } },
    mask: { type: 'object', status: L, desc: 'Show only part of the picture.', example: '{"shape":"ellipse"}', fields: {
      shape: { type: 'enum', values: ['rect', 'ellipse'], default: 'rect', status: L, desc: 'Shape.', example: '"rect"' },
      x: { type: 'number', min: 0, max: 1, default: 0.5, status: L, desc: 'Centre across.', example: '0.5' },
      y: { type: 'number', min: 0, max: 1, default: 0.5, status: L, desc: 'Centre down.', example: '0.5' },
      w: { type: 'number', min: 0, max: 1, default: 1, status: L, desc: 'Width.', example: '1' },
      h: { type: 'number', min: 0, max: 1, default: 1, status: L, desc: 'Height.', example: '1' },
      feather: { type: 'number', min: 0, max: 0.5, default: 0, status: L, desc: 'Soft edge.', example: '0' },
      invert: { type: 'bool', default: false, status: L, desc: 'Keep the outside instead.', example: 'false' },
      scope: { type: 'enum', values: ['effects', 'item'], default: 'effects', status: L, desc: 'What the mask hides.', example: '"effects"' },
    } },
    chromaKey: { type: 'object', status: P, desc: 'Remove a colour, like green screen.', example: '{"color":"#00ff00"}', fields: {
      color: { type: 'color', default: '#00ff00', status: P, desc: 'Colour to remove.', example: '"#00ff00"' },
      tolerance: { type: 'number', min: 0, max: 1, default: 0.3, status: P, desc: 'How close counts.', example: '0.3' },
      softness: { type: 'number', min: 0, max: 1, default: 0.1, status: P, desc: 'Edge softness.', example: '0.1' },
      spill: { type: 'number', min: 0, max: 1, default: 0.5, status: P, desc: 'Remove colour spill.', example: '0.5' },
    } },
    transition: { type: 'object', status: L, desc: 'How this clip comes in. It overlaps the clip before it, so the video gets shorter by this much.', example: '{"type":"crossfade"}', fields: {
      type: { type: 'enum', values: ['crossfade', 'dipBlack', 'dipWhite', 'dipColor', 'slideLeft', 'slideRight', 'slideUp', 'slideDown', 'pushLeft', 'pushRight', 'wipeLeft', 'wipeRight', 'wipeUp', 'wipeDown', 'zoomIn', 'zoomOut', 'blurDissolve', 'glitch', 'flash', 'circleOpen', 'whipPan'], default: 'crossfade', status: L, desc: 'Transition name.', example: '"crossfade"' },
      duration: { type: 'number', min: 0.1, max: 2, default: 0.5, status: L, desc: 'How long; at most half of either clip.', example: '0.5' },
      ease: { type: 'enum', values: ['linear', 'easeIn', 'easeOut', 'easeInOut', 'hold', 'backOut', 'bounceOut', 'elasticOut'], default: 'linear', status: L, desc: 'Speed curve.', example: '"easeOut"' },
      color: { type: 'color', default: '#000000', status: L, desc: 'Only for dipColor.', example: '"#000000"' },
    } },
  } },

  layers: { type: 'array', max: LIMITS.layers, status: L, desc: 'Text and other things on top.', example: '[{"type":"text","text":"Hi"}]', item: {
    id: { type: 'string', maxLength: LIMITS.idChars, status: L, desc: 'Short name.', example: '"t1"' },
    type: { type: 'enum', values: ['text', 'image', 'shape', 'video', 'progressBar'], default: 'text', status: 'partial', liveValues: ['text'], desc: 'Layer kind. Only text works now.', example: '"text"' },
    start: { type: 'time', status: L, desc: 'When it appears.', example: '0' },
    end: { type: 'time', allowEnd: true, status: L, desc: 'When it goes away; "end" means the end.', example: '3' },
    clip: { type: 'string', status: P, desc: 'Attach to a clip instead of fixed times.', example: '"c1"' },
    text: { type: 'string', maxLength: 400, status: L, desc: 'The words; \\n starts a new line.', example: '"Hello"' },
    x: { type: 'number', min: 0, max: 1, default: 0.5, status: L, keyframes: P, desc: 'Centre across.', example: '0.5' },
    y: { type: 'number', min: 0, max: 1, default: 0.5, status: L, keyframes: P, desc: 'Centre down.', example: '0.78' },
    scale: { type: 'number', min: 0.2, max: 8, default: 1, status: P, keyframes: P, desc: 'Size multiplier.', example: '1' },
    rotation: { type: 'number', min: -360, max: 360, default: 0, status: P, keyframes: P, desc: 'Degrees.', example: '0' },
    opacity: { type: 'number', min: 0, max: 1, default: 1, status: P, keyframes: P, desc: 'See-through.', example: '1' },
    font: { type: 'object', status: 'partial', desc: 'Text style.', example: '{"size":72}', fields: {
      family: { type: 'enum', values: ['sans-serif', 'serif', 'monospace', 'cursive'], default: 'sans-serif', status: L, desc: 'Font.', example: '"sans-serif"' },
      size: { type: 'number', min: 24, max: 300, default: 72, status: L, desc: 'Size in px on a 1080 wide canvas.', example: '72' },
      bold: { type: 'bool', default: false, status: L, desc: 'Bold.', example: 'false' },
      italic: { type: 'bool', default: false, status: L, desc: 'Italic.', example: 'false' },
      letterSpacing: { type: 'number', min: -5, max: 30, default: 0, status: P, desc: 'Space between letters.', example: '0' },
      lineHeight: { type: 'number', min: 0.8, max: 2, default: 1.2, status: P, desc: 'Space between lines.', example: '1.2' },
      align: { type: 'enum', values: ['left', 'center', 'right'], default: 'center', status: P, desc: 'Line up.', example: '"center"' },
    } },
    color: { type: 'color', default: '#ffffff', status: L, desc: 'Text colour.', example: '"#ffffff"' },
    outline: { type: 'object', status: 'partial', desc: 'Dark edge around the letters.', example: '{"width":6}', fields: {
      color: { type: 'color', default: '#000000', status: L, desc: 'Edge colour.', example: '"#000000"' },
      width: { type: 'number', min: 0, max: 30, default: 0, status: L, desc: 'Edge thickness; 0 turns the edge off. Only on/off is used in this version.', example: '6' },
    } },
    shadow: { type: 'object', status: P, desc: 'Drop shadow.', example: '{"blur":10}', fields: {
      color: { type: 'color', default: '#000000', status: P, desc: 'Shadow colour.', example: '"#000000"' },
      blur: { type: 'number', min: 0, max: 40, default: 0, status: P, desc: 'Softness.', example: '10' },
      x: { type: 'number', min: -50, max: 50, default: 0, status: P, desc: 'Shift across.', example: '0' },
      y: { type: 'number', min: -50, max: 50, default: 0, status: P, desc: 'Shift down.', example: '4' },
    } },
    box: { type: 'object', status: 'partial', desc: 'Coloured box behind the text.', example: '{"opacity":0.6}', fields: {
      color: { type: 'color', default: '#000000', status: L, desc: 'Box colour.', example: '"#000000"' },
      opacity: { type: 'number', min: 0, max: 1, default: 0.6, status: P, desc: 'Box see-through.', example: '0.6' },
      radius: { type: 'number', min: 0, max: 60, default: 12, status: P, desc: 'Corner roundness.', example: '12' },
      padding: { type: 'number', min: 0, max: 80, default: 20, status: P, desc: 'Space around the text.', example: '20' },
    } },
    maxWidth: { type: 'number', min: 0.2, max: 1, default: 0.9, status: P, desc: 'Wrap width.', example: '0.9' },
    in: { type: 'object', status: P, desc: 'Entrance animation.', example: '{"type":"fade"}', fields: {
      type: { type: 'enum', values: ['none', 'fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'pop', 'bounce', 'typewriter', 'blurIn', 'zoomOut', 'wipe', 'glitch'], default: 'none', status: P, desc: 'Animation name.', example: '"fade"' },
      duration: { type: 'number', min: 0.1, max: 2, default: 0.5, status: P, desc: 'How long.', example: '0.5' },
    } },
    out: { type: 'object', status: P, desc: 'Exit animation.', example: '{"type":"fade"}', fields: {
      type: { type: 'enum', values: ['none', 'fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'pop', 'bounce', 'typewriter', 'blurIn', 'zoomOut', 'wipe', 'glitch'], default: 'none', status: P, desc: 'Animation name.', example: '"fade"' },
      duration: { type: 'number', min: 0.1, max: 2, default: 0.5, status: P, desc: 'How long.', example: '0.5' },
    } },
    loop: { type: 'object', status: P, desc: 'A repeating movement.', example: '{"type":"pulse"}', fields: {
      type: { type: 'enum', values: ['pulse', 'float', 'shake', 'blink'], default: 'pulse', status: P, desc: 'Movement name.', example: '"pulse"' },
      speed: { type: 'number', min: 0.2, max: 5, default: 1, status: P, desc: 'How fast.', example: '1' },
      amount: { type: 'number', min: 0, max: 1, default: 0.2, status: P, desc: 'How much.', example: '0.2' },
    } },
  } },

  adjustments: { type: 'array', max: LIMITS.adjustments, status: L, desc: 'Colour ranges over the whole picture.', example: '[]', item: {
    id: { type: 'string', maxLength: LIMITS.idChars, status: L, desc: 'Short name.', example: '"a1"' },
    start: { type: 'time', status: L, desc: 'When it starts.', example: '0' },
    end: { type: 'time', allowEnd: true, status: L, desc: 'When it ends; "end" means the end.', example: 'end' },
    grade: { type: 'object', status: L, desc: 'Colour work.', example: '{}', fields: gradeFields },
    fadeEdges: { type: 'number', min: 0, max: 2, default: 0, status: L, desc: 'Soft edges in and out.', example: '0' },
  } },

  captions: { type: 'object', status: L, allowNull: true, desc: 'Caption cues and style. null removes them.', example: '{"cues":[]}', fields: {
    cues: { type: 'array', max: LIMITS.cues, status: L, desc: 'One line each.', example: '[{"start":0,"end":2,"text":"Hello"}]', item: {
      id: { type: 'string', maxLength: LIMITS.idChars, status: L, desc: 'Short name.', example: '"q1"' },
      start: { type: 'time', status: L, desc: 'When it shows.', example: '0' },
      end: { type: 'time', status: L, desc: 'When it hides.', example: '2' },
      text: { type: 'string', maxLength: 400, status: L, desc: 'The words.', example: '"Hello"' },
      words: { type: 'array', status: P, desc: 'Word times, for word highlighting.', example: '[]', item: {
        t0: { type: 'time', status: P, desc: 'Word start.', example: '0' },
        t1: { type: 'time', status: P, desc: 'Word end.', example: '0.4' },
        w: { type: 'string', status: P, desc: 'The word.', example: '"Hello"' },
      } },
    } },
    style: { type: 'object', status: 'partial', desc: 'How all captions look.', example: '{"y":0.78}', fields: {
      font: { type: 'object', status: 'partial', desc: 'Caption font.', example: '{"size":80}', fields: {
        family: { type: 'enum', values: ['sans-serif', 'serif', 'monospace', 'cursive'], default: 'sans-serif', status: L, desc: 'Font.', example: '"sans-serif"' },
        size: { type: 'number', min: 24, max: 300, default: 80, status: L, desc: 'Size in px at 1080 wide.', example: '80' },
        bold: { type: 'bool', default: true, status: L, desc: 'Bold.', example: 'true' },
        italic: { type: 'bool', default: false, status: L, desc: 'Italic.', example: 'false' },
      } },
      color: { type: 'color', default: '#ffffff', status: L, desc: 'Text colour.', example: '"#ffffff"' },
      outline: { type: 'bool', default: true, status: L, desc: 'Dark edge around the letters.', example: 'true' },
      box: { type: 'bool', default: false, status: L, desc: 'Box behind the text.', example: 'false' },
      y: { type: 'number', min: 0.1, max: 0.95, default: 0.78, status: L, desc: 'Height on the screen.', example: '0.78' },
      maxLines: { type: 'number', min: 1, max: 3, default: 2, status: P, desc: 'Most lines at once.', example: '2' },
      uppercase: { type: 'bool', default: false, status: P, desc: 'ALL CAPITALS.', example: 'false' },
      highlight: { type: 'object', status: P, desc: 'Colour the spoken word.', example: '{"mode":"word"}', fields: {
        mode: { type: 'enum', values: ['none', 'word'], default: 'none', status: P, desc: 'Highlight the word or nothing.', example: '"word"' },
        color: { type: 'color', default: '#ffd60a', status: P, desc: 'Highlight colour.', example: '"#ffd60a"' },
        scale: { type: 'number', min: 1, max: 1.4, default: 1.1, status: P, desc: 'Size of the word.', example: '1.1' },
      } },
    } },
  } },

  audio: { type: 'object', status: L, desc: 'Sound settings.', example: '{"original":{"volume":1}}', fields: {
    original: { type: 'object', status: L, desc: 'The sound of the clips.', example: '{"volume":1}', fields: {
      volume: { type: 'number', min: 0, max: 2, default: 1, status: L, keyframes: P, desc: 'Clip sound level.', example: '1' },
      muted: { type: 'bool', default: false, status: L, desc: 'Silence the clips.', example: 'false' },
      eq: { type: 'enum', values: ['none', 'voice', 'podcast', 'bassBoost', 'trebleBoost', 'lowCut', 'telephone'], default: 'none', status: P, desc: 'Sound shaping.', example: '"voice"' },
      normalize: { type: 'bool', default: false, status: P, desc: 'Even out speech loudness.', example: 'false' },
    } },
    music: { type: 'object', status: L, desc: 'One song under the video.', example: '{"source":"A1","volume":0.6}', fields: {
      source: { type: 'string', status: L, desc: 'Audio label like A1.', example: '"A1"' },
      startAt: { type: 'time', default: 0, status: L, desc: 'When the music starts on the timeline.', example: '0' },
      from: { type: 'time', default: 0, status: L, desc: 'Where in the song it starts.', example: '0' },
      volume: { type: 'number', min: 0, max: 1, default: 0.6, status: L, keyframes: P, desc: 'Music level.', example: '0.6' },
      loop: { type: 'bool', default: true, status: L, desc: 'Repeat the song.', example: 'true' },
      fadeIn: { type: 'number', min: 0, max: 5, default: 0, status: P, desc: 'Fade in at the start.', example: '0' },
      fadeOut: { type: 'number', min: 0, max: 5, default: 1, status: L, desc: 'Fade out at the end.', example: '1' },
    } },
    audioClips: { type: 'array', max: 6, status: P, desc: 'Extra sounds with roles.', example: '[]', item: {
      id: { type: 'string', maxLength: LIMITS.idChars, status: P, desc: 'Short name.', example: '"s1"' },
      source: { type: 'string', status: P, desc: 'Audio label.', example: '"A2"' },
      role: { type: 'enum', values: ['music', 'sfx', 'voiceover'], default: 'sfx', status: P, desc: 'What it is.', example: '"sfx"' },
      startAt: { type: 'time', status: P, desc: 'When it starts.', example: '0' },
      from: { type: 'time', status: P, desc: 'Where in the file.', example: '0' },
      duration: { type: 'time', status: P, desc: 'How long.', example: '3' },
      volume: { type: 'number', min: 0, max: 2, default: 1, status: P, keyframes: P, desc: 'Level.', example: '1' },
      fadeIn: { type: 'number', min: 0, max: 5, default: 0, status: P, desc: 'Fade in.', example: '0' },
      fadeOut: { type: 'number', min: 0, max: 5, default: 0, status: P, desc: 'Fade out.', example: '0' },
      loop: { type: 'bool', default: false, status: P, desc: 'Repeat.', example: 'false' },
      pan: { type: 'number', min: -1, max: 1, default: 0, status: P, desc: 'Left to right.', example: '0' },
    } },
    ducking: { type: 'object', status: P, desc: 'Lower the music under speech.', example: '{"enabled":true}', fields: {
      enabled: { type: 'bool', default: false, status: P, desc: 'On or off.', example: 'true' },
      amount: { type: 'number', min: -30, max: 0, default: -12, status: P, desc: 'How much quieter, in dB.', example: '-12' },
      attack: { type: 'number', min: 0.02, max: 1, default: 0.1, status: P, desc: 'How fast it drops.', example: '0.1' },
      release: { type: 'number', min: 0.05, max: 2, default: 0.4, status: P, desc: 'How fast it comes back.', example: '0.4' },
      threshold: { type: 'number', min: -60, max: -10, default: -35, status: P, desc: 'When it starts dropping.', example: '-35' },
    } },
    master: { type: 'object', status: P, desc: 'The final sound level.', example: '{"volume":1}', fields: {
      volume: { type: 'number', min: 0, max: 1.5, default: 1, status: P, desc: 'Overall level.', example: '1' },
      limiter: { type: 'bool', default: true, status: P, desc: 'Stop loud peaks.', example: 'true' },
      fadeIn: { type: 'number', min: 0, max: 5, default: 0, status: P, desc: 'Fade in.', example: '0' },
      fadeOut: { type: 'number', min: 0, max: 5, default: 0, status: P, desc: 'Fade out.', example: '0' },
    } },
  } },

  requestCaptions: { type: 'object', status: L, desc: 'Ask the user to make captions after applying.', example: '{"model":"tiny"}', fields: {
    model: { type: 'enum', values: ['tiny', 'base'], default: 'tiny', status: L, desc: 'Which speech model.', example: '"tiny"' },
    language: { type: 'enum', values: ['auto', 'en', 'hi', 'mr'], default: 'auto', status: L, desc: 'Spoken language.', example: '"auto"' },
    translate: { type: 'bool', default: false, status: L, desc: 'Translate to English.', example: 'false' },
  } },
};

// Things the app can never do (5.16). The guide lists these so Claude does not
// ask for them, and the validator can point at the closest alternative.
export const NOT_POSSIBLE = [
  'Reverse playback',
  'Video stabilisation',
  'Object tracking',
  'AI background removal',
  'AI upscaling',
  'Noise removal',
  'Generating footage, images or voices',
  '3D effects',
  'Text to speech',
  'Lip sync',
  'Motion tracking of text',
  'Smooth speed ramps (closest: split the clip into parts with different speeds)',
  '4K export',
  'Exporting faster than real time',
];

// Every node in one flat list, with its dotted path. Used by the tests and the
// guide so both see exactly the same set of fields.
export function walkSchema(node = SCHEMA, path = '', out = []) {
  for (const [key, child] of Object.entries(node)) {
    const childPath = path ? path + '.' + key : key;
    out.push({ path: childPath, node: child });
    if (child && child.fields) walkSchema(child.fields, childPath, out);
    if (child && child.item) {
      out.push({ path: childPath + '[]', node: child.item, isItem: true });
      walkSchema(child.item, childPath + '[]', out);
    }
  }
  return out;
}

export function isLive(node) {
  return !!node && node.status === 'live';
}

// The set of field paths a script may use right now, for the validator's
// "not available yet" check and for the guide.
export function livePaths() {
  return walkSchema()
    .filter((entry) => entry.node && entry.node.status === 'live')
    .map((entry) => entry.path);
}
