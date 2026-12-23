// workflow-builder.js - builds ComfyUI API-format workflows from a template.
// Node ids come from the template, never invented here.

export const WORKFLOW_KINDS = ['character', 'reference', 'background', 'scene'];

const REQUIRED_NODES = {
  character: ['checkpoint', 'positive', 'negative', 'sampler', 'latent', 'save'],
  reference: ['checkpoint', 'positive', 'negative', 'sampler', 'latent', 'save'],
  background: ['checkpoint', 'positive', 'negative', 'sampler', 'latent', 'save'],
  scene: ['checkpoint', 'positive', 'negative', 'sampler', 'latent', 'save'],
};

// A template maps a role to the node id that plays it in that workflow.
export function validateTemplate(template, kind) {
  if (!template || typeof template !== 'object') return { ok: false, error: 'No workflow template.' };
  if (!WORKFLOW_KINDS.includes(kind)) return { ok: false, error: 'Unknown workflow kind: ' + kind };
  const roles = template.roles || {};
  const missing = (REQUIRED_NODES[kind] || []).filter((role) => !roles[role]);
  if (missing.length) {
    return { ok: false, error: 'Workflow template is missing: ' + missing.join(', ') };
  }
  if (!template.graph || typeof template.graph !== 'object') {
    return { ok: false, error: 'Workflow template has no graph.' };
  }
  const unknown = Object.values(roles).filter((id) => !template.graph[String(id)]);
  if (unknown.length) {
    return { ok: false, error: 'Workflow template points at nodes that do not exist: ' + unknown.join(', ') };
  }
  return { ok: true };
}

// Fills the prompts and sampling settings into a copy of the template graph.
export function buildWorkflow(template, kind, params = {}) {
  const check = validateTemplate(template, kind);
  if (!check.ok) return check;
  const graph = JSON.parse(JSON.stringify(template.graph));
  const roles = template.roles;
  const set = (role, key, value) => {
    const node = graph[String(roles[role])];
    if (!node || !node.inputs) return;
    if (value !== undefined && value !== null && value !== '') node.inputs[key] = value;
  };
  set('positive', 'text', params.prompt);
  set('negative', 'text', params.negative);
  set('latent', 'width', params.width);
  set('latent', 'height', params.height);
  set('latent', 'batch_size', 1);
  set('sampler', 'seed', params.seed);
  set('sampler', 'steps', params.steps);
  set('sampler', 'cfg', params.cfg);
  set('checkpoint', 'ckpt_name', params.model);
  return { ok: true, graph, clientId: params.clientId || 'anime-studio' };
}

// The models a workflow needs, so a missing one can be reported before a job runs.
export function requiredModels(template) {
  const out = [];
  const graph = (template && template.graph) || {};
  for (const node of Object.values(graph)) {
    const name = node && node.inputs && node.inputs.ckpt_name;
    if (typeof name === 'string' && name) out.push(name);
  }
  return out;
}

export function missingModels(template, installed) {
  const have = new Set((installed || []).map(String));
  return requiredModels(template).filter((name) => !have.has(name));
}
