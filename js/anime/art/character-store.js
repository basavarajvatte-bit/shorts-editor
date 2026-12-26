// character-store.js - saves and loads character profiles in the browser.
// Profiles are small JSON, so localStorage is enough (no image is stored here).

import { createProfile, serializeProfile, parseProfile, duplicateProfile } from './identity.js';

const KEY = 'anime-studio.characters.v1';

function storage() {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch (error) {
    return null;
  }
}

export function createCharacterStore(area) {
  const store = area || storage();
  const memory = new Map();

  const readAll = () => {
    const out = new Map();
    if (!store) return out;
    let raw = null;
    try { raw = store.getItem(KEY); } catch (error) { return out; }
    if (!raw) return out;
    let data;
    try { data = JSON.parse(raw); } catch (error) { return out; }
    if (!data || typeof data !== 'object') return out;
    for (const [id, text] of Object.entries(data)) {
      const parsed = parseProfile(text);
      if (parsed.ok) out.set(id, parsed.profile);
    }
    return out;
  };

  const writeAll = (map) => {
    if (!store) return { ok: true };
    const data = {};
    for (const [id, profile] of map) data[id] = serializeProfile(profile);
    try {
      store.setItem(KEY, JSON.stringify(data));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: 'Phone storage is full, so this character could not be saved.' };
    }
  };

  return {
    load() {
      const saved = readAll();
      memory.clear();
      for (const [id, profile] of saved) memory.set(id, profile);
      return Array.from(memory.values());
    },
    list() { return Array.from(memory.values()); },
    get(id) { return memory.get(id) || null; },
    save(profile) {
      if (!profile || !profile.id) return { ok: false, error: 'A character needs an id.' };
      memory.set(profile.id, profile);
      return writeAll(memory);
    },
    remove(id) {
      const had = memory.delete(id);
      writeAll(memory);
      return had;
    },
    duplicate(id, newId) {
      const base = memory.get(id);
      if (!base) return { ok: false, error: 'There is no character called ' + id + '.' };
      if (memory.has(newId)) return { ok: false, error: 'A character called ' + newId + ' already exists.' };
      const copy = duplicateProfile(base, newId);
      memory.set(newId, copy);
      return { ok: true, profile: copy, saved: writeAll(memory) };
    },
    clear() { memory.clear(); return writeAll(memory); },
  };
}

// Five distinct built-in characters, so the gallery always has a cast.
export const CAST = [
  { id: 'meera', name: 'Meera', face: { skin: '#ffe0c8', iris: '#3b7dd8', eyeShape: 'round', eyeSize: 1.05, browShape: 'soft', mouthShape: 'small', age: 16 }, hair: { style: 'long', color: '#3a2a22', dark: '#241713' }, body: { headRatio: 1, shoulderWidth: 0.95 }, clothing: { shirt: '#3f6df0', skirt: '#2c3e50', shoes: '#2b2b33' } },
  { id: 'arjun', name: 'Arjun', face: { skin: '#d9a066', iris: '#7a4ad0', eyeShape: 'sharp', eyeSize: 0.95, browShape: 'straight', mouthShape: 'wide', age: 19 }, hair: { style: 'short', color: '#151515', dark: '#0c0c0c' }, body: { headRatio: 0.95, shoulderWidth: 1.1 }, clothing: { shirt: '#2f8f6a', skirt: '#33384a', shoes: '#22252c' } },
  { id: 'kiran', name: 'Kiran', face: { skin: '#f7d9c4', iris: '#e8556d', eyeShape: 'almond', eyeSize: 1.1, browShape: 'arched', mouthShape: 'small', age: 14 }, hair: { style: 'ponytail', color: '#5a3a22', dark: '#3a2415' }, body: { headRatio: 1.05, shoulderWidth: 0.9 }, clothing: { shirt: '#e8556d', skirt: '#2c3e50', shoes: '#3a2f2f' } },
  { id: 'ravi', name: 'Ravi', face: { skin: '#c98b5a', iris: '#2f8f6a', eyeShape: 'round', eyeSize: 0.9, browShape: 'straight', mouthShape: 'wide', age: 24 }, hair: { style: 'spiky', color: '#22222a', dark: '#111118' }, body: { headRatio: 0.92, shoulderWidth: 1.15 }, clothing: { shirt: '#8e44ad', skirt: '#1f2633', shoes: '#1a1a1a' } },
  { id: 'sara', name: 'Sara', face: { skin: '#ffe6d5', iris: '#c98b1e', eyeShape: 'almond', eyeSize: 1.15, browShape: 'soft', mouthShape: 'small', age: 17 }, hair: { style: 'long', color: '#c9a227', dark: '#8a6a12' }, body: { headRatio: 1.02, shoulderWidth: 0.92 }, clothing: { shirt: '#f0a30a', skirt: '#2f3b52', shoes: '#2b2b33' } },
].map((spec) => createProfile(spec));
