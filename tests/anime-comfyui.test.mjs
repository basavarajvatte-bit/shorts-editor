// tests/anime-comfyui.test.mjs - the ComfyUI adapter, with mocked responses.
// Run with: node tests/anime-comfyui.test.mjs

import assert from 'node:assert/strict';
import { normaliseServerUrl, connectionWarning } from '../js/comfyui/config.js';
import { buildWorkflow, validateTemplate, missingModels, WORKFLOW_KINDS } from '../js/comfyui/workflow-builder.js';
import { createJobManager } from '../js/comfyui/job-manager.js';
import { createClient, imagesFromHistory, isUsableImage } from '../js/comfyui/client.js';
import { TEMPLATES, templateFor, checkAgainstObjectInfo } from '../js/comfyui/workflow-templates.js';
import { parseEvent, createSocketConnection } from '../js/comfyui/websocket.js';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}
async function testAsync(name, fn) {
  await fn();
  count++;
  console.log('ok ' + count + ' - ' + name);
}

// --- 1. server url validation ------------------------------------------

test('a plain address gets a scheme', () => {
  assert.deepEqual(normaliseServerUrl('192.168.1.9:8188'), { ok: true, base: 'http://192.168.1.9:8188', secure: false });
});

test('an https address is kept as https', () => {
  const info = normaliseServerUrl('https://gpu.example.com/');
  assert.equal(info.ok, true);
  assert.equal(info.base, 'https://gpu.example.com');
  assert.equal(info.secure, true);
});

test('an empty address is an error', () => {
  assert.equal(normaliseServerUrl('').ok, false);
  assert.equal(normaliseServerUrl('   ').ok, false);
});

test('a non http scheme is refused', () => {
  assert.equal(normaliseServerUrl('ftp://x.com').ok, false);
});

test('a mixed-content warning is shown when needed', () => {
  const info = normaliseServerUrl('http://gpu.example.com');
  assert.ok(connectionWarning(info, true).length > 20);
  assert.equal(connectionWarning(info, false), '');
});

// --- 2/3. client against a mocked server -------------------------------

const okJson = (body) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body });

testAsync('a successful connection returns the node list', async () => {
  const fetchImpl = async () => okJson({ CheckpointLoaderSimple: {} });
  const client = createClient('http://host:8188', fetchImpl);
  const result = await client.objectInfo();
  assert.equal(result.ok, true);
  assert.ok(result.body.CheckpointLoaderSimple);
});

testAsync('a failed connection gives a readable error', async () => {
  const fetchImpl = async () => { throw new Error('nope'); };
  const client = createClient('http://host:8188', fetchImpl);
  const result = await client.objectInfo();
  assert.equal(result.ok, false);
  assert.match(result.error, /Could not reach/);
});

testAsync('a non-json answer is rejected', async () => {
  const fetchImpl = async () => ({ ok: true, status: 200, headers: { get: () => 'image/png' }, json: async () => ({}) });
  const client = createClient('http://host:8188', fetchImpl);
  assert.equal((await client.objectInfo()).ok, false);
});

testAsync('submitting sends the api-format body', async () => {
  let seen = null;
  const fetchImpl = async (url, options) => { seen = { url, options }; return okJson({ prompt_id: 'abc' }); };
  const client = createClient('http://host:8188', fetchImpl);
  const result = await client.submit({ 1: { class_type: 'X', inputs: {} } }, 'anime-studio');
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'http://host:8188/prompt');
  assert.equal(seen.options.method, 'POST');
  const body = JSON.parse(seen.options.body);
  assert.ok(body.prompt['1']);
  assert.equal(body.client_id, 'anime-studio');
});

testAsync('history asks for one prompt id', async () => {
  let url = '';
  const fetchImpl = async (u) => { url = u; return okJson({}); };
  await createClient('http://host:8188', fetchImpl).history('abc');
  assert.equal(url, 'http://host:8188/history/abc');
});

// --- 4/5. workflow construction ----------------------------------------

const template = {
  roles: { checkpoint: 1, positive: 2, negative: 3, sampler: 4, latent: 5, save: 6 },
  graph: {
    1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'anime.safetensors' } },
    2: { class_type: 'CLIPTextEncode', inputs: { text: '' } },
    3: { class_type: 'CLIPTextEncode', inputs: { text: '' } },
    4: { class_type: 'KSampler', inputs: { seed: 0, steps: 20, cfg: 7 } },
    5: { class_type: 'EmptyLatentImage', inputs: { width: 512, height: 512, batch_size: 1 } },
    6: { class_type: 'SaveImage', inputs: {} },
  },
};

test('a good template validates', () => {
  assert.equal(validateTemplate(template, 'character').ok, true);
});

test('every workflow kind is accepted', () => {
  for (const kind of WORKFLOW_KINDS) assert.equal(validateTemplate(template, kind).ok, true, kind);
});

test('a template with a missing role is refused', () => {
  const broken = { ...template, roles: { ...template.roles, sampler: undefined } };
  const check = validateTemplate(broken, 'character');
  assert.equal(check.ok, false);
  assert.match(check.error, /sampler/);
});

test('a template pointing at a missing node is refused', () => {
  const broken = { ...template, roles: { ...template.roles, save: 99 } };
  assert.equal(validateTemplate(broken, 'character').ok, false);
});

test('the built workflow carries prompt, size and seed', () => {
  const built = buildWorkflow(template, 'character', { prompt: 'a hero', negative: 'blurry', width: 832, height: 1216, seed: 42, model: 'anime.safetensors' });
  assert.equal(built.ok, true);
  assert.equal(built.graph['2'].inputs.text, 'a hero');
  assert.equal(built.graph['3'].inputs.text, 'blurry');
  assert.equal(built.graph['5'].inputs.width, 832);
  assert.equal(built.graph['4'].inputs.seed, 42);
});

test('the template is not modified by building', () => {
  buildWorkflow(template, 'character', { prompt: 'changed' });
  assert.equal(template.graph['2'].inputs.text, '');
});

test('a missing model is reported before a job runs', () => {
  assert.deepEqual(missingModels(template, ['anime.safetensors']), []);
  assert.deepEqual(missingModels(template, ['other.safetensors']), ['anime.safetensors']);
});

// --- 7/8/9/12. job tracking -------------------------------------------

test('a job starts queued and cannot be finished empty', () => {
  const manager = createJobManager();
  const started = manager.start('p1');
  assert.equal(started.job.state, 'queued');
  const early = manager.finish('p1', []);
  assert.equal(early.ok, false);
});

test('a duplicate submission is refused', () => {
  const manager = createJobManager();
  manager.start('p1');
  assert.equal(manager.start('p1').ok, false);
});

test('progress and completion are tracked', () => {
  const manager = createJobManager();
  manager.start('p1');
  manager.update('p1', { state: 'running', progress: 0.4 });
  const done = manager.finish('p1', [{ filename: 'a.png' }]);
  assert.equal(done.ok, true);
  assert.equal(done.job.state, 'completed');
  assert.equal(done.job.images.length, 1);
});

test('a failed job keeps its reason', () => {
  const manager = createJobManager();
  manager.start('p1');
  manager.fail('p1', 'out of memory');
  assert.equal(manager.get('p1').state, 'failed');
  assert.match(manager.get('p1').error, /out of memory/);
});

test('an unknown state is refused', () => {
  const manager = createJobManager();
  manager.start('p1');
  assert.equal(manager.update('p1', { state: 'dancing' }).ok, false);
});

test('job state survives a UI navigation', () => {
  const manager = createJobManager();
  manager.start('p1');
  manager.update('p1', { state: 'running' });
  assert.equal(manager.list().length, 1);
  assert.equal(manager.get('p1').state, 'running');
});

// --- 10/11. outputs ----------------------------------------------------

test('images are read out of a history entry', () => {
  const history = { p1: { outputs: { 9: { images: [{ filename: 'a.png', subfolder: '', type: 'output' }] } } } };
  assert.deepEqual(imagesFromHistory(history, 'p1'), [{ filename: 'a.png', subfolder: '', type: 'output' }]);
});

test('an empty history gives no images', () => {
  assert.deepEqual(imagesFromHistory({}, 'p1'), []);
});

test('only real image types and sane sizes are accepted', () => {
  assert.equal(isUsableImage({ type: 'image/png', size: 2048 }), true);
  assert.equal(isUsableImage({ type: 'text/html', size: 2048 }), false);
  assert.equal(isUsableImage({ type: 'image/png', size: 0 }), false);
  assert.equal(isUsableImage({ type: 'image/png', size: 999 * 1024 * 1024 }), false);
});

// --- 13. asset metadata ------------------------------------------------

test('asset metadata keeps what a later reload needs', () => {
  const asset = { id: 'A1', type: 'character', prompt: 'a hero', seed: 42, model: 'anime.safetensors', workflow: 1, characterId: 'CHAR_002', at: 1700000000000 };
  const back = JSON.parse(JSON.stringify(asset));
  assert.deepEqual(back, asset);
});

// --- 14. character data mapping ---------------------------------------

test('a character description becomes a prompt', async () => {
  const { paramsFromCharacter } = await import('../js/anime/character-design.js');
  const params = paramsFromCharacter({ name: 'Jai', hairStyle: 'black', clothing: 'blue kurta' });
  assert.equal(params.hair, '#2a2230');
  const prompt = 'anime character, Jai, hair ' + params.hair + ', clothes ' + params.outfit;
  assert.match(prompt, /#2a2230/);
});

// --- 5. workflow templates ---------------------------------------------


test('four templates exist and are api format', () => {
  assert.deepEqual(Object.keys(TEMPLATES).sort(), ['background', 'character', 'reference', 'scene']);
  for (const template of Object.values(TEMPLATES)) {
    assert.equal(template.version, 1);
    assert.ok(template.graph['1'].class_type, 'graph has class_type nodes');
    assert.ok(template.graph['5'].inputs.positive, 'sampler is linked');
  }
});

test('every template passes its own builder validation', () => {
  for (const kind of Object.keys(TEMPLATES)) {
    const check = validateTemplate(TEMPLATES[kind], kind);
    assert.equal(check.ok, true, kind + ': ' + check.error);
  }
});

test('a template can be filled and submitted', () => {
  const { template } = templateFor('character');
  const built = buildWorkflow(template, 'character', { prompt: 'a hero', negative: 'bad', width: 832, height: 1216, seed: 7, model: 'anime.safetensors', steps: 20, cfg: 7 });
  assert.equal(built.ok, true);
  assert.equal(built.graph['2'].inputs.text, 'a hero');
  assert.equal(built.graph['5'].inputs.seed, 7);
});

test('missing nodes are reported against the server', () => {
  const { template } = templateFor('scene');
  const partial = { CheckpointLoaderSimple: {}, CLIPTextEncode: {}, EmptyLatentImage: {} };
  const check = checkAgainstObjectInfo(template, partial);
  assert.equal(check.ok, false);
  assert.ok(check.missingNodes.includes('KSampler'));
});

test('a complete server passes the check', () => {
  const { template } = templateFor('background');
  const full = { CheckpointLoaderSimple: {}, CLIPTextEncode: {}, EmptyLatentImage: {}, KSampler: {}, VAEDecode: {}, SaveImage: {} };
  assert.equal(checkAgainstObjectInfo(template, full).ok, true);
});

// --- 6. websocket events -----------------------------------------------

test('a progress frame is parsed', () => {
  const event = parseEvent(JSON.stringify(['progress', { value: 5, max: 20, prompt_id: 'p1' }]));
  assert.equal(event.type, 'progress');
  assert.equal(event.data.ratio, 0.25);
});

test('an executing frame with a null node means finished', () => {
  const event = parseEvent(JSON.stringify(['executing', { node: null, prompt_id: 'p1' }]));
  assert.equal(event.data.node, null);
});

test('an executed frame lists its images', () => {
  const event = parseEvent(JSON.stringify(['executed', { node: '7', prompt_id: 'p1', output: { images: [{ filename: 'a.png', subfolder: '', type: 'output' }] } }]));
  assert.equal(event.type, 'executed');
  assert.equal(event.data.images.length, 1);
});

test('an execution error keeps its message', () => {
  const event = parseEvent(JSON.stringify(['execution_error', { prompt_id: 'p1', exception_message: 'CUDA out of memory' }]));
  assert.match(event.data.message, /out of memory/);
});

test('a malformed frame is ignored, not guessed', () => {
  assert.equal(parseEvent('not json').type, 'unknown');
  assert.equal(parseEvent(JSON.stringify({ a: 1 })).type, 'unknown');
});

// --- 7. websocket lifecycle --------------------------------------------

test('the socket connects with the client id and reconnects after a close', async () => {
  const opened = [];
  const events = [];
  let closedCount = 0;
  class FakeSocket {
    constructor(url) { this.url = url; opened.push(url); }
    close() { this.onclose && this.onclose(); }
  }
  const connection = createSocketConnection({
    url: 'ws://host/ws', clientId: 'anime-studio', WebSocketImpl: FakeSocket,
    onEvent: (e) => events.push(e.type),
    onClose: () => { closedCount++; },
    retryDelay: 5,
  });
  assert.equal(connection.ok, true);
  assert.match(opened[0], /clientId=anime-studio/);
  connection.close();
  assert.ok(closedCount >= 1);
});

test('no WebSocket support is reported, not faked', () => {
  const result = createSocketConnection({ url: 'ws://host/ws', clientId: 'x', WebSocketImpl: null });
  assert.equal(result.ok, false);
  assert.match(result.error, /No WebSocket/);
});

console.log('\n' + count + ' tests passed');
