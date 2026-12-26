import assert from 'node:assert';
import test from 'node:test';
import { understandStory, findDialogue, extractNames } from '../js/anime/director/story-understanding.js';

const dlg = (text) => understandStory(text).events.map((e) => e.dialogue).filter(Boolean);

test('Hindi "kehta hai" without quotes gives the speaker and the words', () => {
  const lines = dlg('Rahul Mohan se kehta hai, mujhe tumse ek zaroori baat karni hai.');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].speaker, 'Rahul');
  assert.equal(lines[0].text, 'mujhe tumse ek zaroori baat karni hai.');
});

test('"bolta hai ki ..." keeps the words after ki', () => {
  const lines = dlg('Ravi bolta hai ki main kal wapas aaunga.');
  assert.equal(lines[0].speaker, 'Ravi');
  assert.equal(lines[0].text, 'main kal wapas aaunga.');
});

test('a name before "se" is the listener, not the speaker', () => {
  const lines = dlg('Mohan kehta hai, Aaj mausam bahut achha hai.');
  assert.equal(lines[0].speaker, 'Mohan');
});

test('English "says" and "replies" keep their own speakers', () => {
  const lines = dlg('Sam walks into a classroom and says, Hello Mia, how are you? Mia replies, I am doing great.');
  assert.deepEqual(lines.map((l) => l.speaker), ['Sam', 'Mia']);
  assert.equal(lines[1].text, 'I am doing great.');
});

test('two Hindi speakers keep the right order', () => {
  const lines = dlg('Rahul Mohan se kehta hai, mujhe tumse ek zaroori baat karni hai. Mohan jawab deta hai, haan Rahul, batao.');
  assert.deepEqual(lines.map((l) => l.speaker), ['Rahul', 'Mohan']);
});

test('place and weather words are not characters', () => {
  const names = extractNames('Rahul subah ghar se nikalta hai. Bahar baarish ho rahi hai. Woh udaas hokar apne dost Mohan ko phone karta hai.');
  assert.deepEqual(names.sort(), ['Mohan', 'Rahul']);
  for (const word of ['Bahar', 'Ghar', 'Baarish', 'Subah', 'Park', 'Jungle', 'School', 'Raat']) {
    assert.equal(extractNames(word + ' kuch hota hai.').includes(word), false, word);
  }
});

test('no dialogue is invented when the story only implies speech', () => {
  const lines = dlg('Rahul subah ghar se nikalta hai. Woh udaas hokar apne dost Mohan ko phone karta hai.');
  assert.equal(lines.length, 0);
});

test('an unknown speaker stays null instead of a guessed word', () => {
  const lines = dlg('Ek ladki park mein khushi se daudti hai. Woh kehti hai, Aaj mera din bahut achha hai.');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].speaker, null);
  assert.equal(lines[0].text, 'Aaj mera din bahut achha hai.');
});

test('the first word of the dialogue is never used as the speaker', () => {
  const found = findDialogue('Woh kehti hai, Aaj mera din achha hai.', []);
  assert.equal(found.speaker, null);
});

test('single quoted speech is cleaned of its quotes', () => {
  const lines = dlg("Woh kehti hai, 'Aaj mera din bahut achha hai.'");
  assert.equal(lines[0].text, 'Aaj mera din bahut achha hai.');
});

test('a person described by a common noun becomes the character', () => {
  const names = understandStory('Ek ladki park mein khushi se daudti hai.').names;
  assert.deepEqual(names, ['Ladki']);
});

test('a named story does not use the common noun fallback', () => {
  const names = understandStory('Rahul ghar se nikalta hai. Woh ek ladke ko dekhta hai.').names;
  assert.ok(names.includes('Rahul'));
  assert.ok(!names.includes('Ladke'));
});

test('"bahar baarish" makes an outdoor rainy scene', async () => {
  const { createStoryPlan } = await import('../js/anime/director/story-director.js');
  const plan = createStoryPlan('Rahul subah ghar se nikalta hai. Bahar baarish ho rahi hai. Woh udaas hokar apne dost Mohan ko phone karta hai.', {});
  const outside = plan.scenes.find((sc) => sc.location === 'outdoor');
  assert.ok(outside, 'an outdoor scene exists');
  assert.equal(outside.environment, 'countryside');
  assert.equal(outside.weather, 'rain');
  assert.deepEqual(plan.characters.map((c) => c.name).sort(), ['Mohan', 'Rahul']);
});
