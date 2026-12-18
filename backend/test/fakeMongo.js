/** Tiny in-memory stand-in for the MongoDB driver (only the calls store.js makes). For tests, NOT a substitute for a real database. */
function match(doc, f) {
  return Object.entries(f || {}).every(([k, v]) => {
    const x = doc[k];
    if (v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v)) {
      if ('$nin' in v) return !v.$nin.includes(x);
      if ('$gte' in v) return x >= v.$gte;
      if ('$lt' in v) return x < v.$lt;
      if ('$ne' in v) return x !== v.$ne;
    }
    return x === v;
  });
}
class Cursor {
  constructor(rows, proj) { this.rows = rows; this.proj = proj; }
  sort(s) { const [k, d] = Object.entries(s)[0]; this.rows = [...this.rows].sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * d); return this; }
  limit(n) { this.rows = this.rows.slice(0, n); return this; }
  async toArray() { return this.rows.map((r) => { const c = { ...r }; Object.entries(this.proj || {}).forEach(([k, v]) => { if (v === 0) delete c[k]; }); return c; }); }
}
function fakeDb() {
  const cols = {}; const indexes = [];
  const col = (n) => {
    cols[n] = cols[n] || [];
    const rows = cols[n];
    return {
      async insertOne(d) { if (d._id !== undefined && rows.some((r) => r._id === d._id)) throw new Error('E11000 duplicate key'); rows.push({ ...d }); return { insertedId: d._id }; },
      async replaceOne(f, d, o = {}) { const i = rows.findIndex((r) => match(r, f)); if (i >= 0) rows[i] = { ...d }; else if (o.upsert) rows.push({ ...d }); return {}; },
      async findOne(f) { const r = rows.find((x) => match(x, f)); return r ? { ...r } : null; },
      find(f, o = {}) { return new Cursor(rows.filter((r) => match(r, f)), o.projection); },
      async deleteMany(f) { for (let i = rows.length - 1; i >= 0; i -= 1) if (match(rows[i], f)) rows.splice(i, 1); return {}; },
      async bulkWrite(ops) { for (const op of ops) { const { filter, replacement, upsert } = op.replaceOne; const i = rows.findIndex((r) => match(r, filter)); if (i >= 0) rows[i] = { ...replacement }; else if (upsert) rows.push({ ...replacement }); } return {}; },
      async countDocuments(f) { return rows.filter((r) => match(r, f)).length; },
      async createIndex(spec, opts) { indexes.push({ n, spec, opts }); return 'idx'; },
    };
  };
  return { collection: col, _cols: cols, _indexes: indexes };
}
module.exports = { fakeDb };
