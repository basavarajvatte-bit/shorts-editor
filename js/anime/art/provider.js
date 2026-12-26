// provider.js - the seam where a real image-generation model could plug in.
// Nothing here pretends to be a model: a provider says honestly whether it can
// run, and the built-in one cannot draw anything yet.

export const PROVIDER_KINDS = ['procedural', 'local-model', 'remote-api'];

// The only provider that works today: the procedural Canvas art engine.
export const PROCEDURAL_PROVIDER = {
  id: 'procedural',
  name: 'Procedural Canvas art engine',
  kind: 'procedural',
  available: true,
  needsKey: false,
  offline: true,
  note: 'Draws characters and backgrounds with Canvas 2D code. No image model is used.',
};

// A model that would need a download / GPU. Listed so the app can say honestly
// that it is not running here.
export const LOCAL_MODEL_PROVIDER = {
  id: 'local-model',
  name: 'Local browser image model',
  kind: 'local-model',
  available: false,
  needsKey: false,
  offline: true,
  note: 'No image-generation model is bundled: the weights are too big for a phone browser and none is loaded.',
};

export const REMOTE_API_PROVIDER = {
  id: 'remote-api',
  name: 'External image API',
  kind: 'remote-api',
  available: false,
  needsKey: true,
  offline: false,
  note: 'Not connected. The app does not call any paid or key-based image API.',
};

export function createProviderRegistry() {
  const providers = new Map();
  return {
    add(provider) {
      if (!provider || !provider.id) throw new Error('A provider needs an id.');
      if (!PROVIDER_KINDS.includes(provider.kind)) throw new Error('Unknown provider kind: ' + provider.kind);
      providers.set(provider.id, provider);
      return provider;
    },
    get(id) { return providers.get(id) || null; },
    list() { return Array.from(providers.values()); },
    available() { return Array.from(providers.values()).filter((p) => p.available); },
    // A provider must really be available before it is asked for an image.
    async generate(id, prompt) {
      const provider = providers.get(id);
      if (!provider) throw new Error('There is no image provider called "' + id + '".');
      if (!provider.available) throw new Error(provider.name + ' is not available here: ' + provider.note);
      if (typeof provider.generate !== 'function') {
        throw new Error(provider.name + ' cannot generate images (it only draws with code).');
      }
      return provider.generate(prompt);
    },
  };
}

// The default registry: what the app ships with.
export function defaultRegistry() {
  const registry = createProviderRegistry();
  registry.add(PROCEDURAL_PROVIDER);
  registry.add(LOCAL_MODEL_PROVIDER);
  registry.add(REMOTE_API_PROVIDER);
  return registry;
}


// ---- character artwork adapter (Phase 3) ----
// The adapter describes what a real image model would have to provide. The
// procedural provider fills the artwork with Canvas code; the model providers
// report honestly that they cannot.
export const ARTWORK_TASKS = ['character', 'reference-view', 'expression-sheet', 'turnaround'];

export function providerStatus(registry) {
  return registry.list().map((provider) => ({
    id: provider.id,
    name: provider.name,
    kind: provider.kind,
    available: !!provider.available,
    needsKey: !!provider.needsKey,
    offline: !!provider.offline,
    canGenerateArtwork: typeof provider.generate === 'function',
    note: provider.note,
  }));
}

// Asks a provider for character artwork. It never fakes a result: if the
// provider cannot generate, it throws with the provider's own reason.
export async function requestArtwork(registry, providerId, task, request) {
  if (!ARTWORK_TASKS.includes(task)) throw new Error('Unknown artwork task: ' + task);
  const provider = registry.get(providerId);
  if (!provider) throw new Error('There is no image provider called "' + providerId + '".');
  if (!provider.available) throw new Error(provider.name + ' is not available here: ' + provider.note);
  if (typeof provider.generate !== 'function') {
    throw new Error(provider.name + ' draws with code; it does not generate an image file.');
  }
  return provider.generate({ task, ...request });
}
