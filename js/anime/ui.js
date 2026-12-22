// ui.js - the small pieces of the page: swatches, toggles, the status line.
// No drawing and no timing here, so it can be tested on its own.

export const HAIR_COLOURS = ['#f2a0c0', '#ffd24a', '#8fd3ff', '#b39dff', '#9fe6a0', '#ff9f6b'];
export const EYE_COLOURS = ['#3fb8c8', '#7a5cff', '#4fbf6a', '#ff8f4a', '#d158a0', '#5b6b8c'];

function el(id) {
  return document.getElementById(id);
}

// Builds a row of colour buttons.
export function buildSwatches(container, colours, current, onPick) {
  if (!container) return;
  container.replaceChildren();
  for (const colour of colours) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'swatch';
    button.style.background = colour;
    button.setAttribute('aria-label', 'Colour ' + colour);
    button.setAttribute('aria-pressed', colour === current ? 'true' : 'false');
    button.addEventListener('click', () => {
      for (const other of container.querySelectorAll('.swatch')) {
        other.setAttribute('aria-pressed', other === button ? 'true' : 'false');
      }
      onPick(colour);
    });
    container.append(button);
  }
}

// A two-state button that shows which state it is in.
export function setToggle(button, on, onText, offText) {
  if (!button) return;
  button.setAttribute('aria-pressed', on ? 'true' : 'false');
  if (onText && offText) button.textContent = on ? onText : offText;
}

// One button in a group of three, for the background choice.
export function selectOne(buttons, active) {
  for (const button of buttons) {
    if (!button) continue;
    button.setAttribute('aria-pressed', button === active ? 'true' : 'false');
  }
}

export function setStatus(text, tone) {
  const node = el('status');
  if (!node) return;
  node.textContent = text;
  node.style.color = tone === 'bad' ? 'var(--bad)' : tone === 'ok' ? 'var(--ok)' : '';
}

export function setTimeLabel(seconds) {
  const node = el('timeOut');
  if (node) node.textContent = (Math.round(seconds * 10) / 10).toFixed(1) + ' s';
}
