// story-parser.js - turn a story in Hindi, Hinglish or English into a
// structured screenplay. Pure: no DOM, no network, works offline.
//
// It is a rule-based reader, not an AI model. Every guess is marked as a guess
// in scene.confidence, so the page can show it plainly.

export const SCREENPLAY_VERSION = 1;

// --- vocabulary ---------------------------------------------------------
// Each entry is [pattern, value]. Patterns are matched on a normalised,
// lower-cased sentence; Devanagari is matched as written.

const TIMES = [
  [['subah', 'सुबह', 'morning', 'savere'], 'morning'],
  [['dopahar', 'दोपहर', 'afternoon', 'noon'], 'afternoon'],
  [['shaam', 'शाम', 'evening', 'sandhya'], 'evening'],
  [['raat', 'रात', 'night', 'raatri'], 'night'],
  [['sunrise', 'sooryoday', 'सूर्योदय'], 'sunrise'],
  [['sunset', 'सूर्यास्त'], 'sunset'],
];

const WEATHER = [
  [['baarish', 'बारिश', 'rain', 'rimjhim'], 'rain'],
  [['barf', 'बर्फ', 'snow', 'snowfall'], 'snow'],
  [['dhoop', 'धूप', 'sunny', 'garmi'], 'sunny'],
  [['badal', 'बादल', 'cloudy', 'overcast'], 'cloudy'],
  [['toofan', 'तूफ़ान', 'तूफान', 'storm'], 'storm'],
  [['dhund', 'धुंध', 'fog', 'mist'], 'fog'],
  [['hawa', 'हवा', 'wind', 'breeze'], 'wind'],
];

const LOCATIONS = [
  [['gaon', 'गांव', 'गाँव', 'village'], 'village'],
  [['sadak', 'सड़क', 'road', 'raste', 'street'], 'road'],
  [['ghar', 'घर', 'house', 'home', 'kamra', 'कमरा', 'room'], 'room'],
  [['jungle', 'जंगल', 'forest', 'van'], 'forest'],
  [['pahaad', 'पहाड़', 'mountain', 'pahadi'], 'mountain'],
  [['nadi', 'नदी', 'river', 'talab'], 'river'],
  [['station', 'स्टेशन', 'railway', 'platform'], 'station'],
  [['sheher', 'शहर', 'city', 'town', 'bazaar', 'बाज़ार'], 'city'],
  [['khet', 'खेत', 'field', 'kheton'], 'field'],
  [['registan', 'रेगिस्तान', 'desert', 'ramgarh', 'dusty', 'dune'], 'desert'],
  [['samundar', 'समुद्र', 'beach', 'sea'], 'sea'],
];

const EMOTIONS = [
  [['gussa', 'गुस्सा', 'angry', 'naraz', 'क्रोध'], 'angry'],
  [['dukh', 'दुख', 'sad', 'udaas', 'रोना', 'rona', 'crying'], 'sad'],
  [['khushi', 'खुशी', 'happy', 'muskura', 'मुस्कुरा', 'smile'], 'happy'],
  [['dar', 'डर', 'scared', 'fear', 'dara'], 'scared'],
  [['tension', 'टेंशन', 'तनाव', 'tense', 'worried', 'pareshan'], 'tense'],
  [['hairan', 'हैरान', 'surprised', 'shocked', 'chauka'], 'surprised'],
  [['soch', 'सोच', 'thinking', 'sochta'], 'thinking'],
];

const ACTIONS = [
  [['khada', 'खड़ा', 'standing', 'khade'], 'standing'],
  [['baith', 'बैठ', 'sitting', 'baitha'], 'sitting'],
  [['chal', 'चल', 'walking', 'walk', 'chalta'], 'walking'],
  [['daud', 'दौड़', 'running', 'run', 'bhag'], 'running'],
  [['dekh', 'देख', 'looking', 'dekhta', 'gazing'], 'looking'],
  [['bol', 'बोल', 'said', 'says', 'kehta', 'kaha', 'कहा'], 'talking'],
  [['sunta', 'सुनता', 'listening', 'sun'], 'listening'],
];

const TRANSITIONS = [
  [['phir', 'फिर', 'next', 'then', 'uske baad', 'इसके बाद', 'after that'], 'cut'],
  [['agle din', 'अगले दिन', 'next day', 'later', 'baad mein'], 'cut'],
  [['dheere', 'धीरे', 'slowly', 'fade'], 'fade'],
  [['achanak', 'अचानक', 'suddenly'], 'cut'],
];

const SPEECH_VERBS = ['bola', 'boli', 'kehta', 'kehti', 'kaha', 'kahi', 'said', 'says', 'asked', 'pucha',
  'बोला', 'बोली', 'कहा', 'कहती', 'पूछा', 'chilla', 'चिल्लाया'];

const NOT_NAMES = new Set(['you', 'i', 'he', 'she', 'they', 'we', 'it', 'the', 'a', 'an', 'but', 'and',
  'so', 'then', 'when', 'what', 'why', 'how', 'this', 'that', 'his', 'her', 'their', 'our', 'my',
  'there', 'here', 'one', 'two', 'both', 'later', 'suddenly', 'inside', 'outside',
  // Hindi and Hinglish pronouns and filler words.
  'tum', 'aap', 'woh', 'wo', 'yeh', 'ye', 'main', 'hum', 'uska', 'uski', 'usse', 'apne',
  'doosra', 'pehla', 'bahut', 'kuch', 'sab', 'log', 'aadmi', 'aurat', 'ladka', 'ladki',
  'dost', 'bhai', 'behen', 'maa', 'papa', 'abhi', 'phir', 'achanak', 'dono', 'baad',
  // Words that start an instruction, never a person.
  'create', 'show', 'use', 'end', 'make', 'add', 'include', 'write', 'generate', 'keep',
  'set', 'place', 'give', 'start', 'begin', 'scene', 'scenes', 'dialogue', 'style', 'video',
  'short', 'anime', 'camera', 'lighting', 'background', 'character', 'characters', 'expected',
  'result', 'note', 'duration', 'total', 'approx', 'approximately']);

// Devanagari words that are never a person: pronouns, places, verbs, feelings.
const DEVANAGARI_STOP = new Set(['है', 'हैं', 'था', 'थी', 'थे', 'और', 'तथा', 'वह', 'वो', 'यह', 'ये',
  'मैं', 'हम', 'तुम', 'आप', 'उसकी', 'उसका', 'उसे', 'उनकी', 'उनका', 'उन्होंने', 'इसकी', 'इसका',
  'पर', 'में', 'से', 'को', 'का', 'की', 'के', 'ने', 'भी', 'कुछ', 'सब', 'लोग', 'आदमी', 'औरत',
  'लड़का', 'लड़की', 'दोस्त', 'भाई', 'बहन', 'माँ', 'पिता', 'गांव', 'गाँव', 'शहर', 'पहाड़', 'सड़क',
  'घर', 'जंगल', 'नदी', 'खेत', 'रात', 'दिन', 'शाम', 'सुबह', 'दोपहर', 'बारिश', 'धूप', 'हवा',
  'गुस्से', 'गुस्सा', 'खुशी', 'दुख', 'डर', 'टेंशन', 'कहता', 'कहती', 'बोला', 'बोली', 'खड़ा',
  'खड़ी', 'आते', 'आती', 'बात', 'करता', 'करती', 'कितने', 'कितनी', 'क्या', 'क्यों', 'कहाँ',
  'अपने', 'दोनों', 'फिर', 'अचानक', 'बाद', 'तरफ', 'साथ', 'जब', 'तब', 'एक', 'दो', 'तीन']);

function isDevanagari(word) {
  return /[\u0900-\u097F]/.test(String(word || ''));
}

// True when a word is one of the words this parser already understands, so it
// can never be a character's name.
function isKnownWord(word) {
  const lower = String(word || '').toLowerCase();
  if (DEVANAGARI_STOP.has(String(word || '').replace(/[।,.!?]/g, ''))) return true;
  if (/^(japanese|indian|english|hindi|modern|traditional|rural|urban|cinematic|dramatic)$/.test(lower)) return true;
  if (NOT_NAMES.has(lower)) return true;
  for (const table of [TIMES, WEATHER, LOCATIONS, EMOTIONS, ACTIONS, TRANSITIONS]) {
    for (const [words] of table) {
      if (words.some((entry) => entry.toLowerCase() === lower)) return true;
    }
  }
  return false;
}

const ROLE_WORDS = {
  aadmi: 'man', आदमी: 'man', aadmi2: 'man', ladka: 'boy', लड़का: 'boy', ladki: 'girl', लड़की: 'girl',
  aurat: 'woman', औरत: 'woman', dost: 'friend', दोस्त: 'friend', bhai: 'brother', भाई: 'brother',
  behen: 'sister', बहन: 'sister', maa: 'mother', माँ: 'mother', papa: 'father', पिता: 'father',
  teacher: 'teacher', शिक्षक: 'teacher', doctor: 'doctor', डॉक्टर: 'doctor',
};

const CAMERA_WORDS = [
  [['close', 'paas', 'पास', 'chehra', 'चेहरा', 'face'], 'closeUp'],
  [['door', 'दूर', 'wide', 'chaudi'], 'wide'],
  [['camera', 'कैमरा', 'shot'], 'medium'],
];

// --- helpers ------------------------------------------------------------

function normalise(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// Sentences, keeping the original text of each one.
export function splitSentences(text) {
  const clean = normalise(text);
  if (!clean) return [];

  // Walk the text and only end a sentence outside quotes, so dialogue that
  // contains a full stop or a danda stays in one piece.
  const parts = [];
  let buffer = '';
  let quoted = false;
  for (let index = 0; index < clean.length; index++) {
    const character = clean[index];
    if (character === '"') quoted = !quoted;
    buffer += character;
    if (!quoted && /[.!?।]/.test(character)) {
      const next = clean[index + 1];
      if (next === undefined || next === ' ' || next === '\n') {
        const trimmed = buffer.trim();
        if (trimmed) parts.push(trimmed);
        buffer = '';
        if (next === ' ') index++;
      }
    }
  }
  const tail = buffer.trim();
  if (tail) parts.push(tail);
  return parts.length ? parts : [clean];
}

function findIn(text, table) {
  const lower = text.toLowerCase();
  for (const [words, value] of table) {
    for (const word of words) {
      if (lower.includes(word.toLowerCase())) return value;
    }
  }
  return null;
}

export function detectLanguage(text) {
  const value = String(text || '');
  if (/[\u0900-\u097F]/.test(value)) return 'hi';
  const hinglish = ['hai', 'hain', 'ek', 'aur', 'woh', 'yeh', 'ka', 'ki', 'ko', 'mein', 'par', 'nahi',
    'kya', 'bahut', 'raha', 'rahi', 'gaya', 'gayi', 'apna', 'uska', 'usse', 'bola'];
  const lower = value.toLowerCase();
  let hits = 0;
  for (const word of hinglish) {
    if (new RegExp('\\b' + word + '\\b').test(lower)) hits++;
  }
  return hits >= 2 ? 'hinglish' : 'en';
}

// A name from a capitalised Latin word, or a role word in Hindi/Hinglish.
const TITLE_MARKERS = ['inspired by', 'based on', 'like', 'similar to', 'style of', 'named after'];

// Every name in a sentence, not just the first. "Jai and Veeru" is two people.
export function namesFrom(sentence) {
  const found = [];
  const first = nameFrom(sentence, 0);
  if (first) found.push(first);

  const words = String(sentence || '').split(/\s+/);
  for (let position = 1; position < words.length; position++) {
    if (/-/.test(words[position] || '')) continue;
    const raw = words[position].replace(/['’]s\b/i, '').replace(/[^A-Za-z\u0900-\u097F]/g, '');
    if (!raw) continue;

    // Devanagari has no capital letters, so position and structure decide.
    if (isDevanagari(raw)) {
      if (raw.length < 2 || isKnownWord(raw) || ROLE_WORDS[raw]) continue;
      const before = (words[position - 1] || '').replace(/[^A-Za-z\u0900-\u097F]/g, '');
      const joined = /और|तथा|,|and|aur/i.test(words[position - 1] || '')
        || found.some((name) => name === before);
      if (!joined) continue;
      // "गब्बर सिंह" is one person.
      const lastIndex = found.length - 1;
      if (lastIndex >= 0 && found[lastIndex] === before) {
        found[lastIndex] = found[lastIndex] + ' ' + raw;
        continue;
      }
      if (found.includes(raw)) continue;
      found.push(raw);
      continue;
    }

    if (!/^[A-Z][a-z]{2,}$/.test(raw)) continue;
    if (ROLE_WORDS[raw.toLowerCase()] || isKnownWord(raw)) continue;
    if (found.some((name) => name.toLowerCase().startsWith(raw.toLowerCase()))) continue;
    // A second name usually follows "and", a comma or a verb.
    const before = (words[position - 1] || '').toLowerCase();
    if (!/and|,|with|aur|और/.test(before)) continue;
    found.push(raw);
  }
  return found;
}

function nameFrom(sentence, index) {
  // "inspired by Sholay" names a film, not a character.
  for (const marker of TITLE_MARKERS) {
    const at = sentence.toLowerCase().indexOf(marker);
    if (at >= 0) {
      const after = sentence.slice(at + marker.length).trim();
      if (after) sentence = sentence.slice(0, at) + after.split(/\s+/).slice(1).join(' ');
    }
  }
  // A capitalised word that is not the first word of the sentence is a name.
  const words = sentence.split(/\s+/);
  // From the first word, so "Ravi sits with Sunita" names Ravi.
  for (let position = 0; position < words.length; position++) {
    if (/-/.test(words[position] || '')) continue;
    const word = words[position].replace(/['’]s\b/i, '').replace(/[^A-Za-z\u0900-\u097F]/g, '');
    if (/^[A-Z][a-z]{2,}$/.test(word) && !ROLE_WORDS[word.toLowerCase()] && !isKnownWord(word)) {
      // "Gabbar Singh" is one person, not two.
      const parts = [word];
      for (let next = position + 1; next < words.length; next++) {
        const following = (words[next] || '').replace(/[^A-Za-z\u0900-\u097F]/g, '');
        if (/^[A-Z][a-z]{2,}$/.test(following) && !isKnownWord(following)) parts.push(following);
        else break;
      }
      return parts.join(' ');
    }
  }
  // "Ravi said" at the very start.
  const first = (words[0] || '').replace(/[^A-Za-z\u0900-\u097F]/g, '');
  // A sentence often starts with the person: "Ravi stands in the village."
  if (/^[A-Z][a-z]{2,}$/.test(first) && !isKnownWord(first)) {
    return first;
  }

  // Devanagari has no capital letters, so a sentence that opens with a
  // non-stop word is taken to open with the person: "गब्बर पहाड़ पर खड़ा है।"
  if (isDevanagari(first) && first.length >= 2 && !isKnownWord(first) && !ROLE_WORDS[first]) {
    return first;
  }
  // Hindi and Hinglish: a role word is the character.
  for (const [word, role] of Object.entries(ROLE_WORDS)) {
    if (new RegExp('(^|\\s)' + word + '($|\\s)', 'i').test(sentence)) {
      return role.charAt(0).toUpperCase() + role.slice(1) + ' ' + (index + 1);
    }
  }
  return null;
}

function quoteOf(sentence) {
  const match = sentence.match(/["']([^"']{2,})["']/);
  if (match) return match[1].trim();
  // Hindi dialogue is often written after a dash.
  const dash = sentence.match(/[—–-]\s*(.{3,})$/);
  if (dash && SPEECH_VERBS.some((verb) => sentence.toLowerCase().includes(verb))) return dash[1].trim();
  return null;
}

function cameraFor(sentence, isFirstOfScene) {
  const found = findIn(sentence, CAMERA_WORDS);
  if (found) return found;
  if (isFirstOfScene) return 'wide';
  if (findIn(sentence, EMOTIONS)) return 'closeUp';
  return 'medium';
}

// Lines written as "Veeru: something" are dialogue, not description.
export function extractDialogueLines(text) {
  const lines = String(text || '').split(/\n+/);
  const out = [];
  for (const line of lines) {
    const match = line.match(/^\s*([A-Z][A-Za-z\u0900-\u097F]+(?:\s+[A-Z][A-Za-z\u0900-\u097F]+)?|[\u0900-\u097F]{2,}(?:\s+[\u0900-\u097F]{2,})?)\s*:\s*(.+)$/);
    if (!match) continue;
    const speaker = match[1].trim();
    const said = match[2].trim();
    if (!said || said.length < 2) continue;
    // "Dialogue:" on its own is a heading, not a line.
    if (/^(dialogue|dialogues|lines|script|संवाद)$/i.test(speaker)) continue;
    out.push({ speaker, text: said });
  }
  return out;
}

// "Create a 60-second short", "1 minute", "30 s", "एक मिनट".
export function findRequestedDuration(text) {
  const value = String(text || '').toLowerCase();
  const seconds = value.match(/(\d+(?:\.\d+)?)\s*(?:-|\s)?\s*(?:second|seconds|sec|secs|s)\b/);
  if (seconds) return Math.min(600, Math.max(2, Math.round(Number(seconds[1]))));
  const minutes = value.match(/(\d+(?:\.\d+)?)\s*(?:-|\s)?\s*(?:minute|minutes|min|mins|मिनट)/);
  if (minutes) return Math.min(600, Math.max(2, Math.round(Number(minutes[1]) * 60)));
  if (/(ek|one)\s+minute/.test(value)) return 60;
  return null;
}

function wordsIn(text) {
  return String(text || '').split(/\s+/).filter(Boolean).length;
}

// --- the parser ---------------------------------------------------------

export function parseStory(text, options = {}) {
  const raw = String(text || '').replace(/\r/g, "").trim();
  if (!raw) {
    return { ok: false, errors: ["The story is empty."], screenplay: null };
  }

  const language = options.language || detectLanguage(raw);
  const requestedDuration = options.duration || findRequestedDuration(raw);
  const dialogueLines = extractDialogueLines(raw);

  // The dialogue lines are removed from the narrative so they are not read as
  // description, but they are kept and attached to scenes later.
  const isDialogueLine = (line) => {
    if (/^(dialogue|dialogues|lines|script)\s*:/i.test(line)) return false;
    return /^\s*[A-Z][A-Za-z\u0900-\u097F]+(?:\s+[A-Z][A-Za-z\u0900-\u097F]+)?\s*:/.test(line);
  };

  // Paragraphs are the beats of the story: one paragraph usually means one
  // cinematic moment, so they become scene boundaries.
  const paragraphs = raw.split(/\n\s*\n/)
    .map((block) => block.split(/\n+/).filter((line) => !isDialogueLine(line)).join(" "))
    .map((part) => normalise(part))
    .filter(Boolean);
  const sentences = [];
  for (const paragraph of (paragraphs.length ? paragraphs : [normalise(raw)])) {
    const parts = splitSentences(paragraph);
    parts.forEach((sentence, index) => sentences.push({ sentence, newBeat: index === 0 }));
  }

  const scenes = [];
  const cast = new Map();
  const notes = [];
  let current = null;
  let previousLocation = null;

  const newScene = (reason) => {
    const scene = {
      id: "s" + (scenes.length + 1),
      number: scenes.length + 1,
      sentences: [],
      location: null,
      timeOfDay: null,
      weather: null,
      background: "",
      characters: [],
      actions: [],
      expressions: [],
      dialogue: [],
      camera: "medium",
      lighting: "day",
      sound: [],
      transition: scenes.length === 0 ? "fade" : "cut",
      duration: 4,
      confidence: {},
      notes: [],
      reason,
    };
    scenes.push(scene);
    return scene;
  };

  for (const entry of sentences) {
    const sentence = entry.sentence;
    const location = findIn(sentence, LOCATIONS);
    const time = findIn(sentence, TIMES);
    const transition = findIn(sentence, TRANSITIONS);
    const weather = findIn(sentence, WEATHER);

    let startNew = false;
    let reason = "";
    if (!current) {
      startNew = true;
      reason = "first scene";
    } else if (entry.newBeat && current.sentences.length >= 1) {
      startNew = true;
      reason = "a new part of the story";
    } else if (location && location !== current.location && current.confidence.location === "default") {
      current.location = location;
      current.confidence.location = "explicit";
    } else if (location && location !== current.location) {
      startNew = true;
      reason = "the place changes to " + location;
    } else if (time && current.timeOfDay && time !== current.timeOfDay && current.sentences.length >= 2) {
      startNew = true;
      reason = "the time changes to " + time;
    } else if (transition && current.sentences.length >= 2) {
      startNew = true;
      reason = "the story moves on";
    }

    if (startNew) {
      current = newScene(reason);
      if (location) {
        current.location = location;
        current.confidence.location = "explicit";
      } else if (previousLocation) {
        current.location = previousLocation;
        current.confidence.location = "carried over from the scene before";
        current.notes.push("The place was not said again, so it stays " + previousLocation + ".");
      } else {
        current.location = "village";
        current.confidence.location = "default";
        current.notes.push("No place was named, so a village is used.");
      }
      if (time) {
        current.timeOfDay = time;
        current.confidence.timeOfDay = "explicit";
      } else {
        current.timeOfDay = "day";
        current.confidence.timeOfDay = "default";
      }
    }

    previousLocation = current.location;
    current.sentences.push(sentence);
    if (location) current.location = location;
    if (time) current.timeOfDay = time;
    if (weather) current.weather = weather;

    const names = namesFrom(sentence);
    for (const name of names) {
      let key = name.toLowerCase().replace(/\s+/g, "");
      for (const [existingKey, existing] of cast.entries()) {
        const existingFlat = existing.name.toLowerCase().replace(/\s+/g, "");
        if (existingFlat === key || existingFlat.startsWith(key) || key.startsWith(existingFlat)) {
          key = existingKey;
          break;
        }
      }
      let character = cast.get(key);
      if (!character) {
        character = {
          id: "c" + (cast.size + 1),
          name,
          description: "",
          firstScene: current.number,
          appearances: [],
        };
        cast.set(key, character);
      }
      if (!character.appearances.includes(current.number)) character.appearances.push(current.number);
      if (!current.characters.includes(character.id)) current.characters.push(character.id);
    }
    if (!names.length) { /* nobody named in this sentence */ }

    const action = findIn(sentence, ACTIONS);
    if (action && !current.actions.includes(action)) current.actions.push(action);
    const emotion = findIn(sentence, EMOTIONS);
    if (emotion) current.expressions.push({ character: current.characters[0] || null, emotion });

    const quote = quoteOf(sentence);
    if (quote) {
      const speaker = current.characters[current.characters.length - 1] || current.characters[0] || null;
      current.dialogue.push({ character: speaker, text: quote });
    }

    const camera = cameraFor(sentence, current.sentences.length === 1);
    if (camera) current.camera = camera;

    if (weather === "rain") current.sound.push("rain");
    if (weather === "wind") current.sound.push("wind");
    if (action === "walking" || action === "running") current.sound.push("footsteps");
  }

  // Dialogue written as "Veeru: ..." is attached to a scene where that person
  // is present, in the order it was written.
  const nameToId = new Map();
  for (const character of cast.values()) nameToId.set(character.name.toLowerCase(), character.id);

  for (const line of dialogueLines) {
    let key = line.speaker.toLowerCase().replace(/\s+/g, "");
    for (const [existingKey, existing] of cast.entries()) {
      const existingFlat = existing.name.toLowerCase().replace(/\s+/g, "");
      if (existingFlat === key || existingFlat.startsWith(key) || key.startsWith(existingFlat)) { key = existingKey; break; }
    }
    let character = cast.get(key);
    if (!character) {
      // The speaker was only ever named in the dialogue block: make them real.
      character = { id: "c" + (cast.size + 1), name: line.speaker, description: "", firstScene: 1, appearances: [] };
      cast.set(key, character);
      nameToId.set(character.name.toLowerCase(), character.id);
    }
    const scene = scenes.find((entry) => entry.characters.includes(character.id)) || scenes[scenes.length - 1];
    if (!scene) continue;
    if (!scene.characters.includes(character.id)) scene.characters.push(character.id);
    if (!character.appearances.includes(scene.number)) character.appearances.push(scene.number);
    scene.dialogue.push({ character: character.id, text: line.text });
  }

  // A line that was only a heading ("Dialogue:") leaves an empty scene behind.
  for (let index = scenes.length - 1; index >= 0; index--) {
    const scene = scenes[index];
    const body = scene.sentences.join(' ').replace(/[\s:]+$/g, '');
    if (!scene.characters.length && !scene.dialogue.length && body.length < 24) scenes.splice(index, 1);
  }
  scenes.forEach((scene, index) => { scene.number = index + 1; scene.id = 's' + (index + 1); });

  // Finish each scene.
  for (const scene of scenes) {
    scene.background = [scene.location, scene.timeOfDay, scene.weather].filter(Boolean).join(" · ");
    scene.lighting = scene.timeOfDay === "night" ? "night"
      : scene.timeOfDay === "evening" || scene.timeOfDay === "sunset" ? "golden"
        : scene.timeOfDay === "morning" || scene.timeOfDay === "sunrise" ? "soft"
          : "day";
    if (scene.weather === "rain" || scene.weather === "storm") scene.lighting = "overcast";

    const spoken = scene.dialogue.reduce((total, line) => total + wordsIn(line.text), 0);
    const beats = scene.actions.length + scene.sentences.length;
    scene.duration = Math.max(2, Math.min(20, Math.round(1.5 + spoken / 2.5 + beats * 0.5)));

    if (!scene.characters.length) scene.notes.push("No character was named in this scene.");
    if (scene.confidence.location === "default") scene.notes.push("The place is a guess.");
    scene.sentencesText = scene.sentences.join(" ");
  }

  // If the story asked for a length, spread it over the scenes.
  let total = scenes.reduce((sum, scene) => sum + scene.duration, 0);
  if (requestedDuration && scenes.length) {
    const weights = scenes.map((scene) => Math.max(1, scene.duration));
    const weightSum = weights.reduce((sum, value) => sum + value, 0);
    let given = 0;
    scenes.forEach((scene, index) => {
      const share = index === scenes.length - 1
        ? Math.max(2, requestedDuration - given)
        : Math.max(2, Math.round((requestedDuration * weights[index]) / weightSum));
      scene.duration = Math.min(40, share);
      given += scene.duration;
    });
    total = scenes.reduce((sum, scene) => sum + scene.duration, 0);
    notes.push("The story asked for " + requestedDuration + " s, so the scenes were timed to about " + total + " s.");
  }

  const screenplay = {
    version: SCREENPLAY_VERSION,
    language,
    original: raw,
    title: normalise(raw).split(/[.!?।]/)[0].slice(0, 60),
    requestedDuration: requestedDuration || null,
    characters: [...cast.values()],
    scenes,
    stats: {
      sentences: sentences.length,
      scenes: scenes.length,
      characters: cast.size,
      dialogueLines: scenes.reduce((sum, scene) => sum + scene.dialogue.length, 0),
      seconds: total,
    },
    notes,
  };

  const check = validateScreenplay(screenplay);
  return { ok: check.ok, errors: check.errors, warnings: check.warnings, screenplay };
}

// --- validation ---------------------------------------------------------

const REQUIRED = ['id', 'number', 'duration', 'location', 'timeOfDay', 'background',
  'characters', 'actions', 'expressions', 'dialogue', 'camera', 'lighting', 'sound', 'transition'];

export function validateScreenplay(screenplay) {
  const errors = [];
  const warnings = [];
  if (!screenplay || typeof screenplay !== 'object') {
    return { ok: false, errors: ['There is no screenplay.'], warnings };
  }

  if (!Array.isArray(screenplay.scenes) || !screenplay.scenes.length) {
    errors.push('The screenplay has no scenes.');
  }
  if (!Array.isArray(screenplay.characters)) errors.push('The cast list is missing.');

  const ids = new Set();
  const characterIds = new Set((screenplay.characters || []).map((character) => character.id));

  (screenplay.scenes || []).forEach((scene, index) => {
    for (const key of REQUIRED) {
      if (scene[key] === undefined || scene[key] === null) errors.push('Scene ' + (index + 1) + ' has no ' + key + '.');
    }
    if (ids.has(scene.id)) errors.push('Two scenes share the id ' + scene.id + '.');
    ids.add(scene.id);
    if (scene.number !== index + 1) warnings.push('Scene ' + scene.id + ' is out of order.');
    if (!(scene.duration >= 1 && scene.duration <= 60)) errors.push('Scene ' + scene.id + ' has an odd duration.');
    for (const id of scene.characters || []) {
      if (!characterIds.has(id)) errors.push('Scene ' + scene.id + ' uses an unknown character ' + id + '.');
    }
    for (const line of scene.dialogue || []) {
      if (!line.text || !String(line.text).trim()) errors.push('Scene ' + scene.id + ' has an empty line of dialogue.');
    }
  });

  return { ok: errors.length === 0, errors, warnings };
}

// --- the optional provider interface ------------------------------------

// The rules above are the default. A model can be plugged in later; nothing
// here calls the network, and a key is never stored in this file.
export const RULE_PROVIDER = {
  name: 'built-in rules',
  kind: 'rules',
  online: false,
  parse: (text, options) => parseStory(text, options),
};

export function createStoryProvider(config = {}) {
  const kind = config.kind || 'rules';
  if (kind === 'rules') return RULE_PROVIDER;
  if (kind === 'endpoint') {
    if (!config.endpoint) throw new Error('An endpoint is needed for this provider.');
    return {
      name: config.name || 'your own server',
      kind: 'endpoint',
      online: true,
      // Deliberately not implemented: it would need a server the owner runs.
      async parse() {
        throw new Error('The endpoint provider is not connected yet.');
      },
    };
  }
  throw new Error('Unknown provider: ' + kind);
}
