// job-manager.js - tracks generation jobs without losing state on navigation.

export const JOB_STATES = ['idle', 'queued', 'running', 'completed', 'failed', 'cancelled'];

export function createJobManager() {
  const jobs = new Map();

  const start = (promptId, meta = {}) => {
    if (!promptId) return { ok: false, error: 'A job needs a prompt id.' };
    if (jobs.has(promptId)) return { ok: false, error: 'That job is already being tracked.', job: jobs.get(promptId) };
    const job = { promptId, state: 'queued', progress: 0, images: [], error: '', ...meta };
    jobs.set(promptId, job);
    return { ok: true, job };
  };

  const update = (promptId, patch = {}) => {
    const job = jobs.get(promptId);
    if (!job) return { ok: false, error: 'Unknown job.' };
    if (patch.state && !JOB_STATES.includes(patch.state)) {
      return { ok: false, error: 'Unknown job state: ' + patch.state };
    }
    Object.assign(job, patch);
    return { ok: true, job };
  };

  // A job that is still queued must never be reported as a finished image.
  const finish = (promptId, images = []) => {
    const job = jobs.get(promptId);
    if (!job) return { ok: false, error: 'Unknown job.' };
    if (job.state === 'queued' || job.state === 'running') {
      if (!images.length) return { ok: false, error: 'No output images, so the job cannot be completed.' };
      job.state = 'completed';
      job.progress = 1;
      job.images = images.slice();
      return { ok: true, job };
    }
    return { ok: false, error: 'Job is not running: ' + job.state };
  };

  const fail = (promptId, error) => update(promptId, { state: 'failed', error: String(error || 'Generation failed.') });
  const cancel = (promptId) => update(promptId, { state: 'cancelled' });
  const get = (promptId) => jobs.get(promptId) || null;
  const list = () => Array.from(jobs.values());
  const clear = () => jobs.clear();

  return { start, update, finish, fail, cancel, get, list, clear };
}
