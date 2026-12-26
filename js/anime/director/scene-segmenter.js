// scene-segmenter.js - groups story events into scenes: a new scene starts
// when the place, the action or the emotion changes.

export function segmentScenes(events) {
  const scenes = [];
  let current = null;

  const start = (event) => {
    current = {
      id: 'scene-' + (scenes.length + 1),
      location: event.location || null,
      action: event.action || null,
      emotion: event.emotion || null,
      characters: [],
      events: [],
      dialogue: [],
      weather: event.weather || null,
      lighting: event.lighting || null,
    };
    scenes.push(current);
  };

  const addCharacter = (name) => {
    if (name && !current.characters.includes(name)) current.characters.push(name);
  };

  for (const event of events) {
    const changeLocation = event.location && current && current.location && event.location !== current.location;
    const changeAction = event.action && current && current.action && event.action !== current.action;
    const changeEmotion = event.emotion && current && current.emotion && event.emotion !== current.emotion;
    const first = !current;

    if (first || changeLocation || (changeAction && !event.dialogue) || (changeEmotion && !event.dialogue)) {
      start(event);
    } else if (!current.location && event.location) {
      current.location = event.location;
    }
    if (!current.action && event.action) current.action = event.action;
    if (!current.emotion && event.emotion) current.emotion = event.emotion;
    if (!current.weather && event.weather) current.weather = event.weather;
    if (!current.lighting && event.lighting) current.lighting = event.lighting;

    for (const name of event.characters) addCharacter(name);
    if (event.dialogue && event.dialogue.speaker) addCharacter(event.dialogue.speaker);
    current.events.push(event);
    if (event.dialogue) current.dialogue.push(event.dialogue);
  }

  return scenes;
}

// Same scenes, but every scene gets a duration from its content.
export function estimateDuration(scene) {
  const words = scene.dialogue.reduce((sum, line) => sum + String(line.text || '').split(/\s+/).length, 0);
  const base = 2.2 + words * 0.28 + (scene.events.length - 1) * 0.5;
  return Math.max(1.8, Math.min(6, Number(base.toFixed(2))));
}
