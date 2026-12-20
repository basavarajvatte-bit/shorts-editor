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
//
// History care: opening a dialog pushes one history entry so the Back button
// has something to close. Closing it calls history.back(), and that fires a
// popstate event a moment LATER. To stop that late event from closing a dialog
// that was opened in the meantime, a close is not finished until its popstate
// arrives (or 300 ms pass), and showDialog() waits for that before opening.

let elements = null;
let session = null;          // the open dialog: { close }
let closing = Promise.resolve(); // resolves when the last close is fully done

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

// A unique mark for our own history entry, so we never react to someone else's
// popstate event.
function makeToken() {
  return 'dialog-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}

// Close the dialog that is open, as if Cancel was tapped. Used when something
// finishes behind the dialog (an export, for example).
export function closeDialog() {
  const wasOpen = !!session;
  if (session) session.close(false);
  return wasOpen; // true only when there was a dialog to close
}

export async function showDialog(options = {}) {
  // 1. An open dialog counts as a cancel.
  if (session) session.close(false);

  // 2. Never open a new dialog while an old one is still removing its history
  //    entry: its popstate would arrive and close the new one.
  await closing;

  const ui = build();

  ui.title.textContent = options.title || '';
  ui.message.textContent = options.message || '';
  ui.cancel.textContent = options.cancelLabel || 'Cancel';
  ui.confirm.textContent = options.confirmLabel || 'OK';
  ui.confirm.classList.toggle('btn-danger-solid', !!options.danger);
  ui.confirm.classList.toggle('primary', !options.danger);
  ui.message.hidden = !options.message;

  const previousFocus = document.activeElement;
  const token = makeToken();
  ui.backdrop.hidden = false;

  return new Promise((resolve) => {
    let done = false;
    let entryAdded = false;
    let finished;

    function removeListeners() {
      window.removeEventListener('popstate', onBackPressed);
      document.removeEventListener('keydown', onKey);
      ui.cancel.removeEventListener('click', onCancel);
      ui.confirm.removeEventListener('click', onConfirm);
      ui.backdrop.removeEventListener('click', onBackdrop);
    }

    // Waits for our own history.back() to land, or 300 ms, whichever is first.
    function removeHistoryEntry() {
      if (!entryAdded || !window.history.state || window.history.state.appDialog !== token) {
        return Promise.resolve();
      }
      return new Promise((finish) => {
        let settled = false;

        function complete() {
          if (settled) return;
          settled = true;
          window.removeEventListener('popstate', onOurBack);
          clearTimeout(timer);
          finish();
        }

        // Only our own history.back() can fire this while we listen.
        function onOurBack() {
          complete();
        }

        const timer = setTimeout(complete, 300);
        window.addEventListener('popstate', onOurBack);

        try {
          window.history.back();
        } catch (err) {
          complete();
        }
      });
    }

    function close(result) {
      if (done) return finished;
      done = true;
      removeListeners();
      ui.backdrop.hidden = true;
      session = null;

      const removing = removeHistoryEntry();
      finished = removing.then(() => {
        if (previousFocus && typeof previousFocus.focus === 'function') {
          try { previousFocus.focus(); } catch (err) { /* element is gone */ }
        }
        resolve(result);
      });
      closing = finished;
      return finished;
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

    // The phone's Back button: only counts when our own entry has gone.
    function onBackPressed() {
      if (window.history.state && window.history.state.appDialog === token) return;
      close(false);
    }

    session = { close };

    ui.cancel.addEventListener('click', onCancel);
    ui.confirm.addEventListener('click', onConfirm);
    ui.backdrop.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onBackPressed);

    // Give the Back button something to close.
    try {
      window.history.pushState({ appDialog: token }, '');
      entryAdded = true;
    } catch (err) {
      entryAdded = false;
    }

    // Put the keyboard focus on the safe button.
    try { ui.cancel.focus(); } catch (err) { /* ignore */ }
  });
}
