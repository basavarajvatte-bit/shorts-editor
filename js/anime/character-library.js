// character-library.js - the Character Library on the main page.
//
// Aarav and Meera live in IndexedDB (characterProfiles + characterImages) as
// versioned profiles. A reference photo is stored as real image bytes under a
// stable asset id; the profile points at it. The old localStorage records are
// brought over once and left in place.
//
// This file is the UI. The rules (profile schema, image checks) are in
// character-profile.js, character-store.js and character-expressions.js.

import { openProjectDb } from './project-store.js';
import { createCharacterStore, validateImageInput } from './character-store.js';
import { updateCharacterProfile } from './character-profile.js';
import { attachCapabilities } from './character-expressions.js';

const LEGACY_KEY = 'anime-studio.character-library.v1';
const SELECTED_KEY = 'anime-studio.selected-character';

let store = null;
let profiles = [];
let selectedId = null;
let editingId = null;
let objectUrls = [];
let message = { text: '', error: false };

function say(text, isError = false) {
  message = { text, error: !!isError };
  const status = document.getElementById('characterLibraryStatus');
  if (status) {
    status.textContent = text;
    status.style.color = isError ? '#ff9d9d' : '#8fe0a2';
  }
}

// A small file says its size in bytes; a big one in KB.
function sizeText(size) {
  return size >= 1024 ? Math.round(size / 1024) + ' KB' : size + ' bytes';
}

function readLegacy() {
  try {
    const value = JSON.parse(window.localStorage.getItem(LEGACY_KEY) || 'null');
    return Array.isArray(value) ? value : [];
  } catch (error) {
    return [];
  }
}

function readSelected() {
  try { return window.localStorage.getItem(SELECTED_KEY) || null; } catch (error) { return null; }
}

function writeSelected(id) {
  try { window.localStorage.setItem(SELECTED_KEY, id); } catch (error) { /* not saved */ }
}

function releaseUrls() {
  for (const url of objectUrls) URL.revokeObjectURL(url);
  objectUrls = [];
}

// One card: picture or a clear "no photo" box, name, description, reference
// state, the two actions, and whether this character is selected.
function card(profile, image, imageState) {
  const el = document.createElement('article');
  el.dataset.characterId = profile.id;
  el.style.cssText = 'flex:1;min-width:240px;border:2px solid ' + (profile.id === selectedId ? '#8ab4ff' : '#51466c')
    + ';border-radius:12px;padding:12px;background:#201b2b';

  const top = document.createElement('div');
  top.style.cssText = 'display:flex;gap:10px;align-items:center;margin-bottom:8px';

  const thumb = document.createElement('div');
  thumb.style.cssText = 'width:72px;height:72px;border-radius:10px;background:#15121d;display:grid;place-items:center;overflow:hidden;flex:0 0 72px;font-size:11px;color:#8d86a6;text-align:center';
  if (image && image.bytes && imageState === 'available') {
    const img = document.createElement('img');
    const url = URL.createObjectURL(new Blob([image.bytes], { type: image.mime || 'image/png' }));
    objectUrls.push(url);
    img.src = url;
    img.alt = profile.name + ' reference';
    img.style.cssText = 'width:100%;height:100%;object-fit:cover';
    thumb.appendChild(img);
  } else {
    thumb.textContent = imageState === 'invalid' ? 'Invalid image' : 'No photo yet';
  }

  const title = document.createElement('div');
  title.style.cssText = 'min-width:0';
  const name = document.createElement('h2');
  name.textContent = profile.name;
  name.style.cssText = 'font-size:20px;margin:0 0 2px';
  const badge = document.createElement('div');
  badge.textContent = profile.id === selectedId ? '✓ SELECTED' : 'identity v' + profile.identityVersion;
  badge.style.cssText = 'font-size:11px;font-weight:700;color:' + (profile.id === selectedId ? '#8ab4ff' : '#8fe0a2');
  title.append(name, badge);
  top.append(thumb, title);

  const description = document.createElement('p');
  description.textContent = profile.description || profile.appearance.hair || '';
  description.style.cssText = 'font-size:13px;margin:0 0 6px;color:#ddd';

  const status = document.createElement('p');
  const state = imageState || 'missing';
  status.textContent = state === 'available'
    ? 'Reference: saved' + (image && image.size ? ' (' + sizeText(image.size) + ')' : '')
    : state === 'invalid' ? 'Reference: invalid image — import it again'
      : 'Reference: no photo imported yet';
  status.style.cssText = 'font-size:12px;margin:0 0 8px;color:' + (state === 'available' ? '#8fe0a2' : '#ffd08a');

  el.append(top, description, status);

  // Actions: choose this character, add/replace the photo, edit the description.
  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
  const button = (label, colour, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'flex:1;min-height:44px;padding:8px 10px;border:0;border-radius:10px;font-size:14px;font-weight:600;background:' + colour + ';color:#fff';
    b.addEventListener('click', onClick);
    return b;
  };

  actions.append(button(profile.id === selectedId ? 'Selected' : 'Select', profile.id === selectedId ? '#3f6df0' : '#3a3550', () => {
    selectedId = profile.id;
    writeSelected(profile.id);
    say(profile.name + ' is the selected character.');
    render();
  }));

  const file = document.createElement('input');
  file.type = 'file';
  file.accept = 'image/*';
  file.hidden = true;
  file.dataset.characterId = profile.id;
  file.addEventListener('change', async () => {
    const chosen = file.files && file.files[0];
    if (!chosen) return;
    try {
      const bytes = new Uint8Array(await chosen.arrayBuffer());
      const check = validateImageInput({ bytes, mime: chosen.type });
      if (!check.ok) { say(check.errors[0], true); return; }
      const result = await store.replaceReferenceImage(profile.id, { bytes, mime: chosen.type, name: chosen.name });
      if (!result.ok) { say(result.errors[0], true); return; }
      say(profile.name + ': reference photo saved (' + sizeText(bytes.length) + ').');
      await reload();
    } catch (error) {
      say('The image could not be read: ' + (error && error.message ? error.message : 'unknown error'), true);
    }
  });
  el.append(file);
  actions.append(button(state === 'available' ? 'Replace photo' : 'Add photo', '#5a4a8a', () => file.click()));

  // The app's own artwork for this character (images/<id>.jpg), imported the
  // same way a picked file is: the bytes are read and stored, nothing is faked.
  const builtIn = 'images/' + profile.id + '.jpg';
  actions.append(button('Use app photo', '#3a3550', async () => {
    try {
      const response = await fetch(builtIn, { cache: 'no-store' });
      if (!response.ok) { say('There is no built-in photo for ' + profile.name + ' (' + builtIn + '). Use "Add photo" instead.', true); return; }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const header = String(response.headers.get('content-type') || '');
      // A server may send application/octet-stream for a .jpg; the file type
      // is then read from the name.
      const mime = /^image\//.test(header) ? header.split(';')[0]
        : (/\.png$/i.test(builtIn) ? 'image/png' : 'image/jpeg');
      const check = validateImageInput({ bytes, mime });
      if (!check.ok) { say(check.errors[0], true); return; }
      const result = await store.replaceReferenceImage(profile.id, { bytes, mime, name: builtIn });
      if (!result.ok) { say(result.errors[0], true); return; }
      say(profile.name + ': reference photo saved from ' + builtIn + ' (' + sizeText(bytes.length) + ').');
      await reload();
    } catch (error) {
      say('The built-in photo could not be loaded: ' + (error && error.message ? error.message : 'unknown error'), true);
    }
  }));

  actions.append(button('Edit', '#3a3550', () => {
    editingId = editingId === profile.id ? null : profile.id;
    render();
  }));
  el.append(actions);

  if (editingId === profile.id) {
    const form = document.createElement('div');
    form.style.cssText = 'margin-top:8px;display:flex;flex-direction:column;gap:6px';
    const area = document.createElement('textarea');
    area.value = profile.description || '';
    area.setAttribute('aria-label', profile.name + ' description');
    area.style.cssText = 'width:100%;min-height:70px;padding:8px;border-radius:8px;border:1px solid #3a3550;background:#1d1a26;color:#eee;font-size:14px';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px';
    row.append(button('Save', '#2f8f4e', async () => {
      const changed = updateCharacterProfile(profile, { description: area.value });
      if (!changed.ok) { say(changed.errors[0], true); return; }
      const saved = await store.saveProfile(attachCapabilities(changed.profile));
      if (!saved.ok) { say(saved.errors[0], true); return; }
      editingId = null;
      say(profile.name + ' updated.');
      await reload();
    }));
    row.append(button('Cancel', '#3a3550', () => { editingId = null; render(); }));
    form.append(area, row);
    el.append(form);
  }
  return el;
}

let imageCache = new Map();

function render() {
  const root = document.getElementById('characterLibrary');
  if (!root) return;
  releaseUrls();
  root.replaceChildren();
  for (const profile of profiles) {
    const assetId = (profile.referenceImageIds || [])[0] || null;
    const entry = assetId ? imageCache.get(assetId) : null;
    root.append(card(profile, entry ? entry.image : null, entry ? entry.state : 'missing'));
  }
  const status = document.getElementById('characterLibraryStatus');
  if (status) {
    status.textContent = message.text || (profiles.length + ' character identities saved on this device.');
    status.style.color = message.error ? '#ff9d9d' : '#8fe0a2';
  }
}

// Reads the profiles and the state of each reference image from IndexedDB.
async function reload() {
  profiles = await store.listProfiles();
  imageCache = new Map();
  for (const profile of profiles) {
    for (const assetId of profile.referenceImageIds || []) {
      const image = await store.getImage(assetId);
      const state = await store.imageStatus(assetId);
      imageCache.set(assetId, { image, state });
    }
  }
  if (!profiles.some((profile) => profile.id === selectedId)) selectedId = profiles.length ? profiles[0].id : null;
  render();
}

async function mount() {
  const root = document.getElementById('characterLibrary');
  if (!root) return;
  try {
    const db = await openProjectDb(window.indexedDB);
    store = createCharacterStore(db);
    if (!store.available) { say('Character storage is unavailable in this browser; the library cannot be saved.', true); return; }
    await store.ensureInitialProfiles();
    await store.importLegacyRecords(readLegacy());
    selectedId = readSelected();
    await reload();
    if (selectedId) {
      const found = profiles.find((profile) => profile.id === selectedId);
      if (found) say(found.name + ' is the selected character.');
    }
    window.characterLibrary = {
      reload,
      profiles: () => profiles,
      selected: () => selectedId,
      select: (id) => { selectedId = id; writeSelected(id); render(); },
      store: () => store,
    };
  } catch (error) {
    say('The Character Library could not be opened: ' + (error && error.message ? error.message : 'unknown error'), true);
  }
}

if (typeof document !== 'undefined') mount();
