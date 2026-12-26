// gemini.js - "story to anime" with the free tier of Google's Gemini API.
// The key is typed by the user, kept only in this browser and sent only to
// Google. The returned code runs in the same sandbox as pasted code.
import { validateCode, unknownApiCalls } from './anime-script.js';

// Tried in order: the next one is used if a model is missing or out of quota.
export const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
const KEY_NAME = 'anime-studio.gemini-key';

export function buildAnimePrompt(story) {
  return [
    'Write JavaScript for a Canvas 2D anime animation of this story:',
    '"""', String(story).trim(), '"""',
    'Define exactly these two functions:',
    "  function createAnime(api) { api.createScene('S1', { start: 0, end: 10 }); }",
    '  function renderAnime(ctx, time, api) { /* draw the whole frame yourself with ctx */ }',
    'Rules:',
    '- The canvas is 1280x720. time is in seconds; every frame depends only on time.',
    '- The end value in createScene is the video length (10 to 12 seconds).',
    '- Draw detailed characters (face, hair, clothes, arms, legs) with outlines and shading, and a detailed background. Animate the movement.',
    '- Keep every character fully inside the frame and keep body parts connected.',
    '- Do not use fetch, XMLHttpRequest, eval, new Function, import, document, localStorage or images.',
    '- The only api function you may call is api.createScene.',
    '- Define any helper functions you use. Return ONLY the code, no explanation.',
  ].join('\n');
}

export function extractCode(text) {
  const raw = String(text || '');
  const fenced = raw.match(/```(?:javascript|js)?\s*\n([\s\S]*?)```/i);
  return (fenced ? fenced[1] : raw).trim();
}

export async function generateAnimeCode(story, key, fetcher = fetch) {
  if (!String(story || '').trim()) return { ok: false, error: 'Pehle apni kahani likho.' };
  if (!String(key || '').trim()) return { ok: false, error: 'Pehle Gemini key daalo (upar wale box mein).' };
  let error = 'Gemini se jawab nahi aaya.';
  for (const model of MODELS) {
    let response;
    let data;
    try {
      response = await fetcher(BASE + model + ':generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': String(key).trim() },
        body: JSON.stringify({ contents: [{ parts: [{ text: buildAnimePrompt(story) }] }], generationConfig: { maxOutputTokens: 32000 } }),
      });
      data = await response.json();
    } catch (e) {
      error = 'Internet ya Gemini se connect nahi hua. Dobara try karo.';
      continue;
    }
    if (!response.ok) {
      const message = (data && data.error && data.error.message) || ('error ' + response.status);
      if (response.status === 429) error = 'Aaj ya is minute ki free limit khatam. Thodi der baad try karo.';
      else error = 'Gemini error: ' + message;
      if ([404, 429, 500, 503].includes(response.status)) continue;
      return { ok: false, error };
    }
    const candidate = (data.candidates || [])[0] || {};
    const parts = (candidate.content && candidate.content.parts) || [];
    const code = extractCode(parts.filter((p) => !p.thought).map((p) => p.text || '').join(''));
    const check = validateCode(code);
    if (candidate.finishReason === 'MAX_TOKENS' || !check.ok || unknownApiCalls(code).length) {
      error = 'AI ka code adhoora ya galat aaya. Button dobara dabao.';
      continue;
    }
    return { ok: true, code, model };
  }
  return { ok: false, error };
}

function setup() {
  const $ = (id) => document.getElementById(id);
  if (!$('aiMake')) return;
  const say = (text, isError = false) => {
    $('status').textContent = text;
    $('status').className = isError ? 'error' : '';
    $('aiStatus').textContent = text;
  };
  try { $('aiKey').value = localStorage.getItem(KEY_NAME) || ''; } catch (e) { /* storage blocked */ }
  $('aiKey').addEventListener('change', () => {
    try {
      const value = $('aiKey').value.trim();
      if (value) localStorage.setItem(KEY_NAME, value); else localStorage.removeItem(KEY_NAME);
    } catch (e) { /* storage blocked: the key stays for this visit only */ }
  });
  $('aiMake').addEventListener('click', async () => {
    $('aiMake').disabled = true;
    say('AI code likh raha hai... 1-2 minute lag sakte hain.');
    const result = await generateAnimeCode($('aiStory').value, $('aiKey').value);
    $('aiMake').disabled = false;
    if (!result.ok) { say(result.error, true); return; }
    $('code').value = result.code;
    say('Code tayyar (' + result.model + '). Video ban raha hai...');
    $('run').click();
  });
}

if (typeof document !== 'undefined') setup();
