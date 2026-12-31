// production-store.js - IndexedDB persistence for a production (Anime Studio 2.0
// Phase 2). It sits on the same database as project-store.js (version 3) and
// uses the stores that version added.
//
// The database is passed in, so this runs in Node with a fake one and in the
// page with the real IndexedDB.
//
// Writes that belong together go in ONE transaction:
//   saveProduction   - manifest, backup, spec, graph, assets, checkpoint
//   saveShotChunks   - the encoded chunks of a shot + the checkpoint that marks
//                      it done
// So a write can never leave half a shot behind: either both are saved or
// neither is.

import { validateManifest } from './manifest.js';
import { validateShotSpec } from './shot-spec.js';
import { validateShotGraph } from './shot-graph.js';
import { allAssetIds } from './asset-registry.js';

export const PRODUCTION_STORE_VERSION = 1;

export const STORES = {
  manifests: 'manifests',
  backups: 'manifestBackups',
  specs: 'shotSpecs',
  graphs: 'shotGraphs',
  assets: 'assets',
  checkpoints: 'checkpoints',
  chunks: 'renderChunks',
};

const chunkKey = (projectId, shotId) => projectId + '::' + shotId;

// A plain message for the errors a phone really throws.
export function friendlyStorageError(error) {
  const name = error && error.name ? error.name : '';
  if (name === 'QuotaExceededError' || /quota/i.test(String(error && error.message))) {
    return 'The phone storage is full. Free some space, or delete an old production, and try again.';
  }
  if (name === 'InvalidStateError') return 'The database is closed. Reload the page and try again.';
  if (name === 'AbortError' || name === 'AbortError ') return 'The save was interrupted and nothing was changed.';
  return (error && error.message) ? error.message : 'The production could not be saved.';
}

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('The request failed.'));
  });
}

function withTransaction(db, stores, mode, work) {
  return new Promise((resolve, reject) => {
    if (!db) { reject(new Error('Saving is not available in this browser.')); return; }
    let tx;
    try {
      tx = db.transaction(stores, mode);
    } catch (error) {
      reject(new Error(friendlyStorageError(error)));
      return;
    }
    let result;
    let failed = null;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(new Error(friendlyStorageError(failed || tx.error)));
    tx.onabort = () => reject(new Error(friendlyStorageError(failed || tx.error)));
    Promise.resolve()
      .then(() => work(tx))
      .then((value) => { result = value; })
      .catch((error) => {
        failed = error;
        try { tx.abort(); } catch (err) { /* already finished */ }
        reject(new Error(friendlyStorageError(error)));
      });
  });
}

function checkProduction(production) {
  const errors = [];
  if (!production || typeof production !== 'object') return ['The production is empty.'];
  if (!production.projectId) errors.push('The production has no project id.');
  const manifest = validateManifest(production.manifest);
  if (!manifest.ok) errors.push(...manifest.errors);
  if (production.spec) {
    const spec = validateShotSpec(production.spec);
    if (!spec.ok) errors.push(...spec.errors);
  }
  const graph = validateShotGraph(production.graph, allAssetIds(production.assets));
  if (!graph.ok) errors.push(...graph.errors);
  return errors;
}

export function createProductionStore(db) {
  const available = !!db;

  // Saves the whole production record in one transaction. The previous
  // manifest is kept as a backup so a bad save can always be undone.
  async function saveProduction(production) {
    const errors = checkProduction(production);
    if (errors.length) return { ok: false, errors };
    try {
      await withTransaction(db, [STORES.manifests, STORES.backups, STORES.specs, STORES.graphs, STORES.assets, STORES.checkpoints], 'readwrite', async (tx) => {
        const previous = await request(tx.objectStore(STORES.manifests).get(production.projectId));
        if (previous) tx.objectStore(STORES.backups).put(previous, production.projectId);
        tx.objectStore(STORES.manifests).put(production.manifest, production.projectId);
        if (production.spec) tx.objectStore(STORES.specs).put(production.spec, production.projectId);
        else tx.objectStore(STORES.specs).delete(production.projectId);
        tx.objectStore(STORES.graphs).put(production.graph, production.projectId);
        tx.objectStore(STORES.assets).put(production.assets, production.projectId);
        tx.objectStore(STORES.checkpoints).put({
          projectId: production.projectId,
          execution: production.execution,
          updatedAt: Date.now(),
        }, production.projectId);
        return true;
      });
      return { ok: true, errors: [] };
    } catch (error) {
      return { ok: false, errors: [friendlyStorageError(error)] };
    }
  }

  // Reads everything for one production. A manifest that no longer validates
  // falls back to its backup; if that is broken too, the load is refused.
  async function loadProduction(projectId) {
    try {
      const data = await withTransaction(db, [STORES.manifests, STORES.backups, STORES.specs, STORES.graphs, STORES.assets, STORES.checkpoints], 'readonly', async (tx) => {
        const manifest = await request(tx.objectStore(STORES.manifests).get(projectId));
        const backup = await request(tx.objectStore(STORES.backups).get(projectId));
        const spec = await request(tx.objectStore(STORES.specs).get(projectId));
        const graph = await request(tx.objectStore(STORES.graphs).get(projectId));
        const assets = await request(tx.objectStore(STORES.assets).get(projectId));
        const checkpoint = await request(tx.objectStore(STORES.checkpoints).get(projectId));
        return { manifest, backup, spec, graph, assets, checkpoint };
      });
      if (!data.manifest && !data.backup) return { ok: false, record: null, recovered: false, errors: ['No saved production for this project.'] };
      let manifest = data.manifest;
      let recovered = false;
      if (!manifest || !validateManifest(manifest).ok) {
        if (data.backup && validateManifest(data.backup).ok) {
          manifest = data.backup;
          recovered = true;
        } else {
          return { ok: false, record: null, recovered: false, errors: ['The saved manifest is damaged and its backup is not usable.'] };
        }
      }
      return {
        ok: true,
        recovered,
        errors: [],
        record: {
          projectId,
          manifest,
          spec: data.spec || null,
          graph: data.graph || null,
          assets: data.assets || null,
          execution: data.checkpoint ? data.checkpoint.execution : null,
        },
      };
    } catch (error) {
      return { ok: false, record: null, recovered: false, errors: [friendlyStorageError(error)] };
    }
  }

  async function saveCheckpoint(projectId, execution) {
    try {
      await withTransaction(db, [STORES.checkpoints], 'readwrite', async (tx) => {
        tx.objectStore(STORES.checkpoints).put({ projectId, execution, updatedAt: Date.now() }, projectId);
        return true;
      });
      return { ok: true, errors: [] };
    } catch (error) {
      return { ok: false, errors: [friendlyStorageError(error)] };
    }
  }

  async function loadCheckpoint(projectId) {
    try {
      const value = await withTransaction(db, [STORES.checkpoints], 'readonly', (tx) => request(tx.objectStore(STORES.checkpoints).get(projectId)));
      return value ? value.execution : null;
    } catch (error) {
      return null;
    }
  }

  // The chunks of one finished shot and the checkpoint that marks it done,
  // written together: both or neither.
  async function saveShotChunks(projectId, shotId, chunks, execution) {
    try {
      await withTransaction(db, [STORES.chunks, STORES.checkpoints], 'readwrite', async (tx) => {
        tx.objectStore(STORES.chunks).put({ projectId, shotId, chunks }, chunkKey(projectId, shotId));
        tx.objectStore(STORES.checkpoints).put({ projectId, execution, updatedAt: Date.now() }, projectId);
        return true;
      });
      return { ok: true, errors: [] };
    } catch (error) {
      return { ok: false, errors: [friendlyStorageError(error)] };
    }
  }

  async function loadShotChunks(projectId) {
    try {
      const all = await withTransaction(db, [STORES.chunks], 'readonly', (tx) => request(tx.objectStore(STORES.chunks).getAll()));
      const out = {};
      for (const record of all || []) {
        if (!record || typeof record.shotId !== 'string' || record.projectId !== projectId) continue;
        out[record.shotId] = record.chunks || [];
      }
      return out;
    } catch (error) {
      return {};
    }
  }

  async function clearShotChunks(projectId) {
    try {
      await withTransaction(db, [STORES.chunks], 'readwrite', async (tx) => {
        const store = tx.objectStore(STORES.chunks);
        const all = await request(store.getAll());
        for (const record of all || []) {
          if (record && record.projectId === projectId) store.delete(chunkKey(projectId, record.shotId));
        }
        return true;
      });
      return { ok: true, errors: [] };
    } catch (error) {
      return { ok: false, errors: [friendlyStorageError(error)] };
    }
  }

  async function saveSpec(projectId, spec) {
    const check = validateShotSpec(spec);
    if (!check.ok) return { ok: false, errors: check.errors };
    try {
      await withTransaction(db, [STORES.specs], 'readwrite', async (tx) => { tx.objectStore(STORES.specs).put(spec, projectId); return true; });
      return { ok: true, errors: [] };
    } catch (error) {
      return { ok: false, errors: [friendlyStorageError(error)] };
    }
  }

  async function loadSpec(projectId) {
    try {
      return await withTransaction(db, [STORES.specs], 'readonly', (tx) => request(tx.objectStore(STORES.specs).get(projectId)));
    } catch (error) {
      return null;
    }
  }

  async function listProductions() {
    try {
      const all = await withTransaction(db, [STORES.manifests], 'readonly', (tx) => request(tx.objectStore(STORES.manifests).getAll()));
      return (all || []).map((manifest) => ({
        projectId: manifest.project.id,
        title: manifest.project.title,
        duration: manifest.project.duration,
        updatedAt: manifest.project.updatedAt || '',
      }));
    } catch (error) {
      return [];
    }
  }

  async function deleteProduction(projectId) {
    try {
      await withTransaction(db, [STORES.manifests, STORES.backups, STORES.specs, STORES.graphs, STORES.assets, STORES.checkpoints, STORES.chunks], 'readwrite', async (tx) => {
        for (const name of [STORES.manifests, STORES.backups, STORES.specs, STORES.graphs, STORES.assets, STORES.checkpoints]) {
          tx.objectStore(name).delete(projectId);
        }
        const chunks = await request(tx.objectStore(STORES.chunks).getAll());
        for (const record of chunks || []) {
          if (record && record.projectId === projectId) tx.objectStore(STORES.chunks).delete(chunkKey(projectId, record.shotId));
        }
        return true;
      });
      return { ok: true, errors: [] };
    } catch (error) {
      return { ok: false, errors: [friendlyStorageError(error)] };
    }
  }

  return {
    available,
    saveProduction,
    loadProduction,
    saveCheckpoint,
    loadCheckpoint,
    saveShotChunks,
    loadShotChunks,
    clearShotChunks,
    saveSpec,
    loadSpec,
    listProductions,
    deleteProduction,
  };
}
