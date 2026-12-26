// saved-characters.js - "Save this character": keeps the pasted anime code
// under a name in this browser, so it can be loaded again later.
const KEY = 'anime-studio.saved-code.v1';

export function createSavedStore(area) {
  const list = () => {
    try {
      const data = JSON.parse(area.getItem(KEY) || '[]');
      return Array.isArray(data) ? data.filter((x) => x && typeof x.name === 'string' && typeof x.code === 'string') : [];
    } catch (error) { return []; }
  };
  const write = (items) => {
    try { area.setItem(KEY, JSON.stringify(items)); return { ok: true }; }
    catch (error) { return { ok: false, error: 'Could not save: phone storage is full or blocked.' }; }
  };
  return {
    list,
    get: (name) => list().find((x) => x.name === name) || null,
    // Saving under an existing name replaces it.
    save(name, code) {
      const clean = String(name || '').trim();
      if (!clean) return { ok: false, error: 'Write a name first.' };
      if (!String(code || '').trim()) return { ok: false, error: 'The code box is empty. Paste the code first.' };
      return write([...list().filter((x) => x.name !== clean), { name: clean, code: String(code) }]);
    },
    remove: (name) => write(list().filter((x) => x.name !== name)),
  };
}

function setup() {
  const $ = (id) => document.getElementById(id);
  if (!$('saveChar')) return;
  let area = null;
  try { area = window.localStorage; } catch (error) { area = null; }
  const store = createSavedStore(area);
  const say = (text, isError = false) => {
    $('status').textContent = text;
    $('status').className = isError ? 'error' : '';
  };
  const refresh = (selected) => {
    const items = store.list();
    const picker = $('savedList');
    picker.replaceChildren(...items.map((x) => new Option(x.name, x.name)));
    if (selected) picker.value = selected;
    $('savedBox').hidden = !items.length;
  };
  $('saveChar').addEventListener('click', () => {
    const name = $('charName').value.trim();
    if (store.get(name) && !window.confirm('"' + name + '" is already saved. Replace it?')) return;
    const result = store.save(name, $('code').value);
    if (!result.ok) { say(result.error, true); return; }
    refresh(name);
    say('Saved: ' + name);
  });
  // Choosing a saved character loads it and plays it straight away.
  const play = () => {
    const item = store.get($('savedList').value);
    if (!item) return;
    $('code').value = item.code;
    $('charName').value = item.name;
    say('Loaded: ' + item.name);
    $('stop').click();
    const isScript = /function\s+createAnime\s*\(/.test(item.code);
    $(isScript ? 'preview' : 'run').click();
    $('stage').scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  $('loadChar').textContent = '▶ PLAY';
  $('loadChar').addEventListener('click', play);
  $('savedList').addEventListener('change', play);
  $('deleteChar').addEventListener('click', () => {
    const name = $('savedList').value;
    if (!name || !window.confirm('Delete "' + name + '"?')) return;
    store.remove(name);
    refresh();
    say('Deleted: ' + name);
  });
  refresh();
}

if (typeof document !== 'undefined') setup();
