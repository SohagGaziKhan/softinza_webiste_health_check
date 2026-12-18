const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { store } = require('./store');

const jobs = new Map();
const RETAIN_MS = 60 * 60 * 1000;
const jobsFile = () => path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'scan-jobs.json');

function persist() {
  try {
    const file = jobsFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify([...jobs.values()]));
    fs.renameSync(tmp, file);
  } catch (e) { /* Job status must never break a scan. */ }
}

function persistMongo(job) {
  store.scanJobs.save(job).catch(() => {});
}

function restore() {
  try {
    const saved = JSON.parse(fs.readFileSync(jobsFile(), 'utf8'));
    for (const job of Array.isArray(saved) ? saved : []) {
      if (!job?.jobId || Date.parse(job.updatedAt) < Date.now() - RETAIN_MS) continue;
      if (job.status === 'queued' || job.status === 'running') {
        jobs.set(job.jobId, { ...job, status: 'failed', stage: 'failed', error: 'Scan was interrupted by a server restart.', updatedAt: new Date().toISOString() });
      } else jobs.set(job.jobId, job);
    }
  } catch (e) { /* No job file yet. */ }
}

function update(id, patch) {
  const current = jobs.get(id);
  if (!current) return;
  jobs.set(id, { ...current, ...patch, updatedAt: new Date().toISOString() });
  persist();
  persistMongo(jobs.get(id));
}

function startScanJob(run) {
  const id = crypto.randomUUID();
  jobs.set(id, { jobId: id, status: 'queued', stage: 'queued', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  persist();
  persistMongo(jobs.get(id));
  Promise.resolve().then(async () => {
    update(id, { status: 'running', stage: 'validating' });
    const result = await run((progress) => update(id, { status: 'running', ...progress }));
    update(id, { status: 'completed', stage: 'completed', scanId: result.scanId, resultSummary: { target: result.target, overallScore: result.overallScore, issueCount: result.issues.length } });
  }).catch((error) => update(id, { status: 'failed', stage: 'failed', error: error.message || String(error) }));
  return id;
}

async function getScanJob(id) {
  const local = jobs.get(id);
  if (local) return local;
  return store.scanJobs.get(id);
}

const cleanup = setInterval(() => {
  const cutoff = Date.now() - RETAIN_MS;
  for (const [id, job] of jobs) if (Date.parse(job.updatedAt) < cutoff) jobs.delete(id);
  persist();
  store.scanJobs.removeExpired(new Date(cutoff)).catch(() => {});
}, 10 * 60 * 1000);
cleanup.unref();

restore();

module.exports = { startScanJob, getScanJob };
