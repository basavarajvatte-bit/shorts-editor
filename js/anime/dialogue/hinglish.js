// hinglish.js - Roman Hindi (Hinglish) ko Devanagari mein badalne ki koshish,
// sirf TTS input ke liye. Subtitle text kabhi nahi badalta.

const WORDS = {
  namaste: 'नमस्ते', namaskar: 'नमस्कार', aap: 'आप', tum: 'तुम', kaise: 'कैसे', kaisa: 'कैसा', kaisee: 'कैसी',
  hain: 'हैं', hai: 'है', ho: 'हो', hoon: 'हूँ', hun: 'हूँ', mera: 'मेरा', meri: 'मेरी', mere: 'मेरे',
  naam: 'नाम', aaj: 'आज', hum: 'हम', ek: 'एक', nayi: 'नई', nai: 'नई', kahani: 'कहानी', kahaani: 'कहानी',
  banayenge: 'बनाएंगे', banayenge2: 'बनाएंगे', tumhe: 'तुम्हें', mujhe: 'मुझे', kahan: 'कहाँ', kaha: 'कहा',
  ja: 'जा', rahe: 'रहे', raha: 'रहा', rahi: 'रही', the: 'थे', tha: 'था', thi: 'थी',
  bahut: 'बहुत', pyar: 'प्यार', pyaar: 'प्यार', bharat: 'भारत', kya: 'क्या', saath: 'साथ',
  chaloge: 'चलोगे', chalo: 'चलो', chal: 'चल', nahi: 'नहीं', nahin: 'नहीं', haan: 'हाँ',
  kyun: 'क्यों', kyon: 'क्यों', kaun: 'कौन', kab: 'कब', abhi: 'अभी', phir: 'फिर',
  dost: 'दोस्त', ghar: 'घर', school: 'स्कूल', paani: 'पानी', khana: 'खाना', acha: 'अच्छा', achha: 'अच्छा',
  theek: 'ठीक', thik: 'ठीक', shukriya: 'शुक्रिया', dhanyavad: 'धन्यवाद', alvida: 'अलविदा',
  bhai: 'भाई', yaar: 'यार', sab: 'सब', log: 'लोग', duniya: 'दुनिया', sapna: 'सपना', khush: 'खुश',
};

const HINTS = new Set(Object.keys(WORDS));

// Roman text kitna Hinglish hai? 0..1
export function hinglishScore(text) {
  const words = String(text || '').toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  const hits = words.filter((w) => HINTS.has(w)).length;
  return Number((hits / words.length).toFixed(2));
}

export function looksHinglish(text) {
  const s = String(text || '');
  if (/[\u0900-\u097f]/.test(s)) return false;   // already Devanagari
  return hinglishScore(s) >= 0.4;
}

// Roman -> Devanagari. Known words come from the table; unknown words keep their
// Roman spelling (we never guess wildly). Punctuation and numbers stay as they are.
export function toDevanagari(text) {
  const src = String(text || '');
  let out = '';
  let token = '';
  const flush = () => {
    if (!token) return;
    const key = token.toLowerCase();
    if (WORDS[key]) out += WORDS[key];
    else if (token.length <= 2) out += token;
    else out += token;          // unknown word: keep it, do not invent phonemes
    token = '';
  };
  for (const ch of src) {
    if (/[A-Za-z]/.test(ch)) token += ch;
    else { flush(); out += ch; }
  }
  flush();
  return out;
}

// What should be sent to the TTS engine? The subtitle keeps the original text.
export function speechTextFor(text) {
  const original = String(text || '');
  if (/[\u0900-\u097f]/.test(original)) return { text: original, converted: false, language: 'hi' };
  if (looksHinglish(original)) {
    const dev = toDevanagari(original);
    return { text: dev, converted: dev !== original, language: 'hi' };
  }
  return { text: original, converted: false, language: 'en' };
}
