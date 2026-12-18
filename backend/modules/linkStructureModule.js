/** Internal link structure: click depth, weakly linked pages, generic link text, link overload, internal nofollow. */
const { makeIssue } = require('../engine/issueSchema');
const { norm } = require('./indexabilityModule');

const GENERIC = /^(click here|here|read more|more|learn more|details|link|this|continue|see more|view more|click|read|পড়ুন|আরও|বিস্তারিত|এখানে)$/i;

function analyzeLinkStructure(pages, ctx = {}) {
  const issues = []; const html = pages.filter((p) => p.html && p.statusCode === 200);
  if (html.length < 2) return { issues, report: null };
  const key = (u) => norm(u);
  const byKey = new Map(html.map((p) => [key(p.url), p]));
  const inbound = new Map(html.map((p) => [key(p.url), new Set()]));
  const out = new Map();
  for (const p of html) {
    const targets = new Set(p.internalLinks.map(key).filter((k) => byKey.has(k) && k !== key(p.url)));
    out.set(key(p.url), targets);
    targets.forEach((t) => inbound.get(t).add(key(p.url)));
  }
  // click depth from the homepage (shortest path through crawled pages)
  const start = key(html[0].url); const depth = new Map([[start, 0]]); const q = [start];
  while (q.length) { const c = q.shift(); for (const t of out.get(c) || []) if (!depth.has(t)) { depth.set(t, depth.get(c) + 1); q.push(t); } }

  const add = (page, title, severity, location, evidence, explanation) => issues.push(makeIssue({ category: 'SEO', title, severity, affectedUrl: page.url, location, evidence, explanation }));
  const rows = html.map((p) => ({ url: p.url, inbound: inbound.get(key(p.url)).size, depth: depth.has(key(p.url)) ? depth.get(key(p.url)) : null }));

  for (const r of rows) {
    const p = byKey.get(key(r.url));
    if (r.depth !== null && r.depth >= 4) add(p, 'Page Is Too Many Clicks From Home', 'low', 'Site structure', `It takes ${r.depth} clicks from the homepage to reach this page.`, 'Pages buried deep in the site are crawled less often and seen as less important. Link important pages from the menu or homepage.');
    if (ctx.crawlComplete && r.url !== html[0].url && r.inbound === 1 && html.length > 8) add(p, 'Page Has Only One Internal Link Pointing to It', 'low', 'Site structure', 'Only one other page links here.', 'Pages with few internal links get little ranking strength. Link to it from related pages.');
    const $ = p.dom();
    const anchors = $('a[href]').toArray();
    const generic = anchors.filter((a) => GENERIC.test($(a).text().replace(/\s+/g, ' ').trim()));
    if (generic.length >= 3) add(p, 'Generic Link Text', 'low', '<a> text', `${generic.length} links say things like "${$(generic[0]).text().trim().slice(0, 25)}".`, 'Descriptive link text helps search engines and screen-reader users know where a link goes.');
    if (anchors.length > 150) add(p, 'Too Many Links on One Page', 'low', '<a> tags', `${anchors.length} links on one page.`, 'Very many links dilute their value and are hard to use.');
    const nf = anchors.filter((a) => /nofollow/i.test($(a).attr('rel') || '') && p.internalLinks.includes((() => { try { return new URL($(a).attr('href'), p.baseUrl).toString().split('#')[0]; } catch (e) { return ''; } })()));
    if (nf.length) add(p, 'Internal Links Marked Nofollow', 'low', 'rel="nofollow"', `${nf.length} link(s) to your own pages use nofollow.`, 'Nofollow on internal links stops ranking strength flowing to your own pages.');
  }
  const sorted = [...rows].sort((a, b) => b.inbound - a.inbound);
  return { issues, report: { pages: rows.slice(0, 40), mostLinked: sorted.slice(0, 5), leastLinked: sorted.slice(-5).reverse(), maxDepth: Math.max(...rows.map((r) => r.depth ?? 0)), note: ctx.crawlComplete ? null : 'The crawl stopped at the page limit, so link counts may be lower than the real numbers.' } };
}
module.exports = { analyzeLinkStructure };
