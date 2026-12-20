// history.js - the undo / redo stack.
// Pure: it only stores snapshots and hands them back. No DOM, no project data.

export const DEFAULT_LIMIT = 50;

export function createHistory(limit = DEFAULT_LIMIT) {
  const max = Math.max(1, Number(limit) || DEFAULT_LIMIT);
  const past = [];   // snapshots from before each change, oldest first
  const future = []; // snapshots taken back by undo, newest last

  return {
    // Remember the state before a change. A new change forgets the redo list.
    push(snapshot) {
      past.push(snapshot);
      if (past.length > max) past.shift();
      future.length = 0;
    },

    // Step back: keeps the state we are leaving so redo can return to it.
    undo(current) {
      if (!past.length) return null;
      future.push(current);
      if (future.length > max) future.shift();
      return past.pop();
    },

    // Step forward again.
    redo(current) {
      if (!future.length) return null;
      past.push(current);
      if (past.length > max) past.shift();
      return future.pop();
    },

    canUndo() {
      return past.length > 0;
    },

    canRedo() {
      return future.length > 0;
    },

    // How many steps back are available (used by the tests).
    undoCount() {
      return past.length;
    },

    redoCount() {
      return future.length;
    },

    clear() {
      past.length = 0;
      future.length = 0;
    },
  };
}
