/**
 * Storage layer. One interface, two backends:
 *   - MongoDB   when MONGODB_URI is set and the connection works
 *   - JSON files in DATA_DIR  otherwise (works anywhere, but is lost on hosts with a temporary disk)
 *
 * Stored: scan results (history), leads, monitors, share links.
 * A scan result is saved as a JSON string inside the document, so website-controlled
 * text can never create invalid MongoDB field names.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getDb } = require('./db');

let injected = null; // tests can inject a fake database
const DIR = () => process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const RETENTION_DAYS = () => parseInt(process.env.HISTORY_RETENTION_DAYS || '180', 10);
const MAX_FILE_SCANS = () => parseInt(process.env.HISTORY_MAX_SCANS || '500', 10);

const mdb = async () => injected || getDb();
const validId = (id) => /^[0-9a-f-]{36}$/i.test(String(id || ''));

// ---------------------------------------------------------------- file helpers
const fp = (...p) => path.join(DIR(), ...p);
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; } };
function writeJson(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); const t = `${file}.tmp`; fs.writeFileSync(t, JSON.stringify(data)); fs.renameSync(t, file); }

const summaryOf = (r, visitorId) => ({
  id: r.scanId, target: r.target, scannedAt: r.scannedAt, overallScore: r.overallScore, categoryScores: r.categoryScores,
  issueCount: r.issues.length, severityCounts: r.severityCounts, visitorId: visitorId || null,
});

const store = {
  _inject(db) { injected = db; },
  async backend() { return (await mdb()) ? 'mongodb' : 'file'; },

  /** Creates indexes (safe to call repeatedly). Returns the backend name. */
  async init() {
    const d = await mdb();
    if (!d) return 'file';
    try {
      await d.collection('scan_results').createIndex({ createdAt: 1 }, { expireAfterSeconds: RETENTION_DAYS() * 86400 });
      await d.collection('scan_results').createIndex({ visitorId: 1, scannedAt: -1 });
      await d.collection('leads').createIndex({ createdAt: -1 });
      await d.collection('events').createIndex({ createdAt: -1 });
      await d.collection('shares').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      await d.collection('scan_jobs').createIndex({ updatedAt: 1 }, { expireAfterSeconds: 3600 });
    } catch (e) { console.log(`[store] index creation warning: ${e.message}`); }
    return 'mongodb';
  },

  scans: {
    async save(result, visitorId = null) {
      const d = await mdb();
      const sum = summaryOf(result, visitorId);
      if (d) {
        await d.collection('scan_results').replaceOne({ _id: result.scanId }, { _id: result.scanId, ...sum, createdAt: new Date(), resultJson: JSON.stringify({ ...result, visitorId }) }, { upsert: true });
        return;
      }
      writeJson(fp('scans', `${result.scanId}.json`), { ...result, visitorId });
      let idx = readJson(fp('scan-index.json'), []);
      idx = [sum, ...idx.filter((e) => e.id !== result.scanId)];
      if (idx.length > MAX_FILE_SCANS()) { idx.slice(MAX_FILE_SCANS()).forEach((e) => { try { fs.unlinkSync(fp('scans', `${e.id}.json`)); } catch (x) { /* ignore */ } }); idx = idx.slice(0, MAX_FILE_SCANS()); }
      writeJson(fp('scan-index.json'), idx);
    },
    async get(id) {
      if (!validId(id)) return null;
      const d = await mdb();
      if (d) { const doc = await d.collection('scan_results').findOne({ _id: id }); return doc ? JSON.parse(doc.resultJson) : null; }
      return readJson(fp('scans', `${id}.json`), null);
    },
    async list({ visitorId, target } = {}) {
      if (!visitorId) return [];
      const d = await mdb();
      let rows;
      if (d) rows = await d.collection('scan_results').find({ visitorId }, { projection: { resultJson: 0 } }).sort({ scannedAt: -1 }).limit(100).toArray();
      else rows = readJson(fp('scan-index.json'), []).filter((e) => e.visitorId === visitorId);
      return rows.filter((e) => !target || e.target === target).map((e) => ({ id: e.id || e._id, target: e.target, scannedAt: e.scannedAt, overallScore: e.overallScore, categoryScores: e.categoryScores, issueCount: e.issueCount, severityCounts: e.severityCounts }));
    },
    /** Newest scans (summary only) for the admin dashboard. */
    async recent(limit = 500) {
      const d = await mdb();
      if (d) return (await d.collection('scan_results').find({}, { projection: { resultJson: 0 } }).sort({ scannedAt: -1 }).limit(limit).toArray()).map((e) => ({ ...e, id: e.id || e._id }));
      return readJson(fp('scan-index.json'), []).slice(0, limit);
    },
  },

  scanJobs: {
    async save(job) {
      const d = await mdb();
      if (d) {
        await d.collection('scan_jobs').replaceOne({ _id: job.jobId }, { _id: job.jobId, ...job }, { upsert: true });
        return;
      }
      // scanJob.js owns the atomic file snapshot fallback.
    },
    async get(id) {
      const d = await mdb();
      if (!d) return null;
      const job = await d.collection('scan_jobs').findOne({ _id: id });
      if (!job) return null;
      const { _id, ...rest } = job;
      return rest;
    },
    async removeExpired(before) {
      const d = await mdb();
      if (d) await d.collection('scan_jobs').deleteMany({ updatedAt: { $lt: before } });
    },
  },

  leads: {
    async add(lead) {
      const doc = { id: crypto.randomUUID(), ...lead, createdAt: new Date().toISOString() };
      const d = await mdb();
      if (d) await d.collection('leads').insertOne({ ...doc, _id: doc.id });
      else writeJson(fp('leads.json'), [doc, ...readJson(fp('leads.json'), [])].slice(0, 5000));
      return doc;
    },
    async recent(limit = 200) {
      const d = await mdb();
      if (d) return (await d.collection('leads').find({}).sort({ createdAt: -1 }).limit(limit).toArray()).map(({ _id, ...r }) => r);
      return readJson(fp('leads.json'), []).slice(0, limit);
    },
  },

  monitors: {
    async all() {
      const d = await mdb();
      if (d) return (await d.collection('monitors').find({}).toArray()).map(({ _id, ...m }) => m);
      return readJson(fp('monitors.json'), []);
    },
    async saveAll(list) {
      const d = await mdb();
      if (d) {
        const col = d.collection('monitors');
        if (list.length) await col.bulkWrite(list.map((m) => ({ replaceOne: { filter: { _id: m.id }, replacement: { _id: m.id, ...m }, upsert: true } })));
        await col.deleteMany({ _id: { $nin: list.map((m) => m.id) } });
        return;
      }
      writeJson(fp('monitors.json'), list);
    },
  },

  shares: {
    async create(scanId, days = 7) {
      const token = crypto.randomBytes(18).toString('hex');
      const expiresAt = new Date(Date.now() + Math.min(Math.max(days, 1), 30) * 86400000);
      const d = await mdb();
      if (d) await d.collection('shares').insertOne({ _id: token, scanId, expiresAt, createdAt: new Date() });
      else {
        const list = readJson(fp('shares.json'), []).filter((s) => Date.parse(s.expiresAt) > Date.now());
        list.push({ token, scanId, expiresAt: expiresAt.toISOString() });
        writeJson(fp('shares.json'), list);
      }
      return { token, expiresAt: expiresAt.toISOString() };
    },
    async get(token) {
      if (!/^[0-9a-f]{36}$/.test(String(token || ''))) return null;
      const d = await mdb();
      if (d) { const s = await d.collection('shares').findOne({ _id: token }); return s && new Date(s.expiresAt).getTime() > Date.now() ? { scanId: s.scanId, expiresAt: new Date(s.expiresAt).toISOString() } : null; }
      const s = readJson(fp('shares.json'), []).find((x) => x.token === token);
      return s && Date.parse(s.expiresAt) > Date.now() ? { scanId: s.scanId, expiresAt: s.expiresAt } : null;
    },
  },
};

module.exports = { store, validId };
