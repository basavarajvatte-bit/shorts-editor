# AnimeScript API v1 — AI + Code Anime Creator

Open `creator.html` (link: "Open AI + Code Anime Creator" on the converter page).

## The workflow

1. Write a story (Hindi, Hinglish or English), pick a duration, tap **GENERATE AI CODE PROMPT**.
2. Tap **COPY PROMPT** and paste it into ChatGPT (or another AI). This app never calls an AI itself.
3. Copy the code the AI returns and paste it into **Paste AI Generated Anime Code**.
4. Tap **VALIDATE CODE**, then **RUN ANIME** (or **PREVIEW ANIME** to loop), **STOP**, and
   **EXPORT VIDEO** to save a WebM file.

## The code contract

```js
function createAnime(api) {
  // runs once: scenes, background, characters, actions
}

function renderAnime(ctx, time, api) {
  api.drawScene(ctx, time);   // draws the whole frame for that time
}
```

`time` is seconds from 0 to the chosen duration. Everything is drawn from the
time value, so a frame is always the same for the same `time`.

## api functions

| function | example | what it does |
|---|---|---|
| createScene | `api.createScene('S1', { start: 0, end: 5 })` | adds a scene with its time range |
| createBackground | `api.createBackground({ sky: ['#87ceeb', '#e0f7ff'], ground: '#6ab04c', hills: true })` | sky gradient, ground colour, optional hills |
| createCharacter | `api.createCharacter({ name: 'Ravi', skin: '#f2c9a0', hair: '#222', shirt: '#e74c3c', pants: '#34495e', x: 0.35, scale: 1 })` | adds a character; `x` is 0..1 across the frame |
| setExpression | `api.setExpression('Ravi', 'happy')` | neutral, happy, sad, angry, surprised, scared, crying |
| setPose | `api.setPose('Ravi', 'walking')` | standing, walking, running, jumping, sitting, turning, looking_left, looking_right, talking, waving |
| moveCharacter | `api.moveCharacter('Ravi', { fromX: 0.2, toX: 0.7, start: 0, end: 4 })` | moves a character across the frame |
| speakDialogue | `api.speakDialogue('Ravi', 'Hello!', 1, 3)` | speech bubble for a time range |
| drawText | `api.drawText('Scene 1', 0.5, 0.1)` | on-screen text at a 0..1 position |
| camera | `api.camera({ zoom: 1.2, x: 0.5, y: 0.5, start: 0, end: 4 })` | zoom / pan |
| transition | `api.transition('fade', 2.5)` | fades to black around a time |
| drawScene | `api.drawScene(ctx, time)` | draws the whole frame |

## Sample code

Four complete samples are built in (buttons **Sample 1/2/3/4**; Sample 4 is also the **LOAD HANUMAN SAMPLE** button on the main page):

1. One character talking.
2. Two characters having a conversation.
3. A hero who walks, meets a monster, jumps and runs away.
4. **Hanuman Ji — Full Body Flying Animation** (10 s): crown, tilak, ears, necklace, dhoti, gada, waving tail, flowing scarf, clouds, sun, golden aura, camera drift — all drawn from `time` with plain `ctx` calls.

They are also in `js/anime/anime-script.js` (`SAMPLE_CODE`) and the tests run them
through `validateCode()`.

## Security

The pasted code runs inside `<iframe sandbox="allow-scripts">` — a different
origin with no access to this page, its storage or cookies. It only talks to the
page through `postMessage`, sending back rendered frames or an error message.
Before the sandbox starts, `validateCode()` also refuses `fetch`, `XMLHttpRequest`,
`eval`, `new Function`, `document.`, `localStorage` and `import(`.

## Known limitations

- Dialogue is on-screen text (speech bubbles). **No voice audio is generated.**
- The export is a WebM video (VP9) made with MediaRecorder; there is no MP4 here.
- Drawing is procedural (Canvas 2D shapes): a friendly cartoon look, not
  hand-drawn anime art.
- `api.createScene` records the scene name and times; the renderer currently
  draws one continuous scene (scenes are not cross-faded automatically).
