/** Fix Priority Planner: groups issues by priority with a tick-able checklist. */
const PRIORITY = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
const ORDER = ['critical', 'high', 'medium', 'low'];
const EFFORT_RANK = { quick: 0, moderate: 1, involved: 2 };

function buildFixPlan(issues) {
  const groups = new Map();
  for (const i of issues) {
    const key = `${i.severity}|${i.category}|${i.title}`;
    const g = groups.get(key) || { id: `fix-${groups.size + 1}`, priority: PRIORITY[i.severity], severity: i.severity, category: i.category, title: i.title, count: 0, affectedUrls: [], howToFix: i.recommendation?.howToFix || [], developerNote: i.recommendation?.developerNote || '', effort: i.recommendation?.effort || 'moderate', whyItMatters: i.explanation };
    g.count += 1;
    const u = i.affectedUrl || i.sourcePage;
    if (u && !g.affectedUrls.includes(u) && g.affectedUrls.length < 10) g.affectedUrls.push(u);
    groups.set(key, g);
  }
  const list = [...groups.values()].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity) || EFFORT_RANK[a.effort] - EFFORT_RANK[b.effort] || b.count - a.count);
  return ORDER.map((sev) => ({ priority: PRIORITY[sev], severity: sev, items: list.filter((g) => g.severity === sev) })).filter((g) => g.items.length);
}
module.exports = { buildFixPlan };
