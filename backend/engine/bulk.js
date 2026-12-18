/** Bulk scan (agencies): a list of websites scanned one after another in the background; results downloadable as CSV. Jobs live in memory for one hour. */
const crypto = require('crypto');
const { runScan } = require('./scanRunner');
const history = require('./history');

const jobs = new Map();
const TTL_MS = 3600 * 1000;
const CATS = ['Performance', 'SEO', 'Mobile', 'Security', 'Accessibility', 'Technical', 'Resources', 'Business', 'Content', 'Social'];

function startBulk(urls, { maxPages = 3, visitorId = null } = {}) {
  const now = Date.now();
  for (const [k, j] of jobs) if (now - j.createdAt > TTL_MS) jobs.delete(k);
  const job = { id: crypto.randomUUID(), createdAt: now, done: false, rows: urls.map((u) => ({ url: u, status: 'queued' })) };
  jobs.set(job.id, job);
  (async () => {
    for (const row of job.rows) {
      row.status = 'running';
      try {
        const r = await runScan(row.url, { maxPages, includePerformance: false, delayMs: 150 });
        await history.saveScanResult(r, visitorId).catch(() => {});
        Object.assign(row, { status: 'done', scanId: r.scanId, overallScore: r.overallScore, categoryScores: r.categoryScores, counts: r.severityCounts, issues: r.issues.length, topIssue: (r.issues.find((i) => ['critical', 'high'].includes(i.severity)) || r.issues[0] || {}).title || '', reliability: r.reliability.level });
      } catch (e) { Object.assign(row, { status: 'error', error: String(e.message).slice(0, 160) }); }
    }
    job.done = true;
  })();
  return job.id;
}

const getJob = (id) => jobs.get(id) || null;
const esc = (v) => { const t = String(v ?? ''); return /[",\n]/.test(t) || /^[=+\-@]/.test(t) ? `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"` : t; }; // also blocks spreadsheet formula injection

function toCsv(job) {
  const head = ['url', 'status', 'overall_score', ...CATS.map((c) => c.toLowerCase()), 'critical', 'high', 'medium', 'low', 'top_issue', 'reliability', 'error'];
  const lines = [head.join(',')];
  for (const r of job.rows) lines.push([r.url, r.status, r.overallScore, ...CATS.map((c) => r.categoryScores?.[c]), r.counts?.critical, r.counts?.high, r.counts?.medium, r.counts?.low, r.topIssue, r.reliability, r.error].map(esc).join(','));
  return lines.join('\n') + '\n';
}
module.exports = { startBulk, getJob, toCsv };
