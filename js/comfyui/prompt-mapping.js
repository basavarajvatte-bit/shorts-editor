// prompt-mapping.js - turns existing project data into a ComfyUI prompt.
// Only what is needed to draw is sent; nothing private leaves the project.

const STYLE = 'anime style, clean line art, cel shading, high quality';

function colourName(hex) {
  return typeof hex === 'string' && hex ? hex : '';
}

// A character prompt keeps the identity the app already resolved.
export function characterPrompt(character, params, options = {}) {
  if (!character) return { ok: false, error: 'No character to describe.' };
  const parts = [];
  const name = String(character.name || character.id || 'character').trim();
  parts.push('anime character portrait of ' + name);
  const hair = colourName(params && params.hair);
  const outfit = colourName(params && params.outfit);
  const skin = colourName(params && params.skin);
  const eye = colourName(params && params.eye);
  if (hair) parts.push('hair colour ' + hair + (params && params.hairStyle ? ', ' + params.hairStyle + ' hair' : ''));
  if (eye) parts.push('eye colour ' + eye);
  if (skin) parts.push('skin tone ' + skin);
  if (outfit) parts.push('wearing ' + outfit);
  if (character.age) parts.push('age ' + character.age);
  if (options.expression) parts.push(options.expression + ' expression');
  parts.push(STYLE);
  const incomplete = !!(params && params.missingDesign);
  return {
    ok: true,
    prompt: parts.join(', '),
    incomplete,
    note: incomplete ? 'No saved design for this character, so the reference is incomplete.' : '',
  };
}

// A scene prompt keeps location, time, weather, light and mood.
export function scenePrompt(scene, options = {}) {
  const source = scene || {};
  const parts = [];
  const description = String(source.description || source.title || '').trim();
  if (description) parts.push(description);
  if (source.location) parts.push('at ' + source.location);
  if (source.timeOfDay) parts.push(source.timeOfDay);
  if (source.weather) parts.push(source.weather + ' weather');
  if (source.lighting) parts.push(source.lighting + ' lighting');
  if (source.mood) parts.push(source.mood + ' mood');
  if (options.shot) parts.push(options.shot + ' shot');
  const cast = (source.characters || []).map((c) => (c && c.name) || (typeof c === 'string' ? c : '')).filter(Boolean);
  if (cast.length) parts.push('characters: ' + cast.join(', '));
  if (!parts.length) return { ok: false, error: 'The scene has nothing to describe yet.' };
  parts.push(STYLE);
  return { ok: true, prompt: parts.join(', '), incomplete: !description };
}

// What a workflow needs before it can run, said in plain words.
export function describeMissing(missingModels, missingNodes) {
  const lines = [];
  if (missingModels && missingModels.length) {
    lines.push('Required ComfyUI model is not installed: ' + missingModels.join(', '));
  }
  if (missingNodes && missingNodes.length) {
    lines.push('These nodes are not installed: ' + missingNodes.join(', '));
  }
  return lines.join(' ');
}
