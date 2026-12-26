// story-understanding.js - reads a story (Hindi, Hinglish or English) and pulls
// out the characters, actions, emotions, locations and dialogue.
// This is RULE-BASED parsing: no language model is running.

export const LOCATION_WORDS = [
  { id: 'forest', words: ['jungle', 'forest', 'jangal', 'van', 'ban'], env: 'forest', light: 'day' },
  { id: 'home', words: ['ghar', 'home', 'house', 'kamra', 'room', 'makaan'], env: 'livingRoom', light: 'warmIndoor' },
  { id: 'outdoor', words: ['bahar', 'bahar', 'outside', 'street', 'sadak', 'road', 'bahar ki'], env: 'countryside', light: 'day' },
  { id: 'market', words: ['bazaar', 'bazar', 'market', 'dukaan', 'shop'], env: 'indianCity', light: 'day' },
  { id: 'school', words: ['school', 'vidyalaya', 'pathshala'], env: 'school', light: 'day' },
  { id: 'classroom', words: ['classroom', 'class'], env: 'classroom', light: 'warmIndoor' },
  { id: 'hospital', words: ['hospital', 'aspatal', 'clinic'], env: 'bedroom', light: 'coolIndoor' },
  { id: 'village', words: ['village', 'gaon', 'gaanv'], env: 'indianVillage', light: 'goldenHour' },
  { id: 'city', words: ['city', 'sheher', 'shahar', 'nagar'], env: 'indianCity', light: 'day' },
  { id: 'temple', words: ['temple', 'mandir', 'mandir'], env: 'temple', light: 'goldenHour' },
  { id: 'station', words: ['station', 'railway', 'platform'], env: 'railway', light: 'day' },
  { id: 'mountains', words: ['mountain', 'pahad', 'pahar', 'hill'], env: 'mountains', light: 'day' },
  { id: 'river', words: ['river', 'nadi', 'nadiya', 'ghat'], env: 'river', light: 'day' },
  { id: 'lake', words: ['lake', 'jheel', 'talab', 'sea', 'samudra'], env: 'lake', light: 'day' },
  { id: 'castle', words: ['castle', 'mahal', 'qila', 'kilaa'], env: 'castle', light: 'day' },
];

export const ACTION_WORDS = [
  { pose: 'run', words: ['bhaag', 'bhag', 'bhaaga', 'bhaagi', 'daud', 'run', 'running', 'ran', 'fled'] },
  { pose: 'walk', words: ['chal', 'chala', 'chali', 'ja raha', 'ja rahi', 'gaya', 'gayi', 'nikla', 'nikli', 'walk', 'walking', 'went', 'goes'] },
  { pose: 'jump', words: ['kood', 'kuda', 'jump', 'jumped', 'leap'] },
  { pose: 'sitChair', words: ['baith', 'baitha', 'baithi', 'baithe', 'sit', 'sitting', 'sat'] },
  { pose: 'bow', words: ['jhuk', 'bow', 'bowed', 'pranam'] },
  { pose: 'wave', words: ['haath hilaya', 'wave', 'waved', 'bye', 'alvida'] },
  { pose: 'point', words: ['ishara', 'point', 'pointed', 'dikha'] },
  { pose: 'talk', words: ['bola', 'boli', 'kaha', 'kahi', 'said', 'says', 'speaks', 'asked', 'pucha', 'puchha', 'jawab', 'replied'] },
  { pose: 'listen', words: ['suna', 'sun', 'listen', 'listened', 'heard'] },
  { pose: 'think', words: ['soch', 'socha', 'sochi', 'think', 'thought', 'wondered'] },
  { pose: 'fear', words: ['dar', 'dara', 'dari', 'darr', 'fear', 'scared', 'afraid'] },
  { pose: 'laugh', words: ['hans', 'hansa', 'hansi', 'laugh', 'laughed', 'smiled', 'muskuraya'] },
  { pose: 'surprised', words: ['achanak', 'chaunk', 'surprised', 'shocked', 'suddenly'] },
  { pose: 'angry', words: ['gussa', 'gusse', 'angry', 'naraaz'] },
  { pose: 'sad', words: ['dukh', 'udaas', 'rona', 'roti', 'roya', 'cry', 'cried', 'crying', 'sad'] },
  { pose: 'reach', words: ['badha', 'reach', 'reached', 'extend'] },
  { pose: 'pickUp', words: ['utha', 'uthaya', 'pick', 'picked'] },
  { pose: 'push', words: ['dhakka', 'push', 'pushed'] },
  { pose: 'pull', words: ['kheench', 'pull', 'pulled'] },
  { pose: 'defend', words: ['bachao', 'defend', 'protect', 'shield'] },
];

export const EMOTION_WORDS = [
  { expression: 'scared', words: ['dar', 'dara', 'darr', 'fear', 'scared', 'afraid', 'khatarnaak'] },
  { expression: 'sad', words: ['dukh', 'udaas', 'sad', 'unhappy', 'rona', 'roti'] },
  { expression: 'crying', words: ['roya', 'rone lagi', 'cry', 'cried', 'crying', 'aansu'] },
  { expression: 'angry', words: ['gussa', 'gusse', 'angry', 'naraaz'] },
  { expression: 'surprised', words: ['achanak', 'chaunk', 'surprised', 'shocked', 'suddenly'] },
  { expression: 'happy', words: ['khush', 'happy', 'khushi', 'smile', 'muskuraya'] },
  { expression: 'laugh', words: ['hans', 'hansa', 'hansi', 'laugh', 'laughed'] },
  { expression: 'calm', words: ['shaant', 'calm', 'shanti', 'aaram'] },
];

const WEATHER_WORDS = [
  { weather: 'rain', words: ['baarish', 'barish', 'rain', 'raining'] },
  { weather: 'snow', words: ['baraf', 'barf', 'snow', 'snowing'] },
  { weather: 'fog', words: ['dhund', 'fog', 'mist'] },
];
const TIME_WORDS = [
  { lighting: 'night', words: ['raat', 'night', 'raat ko'] },
  { lighting: 'sunset', words: ['shaam', 'sunset', 'evening'] },
  { lighting: 'morning', words: ['subah', 'morning', 'savere'] },
  { lighting: 'goldenHour', words: ['dopahar', 'afternoon'] },
];

// Words that are never character names even when capitalised.
const STOP_NAMES = new Set(['the', 'a', 'an', 'he', 'she', 'they', 'it', 'we', 'i', 'then', 'suddenly', 'after',
  'later', 'once', 'one', 'two', 'in', 'on', 'at', 'when', 'while', 'but', 'and', 'so', 'his', 'her', 'their',
  'ek', 'woh', 'wo', 'usne', 'uska', 'uski', 'achanak', 'baad', 'mein', 'me', 'aur', 'phir', 'fir', 'lekin',
  'jab', 'ki', 'ka', 'ke', 'ko', 'se', 'ne', 'tha', 'thi', 'the', 'raha', 'rahi', 'gaya', 'gayi', 'din',
  'use', 'usko', 'unhe', 'unhone', 'apne', 'apni', 'apna', 'mera', 'tera', 'sher', 'aaya', 'aayi', 'gaye', 'kuch', 'kabhi', 'phir', 'baad',
  'tum', 'main', 'mai', 'aap', 'hum', 'mujhe', 'mujhko', 'tumhe', 'tumko', 'humein', 'sabko', 'kisko', 'jisko', 'usko', 'isko', 'haan', 'nahi', 'nahin', 'kya', 'kahan', 'kaise', 'kab', 'kyun', 'achha', 'acha', 'hello', 'hi', 'wait', 'okay', 'ok', 'yes', 'no', 'please', 'thanks', 'sorry', 'look', 'come', 'let', 'well', 'oh', 'ah', 'bhai', 'yaar',
  'aaj', 'kal', 'parso', 'bahar', 'andar', 'ghar', 'park', 'jungle', 'school', 'classroom', 'bazaar', 'sadak',
  'kamra', 'garden', 'market', 'city', 'village', 'rain', 'morning', 'evening', 'night', 'sky', 'sun', 'moon',
  'baarish', 'barish', 'subah', 'raat', 'shaam', 'dhoop', 'hawa', 'aasman', 'mausam', 'paani', 'phool', 'ped']);

export function splitSentences(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .split(/(?<=[.!?।]["'”’]?)\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

function words(sentence) {
  return sentence.toLowerCase().replace(/[^a-z0-9\u0900-\u097f ]/g, ' ').split(/\s+/).filter(Boolean);
}

// Finds the location words in a sentence (first match wins).
export function findLocation(sentence) {
  const low = ' ' + sentence.toLowerCase() + ' ';
  for (const loc of LOCATION_WORDS) {
    for (const word of loc.words) {
      if (low.includes(' ' + word + ' ') || low.includes(word)) return loc;
    }
  }
  return null;
}

export function findLocations(sentence) {
  const low = ' ' + sentence.toLowerCase().replace(/[^a-z0-9\u0900-\u097f ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const found = [];
  for (const loc of LOCATION_WORDS) {
    for (const word of loc.words) {
      if (low.includes(' ' + word + ' ')) {
        if (!found.some((f) => f.id === loc.id)) found.push(loc);
        break;
      }
    }
  }
  return found;
}

export function findAction(sentence) {
  const low = sentence.toLowerCase();
  for (const action of ACTION_WORDS) {
    for (const word of action.words) {
      if (low.includes(word)) return action.pose;
    }
  }
  return null;
}

export function findEmotion(sentence) {
  const low = sentence.toLowerCase();
  for (const emotion of EMOTION_WORDS) {
    for (const word of emotion.words) {
      if (low.includes(word)) return emotion.expression;
    }
  }
  return null;
}

export function findWeather(sentence) {
  const low = sentence.toLowerCase();
  for (const w of WEATHER_WORDS) if (w.words.some((word) => low.includes(word))) return w.weather;
  return null;
}

export function findTimeLighting(sentence) {
  const low = sentence.toLowerCase();
  for (const t of TIME_WORDS) if (t.words.some((word) => low.includes(word))) return t.lighting;
  return null;
}

// Character names: capitalised words that are not stop words. Names that show
// up more than once, or right after a Hindi postposition, count more strongly.
export function extractNames(text) {
  const sentences = splitSentences(text);
  const counts = new Map();
  for (const sentence of sentences) {
    // in a script line ("Rahul: ...") only the part before the colon has names
    const script = String(sentence).match(/^([^:]{1,30}):\s*(.+)$/);
    const scan = script ? script[1] : sentence;
    const tokens = scan.split(/[\s,;:!?."'()]+/).filter(Boolean);
    tokens.forEach((token, index) => {
      if (!/^[A-Z][a-zA-Z]{1,}$/.test(token) && !/^[\u0900-\u097f]{2,}$/.test(token)) return;
      const low = token.toLowerCase();
      if (STOP_NAMES.has(low)) return;
      const prev = index > 0 ? tokens[index - 1].toLowerCase() : '';
      const strong = ['ne', 'ko', 'se', 'ka', 'ki', 'ke', 'aur'].includes(prev);
      counts.set(token, (counts.get(token) || 0) + (strong ? 2 : 1));
    });
  }
  const names = Array.from(counts.entries())
    .filter(([, score]) => score >= 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name);
  // a capitalised word that is not a stop word counts as a name, even once
  return names;
}

// A story can describe a person without naming them ("ek ladki daudti hai").
// Those common nouns become the character name only when no real name exists.
export const PERSON_WORDS = ['ladki', 'ladka', 'aadmi', 'aurat', 'baccha', 'bacchi', 'budha', 'budhi',
  'girl', 'boy', 'man', 'woman', 'child', 'lady', 'guy', 'hero', 'heroine'];

export function findPeople(text) {
  const low = String(text || '').toLowerCase();
  const out = [];
  for (const word of PERSON_WORDS) {
    if (new RegExp('\\b' + word + '\\b').test(low)) {
      const cap = word.charAt(0).toUpperCase() + word.slice(1);
      if (!out.includes(cap)) out.push(cap);
    }
  }
  return out;
}

// Pulls one dialogue line out of a sentence, if there is one.
export function findDialogue(sentence, names) {
  // script style:  Rahul: "Tum yahan kaise aaye?"
  const script = String(sentence).match(/^([A-Za-z\u0900-\u097f][A-Za-z\u0900-\u097f .'-]{0,30}?)\s*:\s*(.+)$/);
  if (script) {
    const text = script[2].trim().replace(/^["“'‘]+|["”'’]+$/g, '').trim();
    if (text) return { speaker: script[1].trim(), text };
  }
  const low = sentence.toLowerCase();
  const speechWords = ['bola', 'boli', 'kaha', 'kahi', 'kehta', 'kehti', 'kehte', 'bolta', 'bolti', 'bolte', 'said', 'says', 'asked', 'pucha', 'puchha', 'replied', 'replies', 'jawab'];
  const hasSpeech = speechWords.some((w) => low.includes(w));
  const quote = sentence.match(/["“'‘](.+?)["”'’]/);
  if (!hasSpeech && !quote) return null;

  // speaker: the name closest before the speech word (or before the quote)
  const speechAt = Math.min(...speechWords.map((w) => {
    const at = low.indexOf(w);
    return at < 0 ? Infinity : at;
  }));
  let text = '';
  if (quote) text = quote[1].trim();
  else {
    const tail = sentence.slice(speechAt);
    let after = tail.replace(/^[^,:]*[,:]\s*/, '');
    if (after === tail) {
      // "bolta hai ki main kal aaunga" - the quote starts after "ki"/"that"
      const ki = tail.match(/^.*?\b(?:ki|that)\s+(.+)$/i);
      if (ki) after = ki[1];
    }
    text = after.replace(/^["“'‘]+|["”'’]+$/g, '').trim();
  }
  if (!text) return null;

  let speaker = null;
  let best = -1;
  for (const name of names) {
    const at = sentence.indexOf(name);
    if (at < 0 || at >= (speechAt === Infinity ? sentence.length : speechAt) || at <= best) continue;
    // "Rahul Mohan se kehta hai" - the name before "se"/"ko" is the listener.
    const afterName = sentence.slice(at + name.length);
    if (/^\s*(se|ko)\b/i.test(afterName)) continue;
    best = at;
    speaker = name;
  }
  // No guessed speaker: a neutral subtitle is better than a wrong name.
  return { speaker, text };
}

// The whole analysis: sentences -> events, plus the character list.
export function understandStory(text) {
  const source = String(text || '').trim();
  if (!source) return { ok: false, error: 'Write a story first.', events: [], names: [] };
  const found = extractNames(source);
  const names = found.length ? found : findPeople(source);
  const sentences = splitSentences(source);
  const events = [];
  sentences.forEach((sentence, index) => {
    const dialogue = findDialogue(sentence, names);
    const present = names.filter((name) => new RegExp('\\b' + name + '\\b', 'i').test(sentence));
    const narration = sentence.replace(/["“][^"”]*["”]/g, ' ');
    const locs = findLocations(narration);
    const base = {
      index,
      text: sentence,
      characters: present,
      action: findAction(narration),
      emotion: findEmotion(narration),
      weather: findWeather(narration),
      lighting: findTimeLighting(narration),
      dialogue,
    };
    if (locs.length > 1) {
      // "ghar se nikla aur bazaar gaya" is two beats: home, then the market
      events.push({ ...base, location: locs[0].id, text: sentence, split: 0 });
      events.push({ ...base, location: locs[1].id, text: sentence, split: 1, dialogue: null });
    } else {
      events.push({ ...base, location: locs.length ? locs[0].id : null });
    }
  });
  return { ok: true, text: source, names, events, sentences: sentences.length, engine: 'rule-based' };
}
