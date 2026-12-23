// workflow-templates.js - real ComfyUI API-format workflows (not UI format).
// Only core nodes are used, so they run on a stock install with one checkpoint.

const SIZE = { portrait: { width: 832, height: 1216 }, sheet: { width: 1216, height: 832 }, background: { width: 1280, height: 720 }, scene: { width: 1280, height: 720 } };

function graph({ width, height, steps, cfg, sampler, scheduler, model }) {
  return {
    1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: model } },
    2: { class_type: 'CLIPTextEncode', inputs: { text: '', clip: ['1', 1] } },
    3: { class_type: 'CLIPTextEncode', inputs: { text: '', clip: ['1', 1] } },
    4: { class_type: 'EmptyLatentImage', inputs: { width, height, batch_size: 1 } },
    5: { class_type: 'KSampler', inputs: {
      seed: 0, steps, cfg, sampler_name: sampler, scheduler,
      denoise: 1, model: ['1', 0], positive: ['2', 0], negative: ['3', 0], latent_image: ['4', 0],
    } },
    6: { class_type: 'VAEDecode', inputs: { samples: ['5', 0], vae: ['1', 2] } },
    7: { class_type: 'SaveImage', inputs: { filename_prefix: 'anime-studio', images: ['6', 0] } },
  };
}

const ROLES = { checkpoint: 1, positive: 2, negative: 3, sampler: 5, latent: 4, save: 7 };

const NEGATIVE = 'blurry, low quality, extra limbs, bad hands, watermark, text, signature';

export const TEMPLATES = {
  character: {
    version: 1,
    kind: 'character',
    roles: ROLES,
    defaults: { steps: 28, cfg: 6.5, sampler: 'euler_ancestral', scheduler: 'normal', model: '' },
    graph: graph({ ...SIZE.portrait, steps: 28, cfg: 6.5, sampler: 'euler_ancestral', scheduler: 'normal', model: '' }),
    negative: NEGATIVE,
  },
  reference: {
    version: 1,
    kind: 'reference',
    roles: ROLES,
    defaults: { steps: 24, cfg: 6, sampler: 'euler', scheduler: 'normal', model: '' },
    graph: graph({ ...SIZE.sheet, steps: 24, cfg: 6, sampler: 'euler', scheduler: 'normal', model: '' }),
    negative: NEGATIVE,
  },
  background: {
    version: 1,
    kind: 'background',
    roles: ROLES,
    defaults: { steps: 24, cfg: 6, sampler: 'euler', scheduler: 'normal', model: '' },
    graph: graph({ ...SIZE.background, steps: 24, cfg: 6, sampler: 'euler', scheduler: 'normal', model: '' }),
    negative: 'people, characters, text, watermark',
  },
  scene: {
    version: 1,
    kind: 'scene',
    roles: ROLES,
    defaults: { steps: 28, cfg: 6.5, sampler: 'euler_ancestral', scheduler: 'normal', model: '' },
    graph: graph({ ...SIZE.scene, steps: 28, cfg: 6.5, sampler: 'euler_ancestral', scheduler: 'normal', model: '' }),
    negative: NEGATIVE,
  },
};

export function templateFor(kind) {
  const template = TEMPLATES[kind];
  if (!template) return { ok: false, error: 'Unknown generation type: ' + kind };
  return { ok: true, template: JSON.parse(JSON.stringify(template)) };
}

// Checks a template against what the server actually has installed.
export function checkAgainstObjectInfo(template, objectInfo) {
  if (!objectInfo || typeof objectInfo !== 'object') return { ok: false, error: 'No server information to check against.' };
  const missingNodes = [];
  for (const node of Object.values(template.graph || {})) {
    const type = node && node.class_type;
    if (type && !objectInfo[type]) missingNodes.push(type);
  }
  if (missingNodes.length) {
    return { ok: false, error: 'These nodes are not installed: ' + missingNodes.join(', '), missingNodes };
  }
  return { ok: true, missingNodes: [] };
}
