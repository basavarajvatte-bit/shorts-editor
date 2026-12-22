// background-system.js - the environments, their colours and their layers.
// Pure data and lookups. The drawing lives in depth-system.js.

// Each preset lists the layer kinds it is built from, back to front.
// A kind is drawn by depth-system.js, so presets stay data, not code.
export const PRESETS = [
  { id: 'village_day', name: 'Japanese village, day', place: 'village', time: 'day', indoor: false,
    palette: { sky: ['#8fd3ff', '#dff3ff'], far: '#8fb8c9', mid: '#6f9a6a', near: '#3f6b45', accent: '#e0b64a', light: '#fff6d8' },
    layers: ['sky', 'clouds', 'hills', 'houses', 'road', 'frame'] },
  { id: 'village_sunset', name: 'Japanese village, sunset', place: 'village', time: 'sunset', indoor: false,
    palette: { sky: ['#2b1b4a', '#f7c98b'], far: '#6b4a6b', mid: '#8c5a4a', near: '#3a2438', accent: '#ffb347', light: '#ffd9a0' },
    layers: ['sky', 'sun', 'clouds', 'hills', 'houses', 'road', 'frame'] },
  { id: 'village_night', name: 'Japanese village, night', place: 'village', time: 'night', indoor: false,
    palette: { sky: ['#050716', '#1b2044'], far: '#1c2340', mid: '#161c33', near: '#0b0f1c', accent: '#ffd98a', light: '#9fb4ff' },
    layers: ['sky', 'moon', 'stars', 'hills', 'houses', 'road', 'frame'] },
  { id: 'house_traditional_outside', name: 'Traditional Japanese house, outside', place: 'house', time: 'day', indoor: false,
    palette: { sky: ['#9fd8f0', '#eaf6ff'], far: '#8aa7a0', mid: '#b98f5e', near: '#5a3f2a', accent: '#c0392b', light: '#fff3d0' },
    layers: ['sky', 'clouds', 'hills', 'building', 'garden', 'frame'] },
  { id: 'house_traditional_inside', name: 'Traditional Japanese house, inside', place: 'room', time: 'day', indoor: true,
    palette: { sky: ['#d8c9a8', '#f4ecd8'], far: '#c9b48c', mid: '#a8895e', near: '#5a3f2a', accent: '#8b5a2b', light: '#fff3d0' },
    layers: ['wall', 'window', 'tatami', 'furniture', 'frame'] },
  { id: 'house_modern_inside', name: 'Modern house, inside', place: 'room', time: 'day', indoor: true,
    palette: { sky: ['#dfe7f2', '#ffffff'], far: '#c8d2e0', mid: '#aab6c8', near: '#6b7a8c', accent: '#4a6fd4', light: '#ffffff' },
    layers: ['wall', 'window', 'floor', 'furniture', 'frame'] },
  { id: 'house_modern_outside', name: 'Modern house, outside', place: 'house', time: 'day', indoor: false,
    palette: { sky: ['#9fd8f0', '#eaf6ff'], far: '#9aa8b8', mid: '#c8ccd4', near: '#5a6470', accent: '#4a6fd4', light: '#ffffff' },
    layers: ['sky', 'clouds', 'hills', 'building', 'road', 'frame'] },
  { id: 'school_classroom', name: 'School classroom', place: 'classroom', time: 'day', indoor: true,
    palette: { sky: ['#e8f0d8', '#ffffff'], far: '#cfd8c0', mid: '#b0b898', near: '#6b6a50', accent: '#3f6fd0', light: '#ffffff' },
    layers: ['wall', 'window', 'floor', 'desks', 'frame'] },
  { id: 'school_corridor', name: 'School corridor', place: 'corridor', time: 'day', indoor: true,
    palette: { sky: ['#e0e8f0', '#ffffff'], far: '#c0c8d0', mid: '#9aa4b0', near: '#5a6470', accent: '#3f6fd0', light: '#ffffff' },
    layers: ['wall', 'windows', 'floor', 'lockers', 'frame'] },
  { id: 'station', name: 'Railway station', place: 'station', time: 'day', indoor: false,
    palette: { sky: ['#a8d8f0', '#eef8ff'], far: '#9aa4b0', mid: '#7a8490', near: '#3a4048', accent: '#e0b64a', light: '#ffffff' },
    layers: ['sky', 'clouds', 'platform', 'building', 'rails', 'frame'] },
  { id: 'city_day', name: 'City street, day', place: 'city', time: 'day', indoor: false,
    palette: { sky: ['#9fd8f0', '#eaf6ff'], far: '#a8b4c0', mid: '#8a94a4', near: '#4a5260', accent: '#e04a6a', light: '#ffffff' },
    layers: ['sky', 'clouds', 'city', 'road', 'frame'] },
  { id: 'city_night', name: 'City street, night', place: 'city', time: 'night', indoor: false,
    palette: { sky: ['#080a1f', '#241a3a'], far: '#1a2038', mid: '#141a2c', near: '#080a14', accent: '#ffd24a', light: '#7fb4ff' },
    layers: ['sky', 'stars', 'city', 'road', 'neon', 'frame'] },
  { id: 'desert_village', name: 'Dusty village, desert', place: 'desert', time: 'day', indoor: false,
    palette: { sky: ['#f0c88a', '#ffe8c0'], far: '#d8b078', mid: '#c09050', near: '#8a6038', accent: '#e06a3a', light: '#ffe0a8' },
    layers: ['sky', 'sun', 'hills', 'houses', 'sand', 'frame'] },
  { id: 'desert_village_night', name: 'Dusty village, night', place: 'desert', time: 'night', indoor: false,
    palette: { sky: ['#120c1c', '#3a2418'], far: '#3a2a20', mid: '#2a1c14', near: '#150e0a', accent: '#ffb347', light: '#9fb4ff' },
    layers: ['sky', 'moon', 'stars', 'hills', 'houses', 'sand', 'frame'] },
  { id: 'park', name: 'Park', place: 'park', time: 'day', indoor: false,
    palette: { sky: ['#9fd8f0', '#eaf6ff'], far: '#8fb8c9', mid: '#6f9a6a', near: '#3f6b45', accent: '#ffd24a', light: '#fff6d8' },
    layers: ['sky', 'clouds', 'hills', 'trees', 'path', 'frame'] },
  { id: 'forest', name: 'Forest', place: 'forest', time: 'day', indoor: false,
    palette: { sky: ['#6f9a6a', '#c8e0b0'], far: '#4a6b4a', mid: '#2f4a30', near: '#1a2a1c', accent: '#8fb86a', light: '#d8f0c0' },
    layers: ['sky', 'trees', 'trunks', 'path', 'frame'] },
  { id: 'mountain', name: 'Mountain landscape', place: 'mountain', time: 'day', indoor: false,
    palette: { sky: ['#8fd3ff', '#e8f6ff'], far: '#8aa7c0', mid: '#5a7a94', near: '#2f4a5c', accent: '#ffffff', light: '#ffffff' },
    layers: ['sky', 'clouds', 'peaks', 'hills', 'frame'] },
  { id: 'river', name: 'River landscape', place: 'river', time: 'day', indoor: false,
    palette: { sky: ['#9fd8f0', '#eaf6ff'], far: '#8fb8c9', mid: '#5a9ab0', near: '#3f6b45', accent: '#ffffff', light: '#ffffff' },
    layers: ['sky', 'clouds', 'hills', 'water', 'frame'] },
  { id: 'beach', name: 'Beach', place: 'sea', time: 'day', indoor: false,
    palette: { sky: ['#8fd3ff', '#f0f8ff'], far: '#7fb4d0', mid: '#e8d8a8', near: '#c8b488', accent: '#ffffff', light: '#fff6d8' },
    layers: ['sky', 'sun', 'clouds', 'water', 'sand', 'frame'] },
  { id: 'hospital_room', name: 'Hospital room', place: 'room', time: 'day', indoor: true,
    palette: { sky: ['#e8f4f0', '#ffffff'], far: '#d0e0dc', mid: '#b8ccc8', near: '#6b7a78', accent: '#4ab0a0', light: '#ffffff' },
    layers: ['wall', 'window', 'floor', 'bed', 'frame'] },
  { id: 'restaurant', name: 'Restaurant', place: 'restaurant', time: 'evening', indoor: true,
    palette: { sky: ['#3a2a20', '#5a4030'], far: '#4a3428', mid: '#6b4a34', near: '#2a1c14', accent: '#ffb347', light: '#ffd9a0' },
    layers: ['wall', 'lamps', 'floor', 'tables', 'frame'] },
  { id: 'empty_room', name: 'Empty room', place: 'room', time: 'day', indoor: true,
    palette: { sky: ['#e0e4ea', '#f8fafc'], far: '#c8ccd4', mid: '#b0b6c0', near: '#7a808c', accent: '#9aa0ac', light: '#ffffff' },
    layers: ['wall', 'window', 'floor', 'frame'] },
];

const BY_ID = new Map(PRESETS.map((preset) => [preset.id, preset]));
export const DEFAULT_PRESET = 'village_day';

export function presetIds() {
  return PRESETS.map((preset) => preset.id);
}

export function isPreset(id) {
  return BY_ID.has(String(id || ''));
}

export function getPreset(id) {
  return BY_ID.get(String(id || '')) || BY_ID.get(DEFAULT_PRESET);
}

// The preset that best fits a place word and a time of day.
export function presetFor(place, time) {
  const wanted = String(place || '').toLowerCase();
  const when = String(time || '').toLowerCase();
  const samePlace = PRESETS.filter((preset) => preset.place === wanted);
  if (samePlace.length) {
    const sameTime = samePlace.find((preset) => preset.time === when);
    return (sameTime || samePlace[0]).id;
  }
  if (when === 'night') return 'village_night';
  if (when === 'sunset' || when === 'evening') return 'village_sunset';
  return DEFAULT_PRESET;
}

// Night and sunset versions of a daytime preset, when one exists.
export function timeVariant(id, time) {
  const base = getPreset(id);
  const when = String(time || base.time);
  const match = PRESETS.find((preset) => preset.place === base.place && preset.time === when);
  return match ? match.id : base.id;
}

// A resolved background: the palette, the layers, and what was understood.
export function resolveBackground(scene = {}) {
  const preset = getPreset(scene.backgroundId);
  const time = scene.timeOfDay || preset.time;
  const weather = scene.weather || 'clear';
  const palette = { ...preset.palette };

  // Weather tints the sky and darkens the light.
  if (weather === 'rain' || weather === 'storm') {
    palette.sky = ['#5a6470', '#8a94a0'];
    palette.light = '#c8ccd4';
  } else if (weather === 'fog') {
    palette.sky = ['#b8c0c8', '#e0e4e8'];
    palette.light = '#e8ecf0';
  } else if (weather === 'snow') {
    palette.sky = ['#c8d4e0', '#f4f8fc'];
    palette.light = '#ffffff';
  }
  if (time === 'night' && weather !== 'rain') {
    palette.light = '#9fb4ff';
  }

  return {
    id: preset.id,
    name: preset.name,
    indoor: preset.indoor,
    place: preset.place,
    timeOfDay: time,
    weather,
    palette,
    layers: preset.layers.slice(),
    description: scene.backgroundDescription || preset.name,
  };
}

const PLACE_WORDS = {
  desert: ['desert', 'registan', 'रेगिस्तान', 'dusty', 'ramgarh', 'dune', 'sand'],
  village: ['village', 'gaon', 'गांव'], street: ['street', 'road', 'sadak', 'सड़क'],
  house: ['house', 'ghar', 'घर'], room: ['room', 'kamra', 'कमरा'], classroom: ['classroom', 'school', 'स्कूल'],
  corridor: ['corridor'], station: ['station', 'स्टेशन'], city: ['city', 'sheher', 'शहर'],
  park: ['park', 'garden'], forest: ['forest', 'jungle', 'जंगल'], mountain: ['mountain', 'pahaad', 'पहाड़'],
  river: ['river', 'nadi', 'नदी'], sea: ['beach', 'sea', 'samundar', 'समुद्र'], restaurant: ['restaurant', 'hotel'],
};
const TIME_WORDS = { day: ['day', 'morning', 'afternoon', 'din'], sunset: ['sunset', 'evening', 'shaam', 'शाम'], night: ['night', 'raat', 'रात'] };
const WEATHER_WORDS = { rain: ['rain', 'baarish', 'बारिश'], snow: ['snow', 'barf', 'बर्फ'], fog: ['fog', 'mist', 'dhund'], storm: ['storm', 'toofan'] };

// Reads a written description and says what it understood.
export function describeBackground(text) {
  const lower = String(text || '').toLowerCase();
  const understood = [];
  let place = null;
  let time = null;
  let weather = null;

  for (const [key, words] of Object.entries(PLACE_WORDS)) {
    if (words.some((word) => lower.includes(word))) {
      place = key;
      understood.push('place: ' + key);
      break;
    }
  }
  for (const [key, words] of Object.entries(TIME_WORDS)) {
    if (words.some((word) => lower.includes(word))) {
      time = key;
      understood.push('time: ' + key);
      break;
    }
  }
  for (const [key, words] of Object.entries(WEATHER_WORDS)) {
    if (words.some((word) => lower.includes(word))) {
      weather = key;
      understood.push('weather: ' + key);
      break;
    }
  }

  const preset = presetFor(place, time);
  return {
    preset,
    timeOfDay: time || getPreset(preset).time,
    weather: weather || 'clear',
    understood,
    // Say plainly that nothing was drawn from the words themselves.
    note: understood.length
      ? 'Understood: ' + understood.join(', ') + '. The background is drawn by the built-in presets, not generated by AI.'
      : 'Nothing in that description matched a preset, so the default village is used.',
  };
}
