// design-parser.js - turns a character description (Hindi, Hinglish or English)
// into a character design profile. Pure: no DOM, fully testable.
// Anything the description does not say keeps the documented default; nothing
// is invented at random.

import { createProfile } from './identity.js';

// Each entry: [pattern (lowercase words), value]. The first match wins.
const RULES = {
  age: [
    [['elderly', 'old', 'budha', 'budhe', 'buddha', 'buzurg', 'bujurg', 'dada', 'dadi', 'senior citizen'], 68],
    [['child', 'kid', 'bachcha', 'bacha', 'bacche', 'chhota bachcha'], 10],
    [['teen', 'teenager', 'school', 'schoolgirl', 'schoolboy', 'ladka', 'ladki', 'student', 'kishore', 'kishori'], 15],
    [['young', 'jawaan', 'jawan', 'yuva', 'youth', 'college'], 22],
    [['adult', 'man', 'woman', 'male', 'female', 'aadmi', 'aurat', 'purush', 'mahila'], 28],
  ],
  skin: [
    [['fair', 'gora', 'gore', 'gori', 'light skin', 'pale'], '#ffe0c8'],
    [['wheatish', 'medium skin'], '#e8b98f'],
    [['brown', 'sawla', 'sanwla', 'sawli', 'tan'], '#d9a066'],
    [['dark', 'kala', 'kale', 'kali', 'dusky'], '#a06a3c'],
  ],
  iris: [
    [['blue eye', 'blue eyes', 'neeli aankh', 'nile nayan', 'blue'], '#3b7dd8'],
    [['brown eye', 'brown eyes', 'bhuri aankh', 'brown'], '#8b5a2b'],
    [['green eye', 'green eyes', 'hari aankh', 'green'], '#2f8f6a'],
    [['black eye', 'black eyes', 'kaali aankh', 'black'], '#1c1c22'],
    [['red eye', 'red eyes', 'laal aankh', 'red'], '#c0392b'],
    [['golden eye', 'golden eyes', 'amber eye', 'amber eyes', 'golden'], '#c98b1e'],
    [['violet eye', 'purple eye', 'purple eyes', 'violet'], '#7a4ad0'],
    [['grey eye', 'gray eye', 'grey eyes', 'gray eyes'], '#7f8c9a'],
  ],
  eyeShape: [
    [['big eye', 'big eyes', 'badi aankhein', 'bade nayan', 'large eyes'], 'round'],
    [['almond', 'badam'], 'almond'],
    [['sharp eye', 'sharp eyes', 'teekhi aankh', 'narrow eyes'], 'sharp'],
    [['small eye', 'small eyes', 'chhoti aankh'], 'almond'],
  ],
  browShape: [
    [['thick brow', 'thick brows', 'moti bhaunh'], 'straight'],
    [['arched brow', 'arched brows', 'curved brow'], 'arched'],
    [['soft brow', 'soft brows'], 'soft'],
  ],
  mouthShape: [
    [['wide smile', 'wide mouth', 'badi muskaan'], 'wide'],
  ],
  hairStyle: [
    [['twin tail', 'twin tails', 'twintail', 'twintails', 'do choti'], 'twintails'],
    [['ponytail', 'pony tail', 'choti', 'bandhi hui'], 'ponytail'],
    [['spiky', 'spikey', 'kante', 'chhote kante'], 'spiky'],
    [['wavy', 'leherdar', 'ghunghrale nahi'], 'wavy'],
    [['curly', 'ghunghrale', 'ghumavdar'], 'curly'],
    [['layered', 'layer'], 'layered'],
    [['medium hair', 'medium length', 'medium'], 'layered'],
    [['short hair', 'short', 'chhote baal', 'chhota baal'], 'short'],
    [['long hair', 'long', 'lambe baal', 'lamba baal'], 'long'],
  ],
  hairColor: [
    [['white hair', 'silver hair', 'grey hair', 'gray hair', 'safed baal', 'safed'], '#e8e8ee'],
    [['blonde', 'golden hair', 'yellow hair', 'sunheri', 'sunehre'], '#c9a227'],
    [['red hair', 'laal baal', 'red'], '#b03a2e'],
    [['brown hair', 'bhure baal', 'brown'], '#5a3a22'],
    [['blue hair', 'neele baal', 'blue'], '#2f5fd0'],
    [['pink hair', 'gulabi baal', 'pink'], '#e06a9a'],
    [['black hair', 'kaale baal', 'kala baal', 'black'], '#1c1c22'],
  ],
  clothing: [
    [['saree', 'sari'], 'saree'],
    [['kurta', 'kurti', 'traditional', 'ethnic'], 'kurta'],
    [['school uniform', 'uniform'], 'uniform'],
    [['jacket', 'blazer', 'coat'], 'jacket'],
    [['hoodie', 'hoody'], 'hoodie'],
    [['dress', 'frock', 'gown'], 'dress'],
    [['armor', 'armour', 'kavach'], 'armor'],
    [['kimono', 'yukata'], 'kimono'],
    [['shirt', 't-shirt', 'tshirt', 'top'], 'shirt'],
  ],
  clothingColor: [
    [['dark blue', 'navy', 'gehra neela'], '#1f3f7a'],
    [['blue', 'neela', 'neele'], '#3f6df0'],
    [['white', 'safed', 'dhoti'], '#eef1f6'],
    [['black', 'kala', 'kaale'], '#22222a'],
    [['red', 'laal', 'lal'], '#c0392b'],
    [['green', 'hara', 'hare'], '#2f8f6a'],
    [['yellow', 'peela', 'peele', 'golden'], '#e0a92b'],
    [['purple', 'baingani', 'violet'], '#8e44ad'],
    [['pink', 'gulabi'], '#e06a9a'],
    [['orange', 'saffron', 'kesari', 'narangi'], '#e67e22'],
  ],
  accessories: [
    [['glasses', 'chashma', 'chashme', 'spectacles'], 'glasses'],
    [['beard', 'daadhi', 'dadhi'], 'beard'],
    [['moustache', 'mustache', 'mooch'], 'moustache'],
    [['earring', 'earrings', 'bali'], 'earrings'],
    [['necklace', 'haar', 'mala'], 'necklace'],
    [['crown', 'mukut', 'taaj'], 'crown'],
    [['hat', 'cap', 'topi'], 'hat'],
    [['scarf', 'dupatta', 'stole'], 'scarf'],
  ],
  style: [
    [['semi-realistic', 'semi realistic', 'realistic'], 'semi-realistic'],
    [['chibi', 'cute style'], 'chibi'],
    [['anime', 'japanese', 'manga'], 'anime'],
  ],
};

// Words that describe a gender presentation (used for hair/clothing defaults only).
const GENDER = [
  [['male', 'boy', 'man', 'ladka', 'ladke', 'aadmi', 'purush', 'bhai', 'hero', 'father', 'papa'], 'male'],
  [['female', 'girl', 'woman', 'ladki', 'aurat', 'mahila', 'behen', 'heroine', 'mother', 'maa'], 'female'],
];

function findRule(text, list) {
  for (const [words, value] of list) {
    for (const word of words) {
      if (text.includes(word)) return { value, word };
    }
  }
  return null;
}

// Age in digits: "25 saal", "25 year old", "25-year-old".
function ageFromDigits(text) {
  const match = text.match(/\b(\d{1,2})\s*(saal|year|years|yr|sal|varsh)/);
  if (!match) return null;
  const age = Number(match[1]);
  return age >= 5 && age <= 100 ? age : null;
}

// Colour words only count when they sit next to the thing they describe,
// otherwise "blue eyes" would also colour the hair or the shirt.
const COLOR_WORDS = {
  '#1f3f7a': ['dark blue', 'navy', 'gehra neela'],
  '#3f6df0': ['blue', 'neela', 'neele'],
  '#eef1f6': ['white', 'safed'],
  '#22222a': ['black', 'kala', 'kaale'],
  '#c0392b': ['red', 'laal', 'lal'],
  '#2f8f6a': ['green', 'hara', 'hare'],
  '#e0a92b': ['yellow', 'peela', 'peele', 'golden', 'sunheri'],
  '#8e44ad': ['purple', 'baingani', 'violet'],
  '#e06a9a': ['pink', 'gulabi'],
  '#e67e22': ['orange', 'saffron', 'kesari', 'narangi'],
  '#e8e8ee': ['white hair', 'silver hair', 'grey hair', 'gray hair', 'safed baal', 'safed'],
  '#c9a227': ['blonde', 'golden hair', 'yellow hair', 'sunehre'],
  '#b03a2e': ['red hair', 'laal baal'],
  '#5a3a22': ['brown hair', 'bhure baal'],
  '#2f5fd0': ['blue hair', 'neele baal'],
  '#1c1c22': ['black hair', 'kaale baal', 'kala baal'],
  '#8b5a2b': ['brown eye', 'brown eyes', 'bhuri aankh', 'brown'],
  '#7f8c9a': ['grey eye', 'gray eye', 'grey', 'gray'],
};

const HAIR_WORDS = ['hair', 'baal', 'bangs', 'fringe'];
const CLOTH_WORDS = ['shirt', 'dress', 'jacket', 'kurta', 'kurti', 'saree', 'sari', 'hoodie', 'coat', 'uniform', 'kimono', 'armor', 'armour', 'top', 'frock', 'gown', 'blazer'];

function colourNear(text, nouns, windowSize) {
  let best = null;
  for (const [hex, words] of Object.entries(COLOR_WORDS)) {
    for (const word of words) {
      let from = 0;
      while (true) {
        const at = text.indexOf(word, from);
        if (at < 0) break;
        from = at + word.length;
        for (const noun of nouns) {
          let nFrom = 0;
          while (true) {
            const nAt = text.indexOf(noun, nFrom);
            if (nAt < 0) break;
            nFrom = nAt + noun.length;
            const gap = Math.abs(nAt - at);
            // a colour written before the noun ("brown eyes") wins over one after it
            const score = gap + (at > nAt ? 8 : 0);
            if (gap <= windowSize && (!best || score < best.distance)) {
              best = { hex, at, word, distance: score };
            }
          }
        }
      }
    }
  }
  return best;
}

const EYE_WORDS = ['eye', 'eyes', 'aankh', 'aankhein', 'nayan', 'iris'];

export function parseCharacterDescription(description) {
  const text = ' ' + String(description || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const found = {};
  const missing = [];
  const matched = {};

  for (const key of Object.keys(RULES)) {
    const hit = findRule(text, RULES[key]);
    if (hit) { found[key] = hit.value; matched[key] = hit.word.trim(); }
    else missing.push(key);
  }

  // colours are decided by proximity, not by a bare word
  const irisColour = colourNear(text, EYE_WORDS, 20);
  if (irisColour) { found.iris = irisColour.hex; matched.iris = irisColour.word; }
  else if (found.iris) { delete found.iris; delete matched.iris; }
  const hairColour = colourNear(text, HAIR_WORDS, 20);
  if (hairColour) { found.hairColor = hairColour.hex; matched.hairColor = hairColour.word; }
  else if (found.hairColor) { delete found.hairColor; delete matched.hairColor; }
  const clothColour = colourNear(text, CLOTH_WORDS, 20);
  if (clothColour) { found.clothingColor = clothColour.hex; matched.clothingColor = clothColour.word; }
  else if (found.clothingColor) { delete found.clothingColor; delete matched.clothingColor; }

  let age = ageFromDigits(text);
  if (age === null && found.age !== undefined) age = found.age;
  // for gender, the word that comes first in the sentence wins
  let gender = '';
  let genderAt = Infinity;
  for (const [words, value] of GENDER) {
    for (const word of words) {
      const at = text.indexOf(word);
      if (at >= 0 && at < genderAt) { genderAt = at; gender = value; }
    }
  }

  const face = {};
  if (found.skin) face.skin = found.skin;
  if (found.iris) face.iris = found.iris;
  if (found.eyeShape) face.eyeShape = found.eyeShape;
  if (found.browShape) face.browShape = found.browShape;
  if (found.mouthShape) face.mouthShape = found.mouthShape;
  if (age !== null) face.age = age;

  const hair = {};
  if (found.hairStyle) hair.style = found.hairStyle;
  if (found.hairColor) hair.color = found.hairColor;

  const clothing = {};
  if (found.clothing) clothing.style = found.clothing;
  if (found.clothingColor) clothing.shirt = found.clothingColor;
  if (found.accessories) clothing.accessory = found.accessories;
  if (text.includes(' beard') || text.includes('daadhi') || text.includes('dadhi')) {
    clothing.accessory = clothing.accessory || 'beard';
    // a white/grey beard also makes the hair white
    if (text.includes('white beard') || text.includes('safed daadhi')) { hair.color = '#e8e8ee'; hair.dark = '#c8c8d2'; }
  }

  const style = {};
  if (found.style) style.look = found.style;

  const spec = { face, hair, clothing, style: style.look ? { ...style } : {} };
  if (Object.keys(face).length) spec.face = face;
  return {
    ok: true,
    spec: { face, hair, clothing, style: style.look ? { look: style.look } : {} },
    age,
    gender,
    matched,
    missing,
    notes: buildNotes(found, age, gender),
  };
}

function buildNotes(found, age, gender) {
  const notes = [];
  if (age === null) notes.push('Age was not mentioned, so the default young adult age is used.');
  if (!found.skin) notes.push('Skin tone was not mentioned, so the default is used.');
  if (!found.hairStyle) notes.push('Hairstyle was not mentioned, so the default is used.');
  if (!found.clothing) notes.push('Clothing was not mentioned, so the default outfit is used.');
  if (!gender) notes.push('Gender was not mentioned.');
  return notes;
}

// Builds a ready character profile from a description (id is required).
export function profileFromDescription(description, options = {}) {
  const parsed = parseCharacterDescription(description);
  const id = String(options.id || '').trim();
  if (!id) throw new Error('A character profile needs an id.');
  const spec = {
    id,
    name: options.name || id,
    face: parsed.spec.face,
    hair: parsed.spec.hair,
    clothing: parsed.spec.clothing,
    style: parsed.spec.style,
  };
  const profile = createProfile(spec);
  if (parsed.age !== null) profile.face.age = parsed.age;
  return { profile, parsed };
}
