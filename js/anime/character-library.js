// character-library.js - persistent named character identities for Anime Studio.
const KEY = 'anime-studio.character-library.v1';
const INITIAL = [
  {
    id: 'aarav',
    name: 'Aarav',
    role: 'Main character',
    look: 'Messy black hair, blue jacket/hoodie, white inner shirt, dark backpack.',
    palette: { hair: '#171421', outfit: '#253e70', accent: '#ffffff' },
    personality: ['calm', 'brave', 'determined'],
    reference: 'The Last Promise rooftop reference artwork',
    identityNotes: 'Keep the same black hairstyle, face shape, blue outerwear and backpack across shots.'
  },
  {
    id: 'meera',
    name: 'Meera',
    role: 'Main character',
    look: 'Long flowing brown hair, red scarf, light white/purple outfit, small earrings.',
    palette: { hair: '#38251e', outfit: '#9b456c', accent: '#c92d42' },
    personality: ['kind', 'strong', 'emotional'],
    reference: 'The Last Promise rooftop reference artwork',
    identityNotes: 'Keep the same long brown hairstyle, red scarf, facial features and light outfit across shots.'
  }
];

function read(area) {
  try {
    const value = JSON.parse(area.getItem(KEY) || 'null');
    return Array.isArray(value) ? value : null;
  } catch (error) { return null; }
}

export function createCharacterLibrary(area) {
  return {
    list() {
      const saved = read(area);
      if (saved) return saved;
      area.setItem(KEY, JSON.stringify(INITIAL));
      return INITIAL.map((item) => ({ ...item }));
    },
    get(id) { return this.list().find((item) => item.id === id) || null; },
    save(character) {
      const current = this.list().filter((item) => item.id !== character.id);
      const next = [...current, character];
      area.setItem(KEY, JSON.stringify(next));
      return { ok: true, characters: next };
    }
  };
}

function mount() {
  const root = document.getElementById('characterLibrary');
  if (!root) return;
  let area;
  try { area = window.localStorage; } catch (error) { root.textContent = 'Character storage is unavailable in this browser.'; return; }
  const library = createCharacterLibrary(area);
  const characters = library.list();
  root.replaceChildren();
  for (const character of characters) {
    const card = document.createElement('article');
    card.style.cssText = 'flex:1;min-width:220px;border:1px solid #51466c;border-radius:12px;padding:12px;background:#201b2b';
    const swatch = document.createElement('div');
    swatch.style.cssText = 'height:8px;border-radius:8px;margin-bottom:10px;background:linear-gradient(90deg,' + character.palette.hair + ',' + character.palette.outfit + ',' + character.palette.accent + ')';
    const name = document.createElement('h2');
    name.textContent = character.name;
    name.style.cssText = 'font-size:20px;margin:0 0 4px';
    const role = document.createElement('div');
    role.textContent = character.role + ' · SAVED';
    role.style.cssText = 'font-size:11px;color:#8fe0a2;font-weight:700;margin-bottom:8px';
    const look = document.createElement('p');
    look.textContent = character.look;
    look.style.cssText = 'font-size:13px;margin:0 0 8px;color:#ddd';
    const traits = document.createElement('p');
    traits.textContent = 'Traits: ' + character.personality.join(', ');
    traits.style.cssText = 'font-size:12px;margin:0;color:#bdb4d1';
    card.append(swatch, name, role, look, traits);
    root.append(card);
  }
  const status = document.getElementById('characterLibraryStatus');
  if (status) status.textContent = characters.length + ' character identities saved on this device.';
}

if (typeof document !== 'undefined') mount();
