/**
 * Softinza Website Health Checker — API
 *
 * Pipeline: Crawler -> raw data -> rule modules -> issues -> deterministic
 * scoring -> rule-based recommendations -> structured JSON -> (optional) LLM
 * summary -> UI / reports / email.
 */
require('./engine/loadEnv').loadEnv(); // read backend/.env before anything else
const express = require('express');
const cors = require('cors');

const { runScan } = require('./engine/scanRunner');
const { saveScan, trackEvent, getStats } = require('./engine/db');
const { validateTargetUrl, rateLimit, scanRateLimit } = require('./engine/safety');
const history = require('./engine/history');
const reports = require('./engine/reports');
const { emailReport } = require('./engine/emailReport');
const monitor = require('./engine/monitor');
const { store } = require('./engine/store');
const { notifyOwner } = require('./engine/notify');
const bulk = require('./engine/bulk');
const { startHousekeeping } = require('./engine/housekeeping');
const { startScanJob, getScanJob } = require('./engine/scanJob');
const path = require('path');

const app = express();
app.set('trust proxy', true);
const corsOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:3010,http://127.0.0.1:3010')
  .split(',').map((x) => x.trim()).filter(Boolean);
app.use(cors({ origin(origin, callback) {
  // Non-browser tools and same-origin requests do not send Origin.
  if (!origin || corsOrigins.includes(origin)) return callback(null, true);
  return callback(null, false);
} }));
app.use(express.json({ limit: '100kb' }));

const clampPages = (v, max = 25) => Math.min(Math.max(parseInt(v, 10) || 10, 1), max);

async function prepareScan(body, req) {
  const { url, scanMode = 'beginner', maxPages = 10, visitorId = null, source = null, includePerformance = true, includeBrowser = false, crawlFrom = 'links', urls = [] } = body || {};
  const check = await validateTargetUrl(url || '');
  if (!check.ok) return { error: check.error, status: 400 };
  if (!['links', 'sitemap', 'list'].includes(crawlFrom)) return { error: 'Unknown crawl method.', status: 400 };
  const list = [];
  if (crawlFrom === 'list') {
    const raw = (Array.isArray(urls) ? urls : []).map((u) => String(u).trim()).filter(Boolean).slice(0, 25);
    if (!raw.length) return { error: 'Add at least one URL to the list.', status: 400 };
    const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return null; } };
    for (const u of raw) {
      const c = await validateTargetUrl(u);
      if (!c.ok) return { error: `${u}: ${c.error}`, status: 400 };
      if (host(c.url) !== host(check.url)) return { error: `${u} is on a different website. A URL list must stay on ${host(check.url)}.`, status: 400 };
      list.push(c.url);
    }
  }
  const limit = scanRateLimit(req.ip);
  if (!limit.allowed) return { error: `Too many scans. Please try again in ${limit.retryAfterSec} seconds.`, status: 429 };
  return { check, list, visitorId, source, options: { scanMode: scanMode === 'advanced' ? 'advanced' : 'beginner', maxPages: clampPages(maxPages), includePerformance, includeBrowser: !!includeBrowser, crawlFrom, urls: list } };
}

async function saveScanResult(result, visitorId, source, req) {
  try { await history.saveScanResult(result, visitorId); } catch (e) { result.notices.push({ title: 'History not saved', evidence: e.message }); }
  saveScan({ ...result, visitorId }).catch(() => {});
  trackEvent({ type: 'scan', visitorId, headers: req.headers, meta: { source, target: result.target } }).catch(() => {});
  return result;
}

app.post('/api/scan', async (req, res) => {
  const prepared = await prepareScan(req.body, req);
  if (prepared.error) return res.status(prepared.status).json({ error: prepared.error });
  try {
    const result = await runScan(prepared.check.url, prepared.options);
    await saveScanResult(result, prepared.visitorId, prepared.source, req);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: `Scan failed: ${e.message}` });
  }
});

// Async counterpart for clients that need real scan stages. The original
// synchronous endpoint remains available for compatibility.
app.post('/api/scan/start', async (req, res) => {
  const prepared = await prepareScan(req.body, req);
  if (prepared.error) return res.status(prepared.status).json({ error: prepared.error });
  const jobId = startScanJob(async (onProgress) => {
    const result = await runScan(prepared.check.url, { ...prepared.options, onProgress });
    await saveScanResult(result, prepared.visitorId, prepared.source, req);
    return result;
  });
  return res.status(202).json({ ok: true, jobId, statusUrl: `/api/scan-jobs/${jobId}` });
});
app.get('/api/scan-jobs/:id', async (req, res) => {
  const job = await getScanJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'Scan job not found or expired.' });
  return res.json(job);
});

// ---- Competitor comparison (specific metrics only; counts as 2 scans)
app.post('/api/compare-sites', async (req, res) => {
  const { url, competitorUrl, maxPages = 8, visitorId = null } = req.body || {};
  const a = await validateTargetUrl(url || ''); const b = await validateTargetUrl(competitorUrl || '');
  if (!a.ok) return res.status(400).json({ error: `Your site: ${a.error}` });
  if (!b.ok) return res.status(400).json({ error: `Competitor: ${b.error}` });
  for (let i = 0; i < 2; i += 1) {
    const l = scanRateLimit(req.ip);
    if (!l.allowed) return res.status(429).json({ error: `Too many scans. Please try again in ${l.retryAfterSec} seconds.` });
  }
  try {
    const n = clampPages(maxPages, 10);
    const [ra, rb] = await Promise.all([runScan(a.url, { maxPages: n }), runScan(b.url, { maxPages: n })]);
    try { await history.saveScanResult(ra, visitorId); } catch (e) { /* history is best effort */ }
    const m = (r) => ({
      target: r.target, scanId: r.scanId, overallScore: r.overallScore, categoryScores: r.categoryScores, severityCounts: r.severityCounts, pagesScanned: r.pagesScanned,
      responseTimeMs: r.reports.server?.availability?.responseTimeMs ?? null, https: r.target.startsWith('https:'), sslDaysLeft: r.reports.ssl?.daysLeft ?? null,
      lcpMs: r.performance?.metrics?.LCP ?? null, pageSizeBytes: r.performance?.pageSizeBytes ?? null,
      hasSchema: (r.reports.schema?.pagesWithStructuredData || 0) > 0, hasSitemap: !!r.reports.indexability?.sitemap?.found, hasRobots: !!r.reports.indexability?.robots?.found,
      privacyPolicy: !!r.reports.business?.privacy?.privacyPolicyUrl, contactForm: !!r.reports.business?.contact?.contactForm, ctaOnHomepage: r.reports.business?.conversion?.ctaOnHomepage ?? null,
      issues: r.issues.length,
    });
    res.json({ note: 'Comparison uses only the listed metrics from a limited crawl; it is not a full competitive analysis.', yours: m(ra), competitor: m(rb) });
  } catch (e) { res.status(500).json({ error: `Comparison failed: ${e.message}` }); }
});

// ---- History & progress
app.get('/api/scans', async (req, res) => res.json({ scans: await history.listScans({ visitorId: req.query.visitorId, target: req.query.target }) }));
app.get('/api/scans/:id', async (req, res) => { const s = await history.getScan(req.params.id); if (!s) return res.status(404).json({ error: 'Scan not found' }); const { visitorId, ...rest } = s; res.json(rest); });
app.get('/api/compare', async (req, res) => {
  const a = await history.getScan(req.query.a); const b = await history.getScan(req.query.b);
  if (!a || !b) return res.status(404).json({ error: 'Scan not found' });
  if (a.target !== b.target) return res.status(400).json({ error: 'Both scans must be for the same website.' });
  const [older, newer] = a.scannedAt <= b.scannedAt ? [a, b] : [b, a];
  res.json(history.compareScans(older, newer));
});

// ---- Reports
app.get(/^\/api\/report\/([0-9a-fA-F-]{36})\.(pdf|html|md|json)$/, async (req, res) => {
  const [id, ext] = [req.params[0], req.params[1]];
  const r = await history.getScan(id);
  if (!r) return res.status(404).json({ error: 'Scan not found (reports are available for scans saved on this server).' });
  let cmp = null;
  if (req.query.compareTo) {
    const o = await history.getScan(req.query.compareTo);
    if (o && o.target === r.target) cmp = o.scannedAt <= r.scannedAt ? history.compareScans(o, r) : history.compareScans(r, o);
  }
  const host = (() => { try { return new URL(r.target).hostname; } catch (e) { return 'site'; } })();
  const base = `health-report-${host}-${r.scannedAt.slice(0, 10)}`;
  try {
    const brand = reports.brandOf(req.query);
    if (ext === 'pdf') { res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${base}.pdf"` }); return res.send(await reports.toPdf(r, cmp, brand)); }
    if (ext === 'md') { res.set({ 'Content-Type': 'text/markdown; charset=utf-8', 'Content-Disposition': `attachment; filename="${base}.md"` }); return res.send(reports.toMarkdown(r, cmp)); }
    if (ext === 'json') { res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${base}.json"` }); return res.send(reports.toJson(r, cmp)); }
    res.set('Content-Type', 'text/html; charset=utf-8'); return res.send(reports.toHtml(r, cmp, brand));
  } catch (e) { return res.status(500).json({ error: `Report failed: ${e.message}` }); }
});

// ---- Email report + monitoring
const emailHits = new Map();
app.post('/api/email-report', async (req, res) => {
  const { scanId, email } = req.body || {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email || '') || email.length > 120) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const r = await history.getScan(scanId);
  if (!r) return res.status(404).json({ error: 'Scan not found' });
  const ipL = rateLimit(`mail:${req.ip}`, { max: 5, windowMs: 3600000 });
  const addrL = rateLimit(`mailto:${email.toLowerCase()}`, { max: 3, windowMs: 24 * 3600000 });
  if (!ipL.allowed || !addrL.allowed) return res.status(429).json({ error: 'Too many emails requested. Please try again later.' });
  void emailHits;
  try { await emailReport(r, email); res.json({ ok: true }); }
  catch (e) { res.status(e.code === 'EMAIL_NOT_CONFIGURED' ? 503 : 502).json({ error: e.code === 'EMAIL_NOT_CONFIGURED' ? 'Email is not set up on this server yet.' : `Could not send email: ${e.message}` }); }
});

app.post('/api/monitors', async (req, res) => {
  const l = rateLimit(`mon:${req.ip}`, { max: 5, windowMs: 3600000 });
  if (!l.allowed) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  try {
    const r = await monitor.createMonitor(req.body || {});
    if (r.error) return res.status(400).json({ error: r.error });
    res.json({ ok: true, message: 'Check your inbox and click the confirmation link to start.' });
  } catch (e) { res.status(e.code === 'EMAIL_NOT_CONFIGURED' ? 503 : 500).json({ error: e.code === 'EMAIL_NOT_CONFIGURED' ? 'Email is not set up on this server yet.' : e.message }); }
});
const page = (t) => `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;max-width:520px;margin:60px auto"><h2>${t}</h2>`;
app.get('/api/monitors/confirm/:token', async (req, res) => ((await monitor.confirmMonitor(req.params.token)) ? res.send(page('Monitoring confirmed. You will get emails only when something needs your attention.')) : res.status(404).send(page('This link is invalid or already used.'))));
app.get('/api/monitors/unsubscribe/:token', async (req, res) => ((await monitor.removeMonitor(req.params.token)) ? res.send(page('You have been unsubscribed.')) : res.status(404).send(page('This link is invalid or already used.'))));

// ---- Admin (needs STATS_TOKEN in .env; sent as the x-stats-token header)
function adminOk(req, res) {
  const token = process.env.STATS_TOKEN;
  if (!token) { res.status(503).json({ error: 'Admin is disabled: set STATS_TOKEN in backend/.env first.' }); return false; }
  if (req.headers['x-stats-token'] !== token) { res.status(401).json({ error: 'Unauthorized' }); return false; }
  return true;
}



// ---- Screenshots taken by the deep browser check
app.get(/^\/api\/screenshots\/([0-9a-f-]{36})\/(desktop|mobile)\.jpg$/, (req, res) => {
  const root = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'), 'screenshots', req.params[0]);
  res.sendFile(`${req.params[1]}.jpg`, { root, headers: { 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } }, (err) => { if (err && !res.headersSent) res.status(404).json({ error: 'Screenshot not found (they are kept for a limited time).' }); });
});

// ---- Fix files generated from a scan
const FIX_TYPES = { 'sitemap.xml': 'application/xml', 'robots.txt': 'text/plain', 'schema.json': 'application/json', 'head-snippet.html': 'text/plain', 'meta-suggestions.md': 'text/markdown' };
app.get('/api/fixes/:scanId/:name', async (req, res) => {
  const type = FIX_TYPES[req.params.name];
  const r = type && (await history.getScan(req.params.scanId));
  const body = r && r.fixFiles && r.fixFiles[req.params.name];
  if (body === undefined) return res.status(404).json({ error: 'Fix file not found' });
  res.set({ 'Content-Type': `${type}; charset=utf-8`, 'X-Content-Type-Options': 'nosniff' });
  if (req.query.download) res.set('Content-Disposition', `attachment; filename="${req.params.name}"`);
  res.send(body);
});

// ---- Bulk scan (list of sites -> CSV)
app.post('/api/bulk', async (req, res) => {
  const max = parseInt(process.env.BULK_MAX_URLS || '10', 10);
  const raw = (Array.isArray(req.body?.urls) ? req.body.urls : []).map((u) => String(u).trim()).filter(Boolean);
  if (!raw.length) return res.status(400).json({ error: 'Add at least one website.' });
  if (raw.length > max) return res.status(400).json({ error: `Up to ${max} websites per bulk scan.` });
  const clean = [];
  for (const u of [...new Set(raw)]) { const c = await validateTargetUrl(u); if (!c.ok) return res.status(400).json({ error: `${u}: ${c.error}` }); clean.push(c.url); }
  for (let i = 0; i < clean.length; i += 1) { const l = scanRateLimit(req.ip); if (!l.allowed) return res.status(429).json({ error: `Too many scans. Please try again in ${l.retryAfterSec} seconds.` }); }
  res.json({ ok: true, jobId: bulk.startBulk(clean, { maxPages: Math.min(Math.max(parseInt(req.body?.maxPages, 10) || 3, 1), 10), visitorId: req.body?.visitorId || null }) });
});
app.get(/^\/api\/bulk\/([0-9a-f-]{36})(\.csv)?$/, (req, res) => {
  const job = bulk.getJob(req.params[0]);
  if (!job) return res.status(404).json({ error: 'Bulk job not found (jobs are kept for one hour).' });
  if (req.params[1]) { res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="bulk-health-scan.csv"' }); return res.send(bulk.toCsv(job)); }
  res.json({ id: job.id, done: job.done, rows: job.rows });
});

// ---- Public config for the UI
app.get('/api/config', (req, res) => res.json({
  leadGate: process.env.LEAD_GATE === 'true',
  brandName: reports.brandOf({}).name,
  emailEnabled: !!(process.env.RESEND_API_KEY || process.env.SMTP_HOST || process.env.MAIL_DEV_LOG === 'true'),
  telegramEnabled: !!process.env.TELEGRAM_BOT_TOKEN,
  maxBulkUrls: parseInt(process.env.BULK_MAX_URLS || '10', 10),
}));

// ---- Leads (people who ask for a report). Consent is required.
app.post('/api/leads', async (req, res) => {
  const { email, name = '', phone = '', scanId = null, consent = false, source = null } = req.body || {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email || '') || email.length > 120) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (consent !== true) return res.status(400).json({ error: 'Please tick the consent box so we can contact you about your report.' });
  const l = rateLimit(`lead:${req.ip}`, { max: 10, windowMs: 3600000 });
  if (!l.allowed) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  const scan = scanId ? await history.getScan(scanId) : null;
  const lead = await store.leads.add({ email: email.toLowerCase(), name: String(name).slice(0, 80), phone: String(phone).slice(0, 30), scanId: scan ? scanId : null, target: scan ? scan.target : null, overallScore: scan ? scan.overallScore : null, consent: true, source: source ? String(source).slice(0, 40) : null });
  notifyOwner('New lead from the Website Health Checker', `${lead.name || '(no name)'} <${lead.email}> ${lead.phone || ''}\nSite: ${lead.target || '-'} · score: ${lead.overallScore ?? '-'}`).catch(() => {});
  res.json({ ok: true });
});

// ---- Share a report with a link that expires (7 days by default)
app.post('/api/share', async (req, res) => {
  const { scanId, days = 7 } = req.body || {};
  const r = await history.getScan(scanId);
  if (!r) return res.status(404).json({ error: 'Scan not found' });
  const l = rateLimit(`share:${req.ip}`, { max: 30, windowMs: 3600000 });
  if (!l.allowed) return res.status(429).json({ error: 'Too many share links. Please try again later.' });
  const { token, expiresAt } = await store.shares.create(scanId, parseInt(days, 10) || 7);
  const base = (process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  res.json({ ok: true, url: `${base}/api/s/${token}`, pdfUrl: `${base}/api/s/${token}.pdf`, expiresAt });
});
app.get(/^\/api\/s\/([0-9a-f]{36})(?:\.(pdf|html))?$/, async (req, res) => {
  const share = await store.shares.get(req.params[0]);
  const r = share && (await history.getScan(share.scanId));
  if (!r) return res.status(404).send('<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;max-width:520px;margin:60px auto"><h2>This link has expired or does not exist.</h2>');
  const brand = reports.brandOf(req.query);
  if (req.params[1] === 'pdf') { res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="health-report.pdf"' }); return res.send(await reports.toPdf(r, null, brand)); }
  res.set({ 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow' });
  return res.send(reports.toHtml(r, null, brand));
});

// ---- Admin dashboard data
app.get('/api/admin/summary', async (req, res) => {
  if (!adminOk(req, res)) return;
  const scans = await store.scans.recent(1000);
  const leads = await store.leads.recent(1000);
  const monitors = await monitor.load();
  const day = (iso) => String(iso).slice(0, 10);
  const perDay = {};
  scans.forEach((s) => { perDay[day(s.scannedAt)] = (perDay[day(s.scannedAt)] || 0) + 1; });
  const last7 = [...Array(7)].map((_, i) => { const d = new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10); return { date: d, scans: perDay[d] || 0 }; });
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
  const byHost = {};
  scans.forEach((s) => { const h = host(s.target); (byHost[h] = byHost[h] || { host: h, scans: 0, last: s.overallScore }).scans += 1; });
  const avg = scans.length ? Math.round(scans.reduce((a, s) => a + (s.overallScore || 0), 0) / scans.length) : null;
  const cats = {};
  scans.forEach((s) => Object.entries(s.categoryScores || {}).forEach(([c, v]) => { (cats[c] = cats[c] || []).push(v); }));
  res.json({
    backend: await store.backend(),
    totals: { scans: scans.length, leads: leads.length, monitors: monitors.length, confirmedMonitors: monitors.filter((m) => m.confirmed).length },
    averageScore: avg,
    categoryAverages: Object.fromEntries(Object.entries(cats).map(([c, v]) => [c, Math.round(v.reduce((a, b) => a + b, 0) / v.length)])),
    last7days: last7,
    topSites: Object.values(byHost).sort((a, b) => b.scans - a.scans).slice(0, 10),
    lowestScoring: [...scans].sort((a, b) => a.overallScore - b.overallScore).slice(0, 8).map((s) => ({ target: s.target, overallScore: s.overallScore, scannedAt: s.scannedAt })),
    recentScans: scans.slice(0, 10).map((s) => ({ target: s.target, overallScore: s.overallScore, scannedAt: s.scannedAt, issueCount: s.issueCount })),
    note: 'Based on the newest 1000 stored scans.',
  });
});
app.get('/api/admin/leads', async (req, res) => { if (!adminOk(req, res)) return; res.json({ leads: await store.leads.recent(500) }); });

// ---- Analytics
app.post('/api/event', async (req, res) => {
  const { type, visitorId = null, meta = {} } = req.body || {};
  if (!['page_view', 'category_view', 'cta_click', 'tab_view'].includes(type)) return res.status(400).json({ error: 'Unknown event type' });
  await trackEvent({ type, visitorId, headers: req.headers, meta }).catch(() => {});
  res.json({ ok: true });
});
app.get('/api/stats', async (req, res) => {
  if (!adminOk(req, res)) return;
  res.json(await getStats());
});
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 8010;
if (require.main === module) {
  app.listen(PORT, async () => {
    console.log(`Softinza Website Health Checker API running on port ${PORT}`);
    console.log(`[store] history, leads and monitors are stored in: ${await store.init()}`);
  });
  if (process.env.DISABLE_SCHEDULER !== 'true') { monitor.startScheduler(); startHousekeeping(); }
}
module.exports = app;
module.exports.adminOk = adminOk;
