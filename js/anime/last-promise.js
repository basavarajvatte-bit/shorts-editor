// last-promise.js - the Aarav-Meera demonstration of Anime Studio 2.0 Phase 3:
// "The Last Promise", a rooftop at sunset.
//
// It is a normal production plan (production-format.js, version 1). The two
// characters are the saved Character Library profiles 'aarav' and 'meera', so
// the manifest, the shot graph and every shot name the same stable ids.
//
// Honest limits of this demo:
//   - the renderer draws its own vector characters with the library colours;
//     an imported reference photo is reference-only, it is not drawn
//   - the renderer has no rooftop scene; the 'sunset' environment is used

export const LAST_PROMISE_TITLE = 'The Last Promise';

export const LAST_PROMISE_STORY = 'Rooftop at sunset. Aarav and Meera say goodbye. '
  + 'Meera has to leave; Aarav asks her to stay; she promises the promise never breaks.';

export const LAST_PROMISE_PLAN = {
  version: 1,
  title: LAST_PROMISE_TITLE,
  characters: [
    { id: 'aarav', name: 'Aarav', hair: '#171421', outfit: '#253e70', skin: '#d9a078', eye: '#3fb8c8' },
    { id: 'meera', name: 'Meera', hair: '#38251e', outfit: '#9b456c', skin: '#f5d1b8', eye: '#3fb8c8' },
  ],
  scenes: [
    {
      id: 'S1', start: 0, background: 'sunset',
      shots: [
        {
          id: 'S1A', shot: 'wide', duration: 3,
          characters: [
            { characterId: 'aarav', action: 'idle', expression: 'sad', start: 0, duration: 3 },
            { characterId: 'meera', action: 'idle', expression: 'sad', start: 0, duration: 3 },
          ],
        },
        {
          id: 'S1B', shot: 'medium', duration: 3,
          characters: [
            { characterId: 'meera', action: 'talk', expression: 'sad', start: 0, duration: 3, dialogue: 'Aarav... mujhe jaana hoga.' },
            { characterId: 'aarav', action: 'look_left', expression: 'surprised', start: 0.5, duration: 2.5 },
          ],
        },
      ],
    },
    {
      id: 'S2', start: 6, background: 'sunset',
      shots: [
        {
          id: 'S2A', shot: 'medium', duration: 3,
          characters: [
            { characterId: 'aarav', action: 'talk', expression: 'sad', start: 0, duration: 3, dialogue: 'Please Meera, ek baar ruk jao.' },
            { characterId: 'meera', action: 'idle', expression: 'crying', start: 0, duration: 3 },
          ],
        },
        {
          id: 'S2B', shot: 'close', duration: 3, transition: 'fade',
          characters: [
            { characterId: 'aarav', action: 'idle', expression: 'happy', start: 0, duration: 3 },
            { characterId: 'meera', action: 'turn', expression: 'happy', start: 1, duration: 2 },
          ],
        },
      ],
    },
  ],
};

// A fresh copy each time, so nothing can change the plan in place.
export function lastPromisePlan() {
  return JSON.parse(JSON.stringify(LAST_PROMISE_PLAN));
}

// The button on the main page: puts the plan in the code box so RUN renders it.
if (typeof document !== 'undefined') {
  const button = document.getElementById('lastPromise');
  if (button) {
    button.addEventListener('click', () => {
      const code = document.getElementById('code');
      if (!code) return;
      code.value = JSON.stringify(LAST_PROMISE_PLAN, null, 1);
      const status = document.getElementById('status');
      if (status) status.textContent = 'The Last Promise loaded: Aarav and Meera from the Character Library. Tap RUN to render.';
    });
  }
}
