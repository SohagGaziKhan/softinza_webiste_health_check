/** Content analysis: thin pages, near-duplicate pages, long pages with no subheadings. A rough guide, not a quality verdict. */
const { makeIssue } = require('../engine/issueSchema');
const { textOf } = require('../engine/pageState');

const UTILITY = /(contact|privacy|terms|policy|login|log-in|register|sign-?up|cart|checkout|thank|404|search|account|dashboard|404)/i;
const words = (t) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
function shingles(ws, n = 5) { const s = new Set(); for (let i = 0; i + n <= ws.length; i += 1) s.add(ws.slice(i, i + n).join(' ').toLowerCase()); return s; }
function jaccard(a, b) { if (!a.size || !b.size) return 0; let inter = 0; for (const x of a) if (b.has(x)) inter += 1; return inter / (a.size + b.size - inter); }

function analyzeContent(pages) {
  const issues = []; const html = pages.filter((p) => p.html && p.statusCode === 200);
  const report = { pages: [] };
  const info = html.map((p) => { const ws = words(textOf(p)); return { page: p, ws, count: ws.length, sh: shingles(ws), path: (() => { try { return new URL(p.baseUrl).pathname; } catch (e) { return '/'; } })() }; });
  const add = (page, title, severity, evidence, explanation) => issues.push(makeIssue({ category: 'SEO', title, severity, affectedUrl: page.url, location: 'Page text', evidence, explanation }));

  info.forEach((i, idx) => {
    report.pages.push({ url: i.page.url, words: i.count });
    if (UTILITY.test(i.path) || i.path === '/' && idx === 0 && false) return;
    if (i.count < 100) add(i.page, 'Very Thin Content', 'medium', `Only ${i.count} words of text.`, 'Pages with almost no text give search engines little to rank and visitors little to read.');
    else if (i.count < 250) add(i.page, 'Thin Content', 'low', `${i.count} words of text.`, 'Short pages can still rank, but pages that answer a question fully usually need more depth.');
    const $ = i.page.dom();
    if (i.count > 800 && $('h2, h3').length === 0) add(i.page, 'Long Page Without Subheadings', 'low', `${i.count} words and no H2/H3 headings.`, 'Subheadings make long pages scannable and help search engines understand the structure.');
  });
  for (let a = 0; a < info.length; a += 1) {
    for (let b = a + 1; b < info.length; b += 1) {
      if (info[a].count < 80 || info[b].count < 80) continue;
      const sim = jaccard(info[a].sh, info[b].sh);
      if (sim >= 0.85) add(info[b].page, 'Near-Duplicate Page Content', sim >= 0.95 ? 'high' : 'medium', `${Math.round(sim * 100)}% of the text matches ${info[a].page.url}.`, 'Search engines may show only one of the two pages, or treat the content as low-value duplicates. Merge the pages or make them clearly different.');
    }
  }
  return { issues, report };
}
module.exports = { analyzeContent };
