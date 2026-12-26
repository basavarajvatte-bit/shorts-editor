// dialogue-director.js - turns a scene's dialogue lines into speaker/listener
// turns with talking and listening poses.

export function directDialogue(scene) {
  const cast = scene.characters.slice();
  const turns = [];
  let previousSpeaker = null;
  for (const line of scene.dialogue) {
    const speaker = line.speaker || cast[0] || null;
    // No named character at all: keep the line so it shows as a neutral subtitle.
    if (!speaker && !line.text) continue;
    // never let the same speaker talk twice in a row without the other replying
    const listener = cast.find((name) => name !== speaker) || null;
    turns.push({
      speaker,
      listener,
      text: line.text,
      speakerPose: 'talk',
      listenerPose: listener ? 'listen' : null,
      speakerExpression: line.expression || null,
    });
    previousSpeaker = speaker;
  }
  return { turns, previousSpeaker };
}
