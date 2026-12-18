/**
 * Duplicate tags / duplicate code on the same page: two <title> tags, repeated
 * meta description, the same script or stylesheet included more than once,
 * repeated element IDs, identical JSON-LD blocks.
 */
const { makeIssue } = require('../engine/issueSchema');

function analyzeDuplicates(pages) {
  const issues = [];
  const add = (page, category, title, severity, location, evidence, explanation) =>
    issues.push(makeIssue({ category, title, severity, affectedUrl: page.url, location, evidence, explanation }));
  const norm = (u) => String(u || '').split('#')[0].replace(/[?&]ver=[^&]*/i, '').trim();

  for (const page of pages) {
    if (!page.html || page.statusCode !== 200) continue;
    const $ = page.dom();

    const titles = $('title').length;
    if (titles > 1) add(page, 'SEO', 'Multiple Title Tags', 'medium', '<head>', `${titles} <title> tags found: ${$('title').map((_, e) => `"${$(e).text().trim().slice(0, 40)}"`).get().join(', ')}.`, 'Search engines may pick the wrong title. A page should have exactly one.');
    const desc = $('meta[name="description" i]').toArray();
    if (desc.length > 1) add(page, 'SEO', 'Duplicate Meta Description Tags', 'medium', '<head>', `${desc.length} meta description tags with ${new Set(desc.map((d) => $(d).attr('content'))).size} different text(s).`, 'Conflicting descriptions are confusing; search engines may ignore all of them.');
    const vp = $('meta[name="viewport" i]').length;
    if (vp > 1) add(page, 'Mobile', 'Duplicate Viewport Tags', 'low', '<head>', `${vp} viewport meta tags found.`, 'Only one viewport tag should exist; the browser may use an unexpected one.');

    const count = (list) => list.reduce((m, v) => m.set(v, (m.get(v) || 0) + 1), new Map());
    const scripts = [...count($('script[src]').map((_, e) => norm($(e).attr('src'))).get())].filter(([, n]) => n > 1);
    if (scripts.length) add(page, 'Resources', 'Same Script Loaded More Than Once', 'medium', '<script src>', `${scripts.length} script(s) included multiple times, e.g. ${scripts[0][0]} (${scripts[0][1]}×).`, 'Loading the same code twice wastes bandwidth and can run it twice, causing bugs such as double tracking or double event handlers.');
    const sheets = [...count($('link[rel="stylesheet"]').map((_, e) => norm($(e).attr('href'))).get())].filter(([, n]) => n > 1);
    if (sheets.length) add(page, 'Resources', 'Same Stylesheet Loaded More Than Once', 'low', '<link rel="stylesheet">', `${sheets.length} stylesheet(s) included multiple times, e.g. ${sheets[0][0]} (${sheets[0][1]}×).`, 'Duplicate stylesheets add download and render work for no benefit.');

    const ids = [...count($('[id]').map((_, e) => $(e).attr('id')).get().filter(Boolean))].filter(([, n]) => n > 1);
    if (ids.length) add(page, 'Accessibility', 'Duplicate Element IDs', ids.length >= 5 ? 'medium' : 'low', 'HTML ids', `${ids.length} id value(s) used more than once, e.g. "${ids[0][0]}" (${ids[0][1]}×).`, 'IDs must be unique. Duplicates break label-to-field links, anchors and scripts, and confuse screen readers.');

    const ld = $('script[type="application/ld+json"]').map((_, e) => $(e).contents().text().replace(/\s+/g, '')).get().filter(Boolean);
    const dupLd = [...count(ld)].filter(([, n]) => n > 1);
    if (dupLd.length) add(page, 'SEO', 'Duplicate Structured Data Block', 'low', 'JSON-LD', `${dupLd.length} identical JSON-LD block(s) repeated.`, 'Repeated structured data can be flagged as duplicate entities in Search Console.');
  }
  return { issues };
}
module.exports = { analyzeDuplicates };
