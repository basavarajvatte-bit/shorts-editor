// dialog.js - one small in-app dialog instead of window.confirm().
//
//   const ok = await showDialog({
//     title: 'Clear everything?',
//     message: 'This cannot be undone.',
//     confirmLabel: 'Clear all',
//     danger: true,
//   });
//
// The dialog closes on Cancel, on Confirm, on tapping the dark area around it,
// on the phone's Back button and on the Escape key. It always resolves: true
// for Confirm, false for everything else.

let elements = null;
let current = null;

function build() {
  if (elements) return elements;

  const backdrop = document.createElement('div');
  backdrop.className = 'dialog-backdrop';
  backdrop.id = 'appDialog';
  backdrop.hidden = true;

  const box = document.createElement('div');
  box.className = 'dialog';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'dialogTitle');
  box.setAttribute('aria-describedby', 'dialogMessage');

  const title = document.createElement('h2');
  title.className = 'dialog-title';
  title.id = 'dialogTitle';

  const message = document.createElement('p');
  message.className = 'dialog-message';
  message.id = 'dialogMessage';

  const actions = document.createElement('div');
  actions.className = 'dialog-actions';

  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'btn';
  cancel.id = 'dialogCancel';

  const confirm = document.createElement('button');
  confirm.type = 'button';
  confirm.className = 'btn primary';
  confirm.id = 'dialogConfirm';

  actions.append(cancel, confirm);
  box.append(title, message, actions);
  backdrop.append(box);
  document.body.append(backdrop);

  elements = { backdrop, box, title, message, cancel, confirm };
  return elements;
}

export function showDialog(options = {}) {
  const ui = build();

  // Only one dialog at a time: an open one counts as a cancel.
  if (current) current.close(false);

  ui.title.textContent = options.title || '';
  ui.message.textContent = options.message || '';
  ui.cancel.textContent = options.cancelLabel || 'Cancel';
  ui.confirm.textContent = options.confirmLabel || 'OK';
  ui.confirm.classList.toggle('btn-danger-solid', !!options.danger);
  ui.confirm.classList.toggle('primary', !options.danger);
  ui.message.hidden = !options.message;

  const previousFocus = document.activeElement;
  ui.backdrop.hidden = false;

  return new Promise((resolve) => {
    let done = false;
    let closedByBack = false;

    function cleanup() {
      window.removeEventListener('popstate', onBack);
      document.removeEventListener('keydown', onKey);
      ui.cancel.removeEventListener('click', onCancel);
      ui.confirm.removeEventListener('click', onConfirm);
      ui.backdrop.removeEventListener('click', onBackdrop);
    }

    function close(result) {
      if (done) return;
      done = true;
      cleanup();
      ui.backdrop.hidden = true;
      current = null;

      // Drop the history entry that made the Back button work. If the user
      // already pressed Back, the entry is gone and we must not go back again.
      if (!closedByBack && window.history.state && window.history.state.appDialog) {
        window.history.back();
      }

      if (previousFocus && typeof previousFocus.focus === 'function') {
        try { previousFocus.focus(); } catch (err) { /* element is gone */ }
      }
      resolve(result);
    }

    function onCancel() { close(false); }
    function onConfirm() { close(true); }

    function onBackdrop(event) {
      if (event.target === ui.backdrop) close(false);
    }

    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(false);
      }
    }

    function onBack() {
      closedByBack = true;
      close(false);
    }

    current = { close };

    ui.cancel.addEventListener('click', onCancel);
    ui.confirm.addEventListener('click', onConfirm);
    ui.backdrop.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onBack);

    // Give the Back button something to close.
    try {
      window.history.pushState({ appDialog: true }, '');
    } catch (err) {
      // A browser that refuses pushState just loses the Back shortcut.
    }

    // Put the keyboard focus on the safe button.
    try { ui.cancel.focus(); } catch (err) { /* ignore */ }
  });
}
