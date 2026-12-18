/** Scan history (stored through engine/store.js: MongoDB or files) + before/after comparison. */
const { store, validId } = require('./store');

const saveScanResult = (result, visitorId = null) => store.scans.save(result, visitorId);
const getScan = (id) => store.scans.get(id);
const listScans = (opts) => store.scans.list(opts);

const issueKey = (i) => `${i.category}|${i.title}|${i.affectedUrl || i.sourcePage || ''}|${i.brokenUrl || i.location || ''}`;

function compareScans(older, newer) {
  const a = new Map(older.issues.map((i) => [issueKey(i), i]));
  const b = new Map(newer.issues.map((i) => [issueKey(i), i]));
  const fixed = [...a].filter(([k]) => !b.has(k)).map(([, i]) => i);
  const added = [...b].filter(([k]) => !a.has(k)).map(([, i]) => i);
  const remaining = [...b].filter(([k]) => a.has(k)).map(([, i]) => i);
  const cats = [...new Set([...Object.keys(older.categoryScores), ...Object.keys(newer.categoryScores)])];
  return {
    older: { scanId: older.scanId, scannedAt: older.scannedAt, overallScore: older.overallScore },
    newer: { scanId: newer.scanId, scannedAt: newer.scannedAt, overallScore: newer.overallScore },
    overallChange: newer.overallScore - older.overallScore,
    categories: cats.map((c) => ({ category: c, before: older.categoryScores[c] ?? null, after: newer.categoryScores[c] ?? null, change: older.categoryScores[c] != null && newer.categoryScores[c] != null ? newer.categoryScores[c] - older.categoryScores[c] : null })),
    counts: { fixed: fixed.length, new: added.length, remaining: remaining.length },
    fixed: fixed.slice(0, 100), new: added.slice(0, 100),
  };
}

module.exports = { saveScanResult, getScan, listScans, compareScans, validId };
