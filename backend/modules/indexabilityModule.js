/**
 * Sitemap & Indexability checker + Sitemap-vs-Crawled comparison.
 *
 * - robots.txt: blocks entire site, blocks crawled pages, blocks CSS/JS,
 *   no Sitemap line.
 * - Sitemap: invalid XML, wrong hosts/protocols, URLs that error, redirect,
 *   are noindex, canonicalized elsewhere or blocked by robots.txt.
 * - Canonical: different domain, HTTP canonical, different URL, multiple tags,
 *   canonical target that is broken.
 * - Sitemap vs crawl: pages found by the crawler but missing from the sitemap,
 *   and (only if the crawl visited every reachable page) orphan sitemap URLs.
 *
 * Findings are signals from a limited crawl — not a guarantee of how Google
 * actually indexes the site.
 */
const { makeIssue } = require('../engine/issueSchema');
const { ASSET_EXT, stripWww } = require('../engine/crawler');

function parseRobots(text) {
  const groups = []; const sitemaps = [];
  let cur = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(); const val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      if (cur) cur.rules.push({ type: key, path: val });
    } else if (key === 'sitemap') sitemaps.push(val);
  }
  return { groups, sitemaps };
}

function ruleRegex(path) {
  const anchored = path.endsWith('$');
  const body = (anchored ? path.slice(0, -1) : path).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`);
}

function groupFor(parsed, agent) {
  const specific = parsed.groups.find((g) => g.agents.some((a) => a !== '*' && agent.includes(a)));
  return specific || parsed.groups.find((g) => g.agents.includes('*')) || null;
}

function isAllowed(parsed, agent, path) {
  const g = groupFor(parsed, agent);
  if (!g) return true;
  let best = null;
  for (const r of g.rules) {
    if (r.type === 'disallow' && r.path === '') continue;
    if (!r.path) continue;
    if (ruleRegex(r.path).test(path)) {
      if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.type === 'allow')) best = r;
    }
  }
  return !best || best.type === 'allow';
}

const norm = (u) => {
  try { const x = new URL(u); x.hash = ''; let s = x.toString(); if (x.pathname !== '/' && s.endsWith('/')) s = s.slice(0, -1); else if (x.pathname === '/' && !x.search) s = s.replace(/\/$/, ''); return s; } catch (e) { return u; }
};

function canonicalOf(page) {
  const $ = page.dom();
  const tags = $('link[rel~="canonical"]').toArray();
  const hrefs = tags.map((t) => $(t).attr('href')).filter(Boolean);
  return { count: tags.length, href: hrefs[0] ? (() => { try { return new URL(hrefs[0], page.baseUrl).toString(); } catch (e) { return null; } })() : null };
}

function isNoindex(page) {
  const meta = (page.dom()('meta[name="robots" i], meta[name="googlebot" i]').toArray().map((e) => page.dom()(e).attr('content') || '').join(',')).toLowerCase();
  const header = String(page.headers?.['x-robots-tag'] || '').toLowerCase();
  return { meta: /noindex|none/.test(meta), header: /noindex|none/.test(header), nofollow: /nofollow|none/.test(meta) };
}

/** URLs worth probing with HEAD requests beyond what the crawler fetched. */
function collectIndexabilityProbeUrls(pages, ctx) {
  const crawled = new Set(pages.flatMap((p) => [norm(p.url), norm(p.finalUrl || p.url)]));
  const out = new Set();
  (ctx.sitemap?.urls || []).filter((u) => !crawled.has(norm(u)) && !ASSET_EXT.test((() => { try { return new URL(u).pathname; } catch (e) { return ''; } })())).slice(0, 20).forEach((u) => out.add(u));
  for (const p of pages) {
    if (!p.html || p.statusCode !== 200) continue;
    const c = canonicalOf(p);
    if (c.href && norm(c.href) !== norm(p.url) && !crawled.has(norm(c.href))) out.add(c.href);
    if (out.size >= 40) break;
  }
  return [...out];
}

function analyzeIndexability(pages, ctx = {}) {
  const issues = [];
  const html = pages.filter((p) => p.html && p.statusCode === 200);
  const home = html[0] || pages[0];
  const base = home?.url || null;
  const parsed = ctx.robotsTxt ? parseRobots(ctx.robotsTxt) : null;
  const sitemap = ctx.sitemap || { found: false, urls: [], errors: [], sources: [] };
  const linkStatus = ctx.linkStatus || new Map();
  const report = {
    robots: { found: !!ctx.robotsTxt, blocksAll: false, sitemapsDeclared: parsed ? parsed.sitemaps.length : 0, blockedCrawledPages: 0 },
    sitemap: { found: sitemap.found, urlCount: sitemap.urls.length, sources: sitemap.sources, errors: sitemap.errors, truncated: !!sitemap.truncated },
    crawlComparison: { crawledIndexable: 0, notInSitemap: 0, inSitemapNotCrawled: 0, orphanCount: 0, comparedFully: false },
    canonicalIssues: 0,
  };

  const add = (title, severity, affectedUrl, location, evidence, explanation) =>
    issues.push(makeIssue({ category: 'Technical', title, severity, affectedUrl: affectedUrl || base, location, evidence, explanation }));

  // ---------------- robots.txt
  if (parsed) {
    const g = groupFor(parsed, 'googlebot');
    if (g && g.rules.some((r) => r.type === 'disallow' && r.path === '/') && !g.rules.some((r) => r.type === 'allow' && r.path && r.path !== '/')) {
      report.robots.blocksAll = true;
      add('robots.txt Blocks the Entire Site', 'critical', base, '/robots.txt', 'A "Disallow: /" rule applies to search engines.', 'Search engines are told not to crawl any page, so the site cannot appear in search results. This is often left over from a staging setup.');
    }
    const resourceRules = (g?.rules || []).filter((r) => r.type === 'disallow' && /\.css|\.js|\/wp-includes\/|\/wp-content\/(themes|plugins)\/|\/assets\/|\/static\/|\/(css|js)\/?$/i.test(r.path));
    if (resourceRules.length) {
      add('robots.txt Blocks CSS or JavaScript', 'medium', base, '/robots.txt', `Blocked paths: ${resourceRules.slice(0, 3).map((r) => r.path).join(', ')}.`, 'Search engines need CSS and JavaScript to render pages the way visitors see them. Blocking them can hurt how pages are understood and ranked.');
    }
    if (parsed.sitemaps.length === 0) add('robots.txt Does Not Declare a Sitemap', 'low', base, '/robots.txt', 'No "Sitemap:" line was found.', 'Declaring the sitemap in robots.txt helps search engines find it without you submitting it manually.');
    for (const p of html) {
      let path = '/';
      try { const u = new URL(p.baseUrl); path = u.pathname + u.search; } catch (e) { /* keep */ }
      if (!isAllowed(parsed, 'googlebot', path)) {
        report.robots.blockedCrawledPages += 1;
        add('Page Blocked by robots.txt', 'high', p.url, '/robots.txt', `robots.txt disallows ${path} for search engines, yet the page is linked from the site.`, 'Blocked pages cannot be crawled, so search engines cannot read their content.');
      }
    }
  }

  // ---------------- canonical / noindex signals on each crawled page
  const pageIndex = new Map();
  pages.forEach((p) => { pageIndex.set(norm(p.url), p); if (p.finalUrl) pageIndex.set(norm(p.finalUrl), p); });
  for (const p of html) {
    const robots = isNoindex(p);
    if (robots.header) { add('Noindex via X-Robots-Tag Header', 'high', p.url, 'HTTP response header', `X-Robots-Tag: ${p.headers['x-robots-tag']}.`, 'The server tells search engines not to index this page, even if the HTML looks normal. Easy to miss because it is not visible in the page source.'); }
    if (robots.nofollow) add('Page Set to Nofollow', 'medium', p.url, '<meta name="robots">', 'The robots meta tag contains "nofollow".', 'Search engines will not follow links on this page, which can stop internal pages from being discovered.');
    const c = canonicalOf(p);
    if (c.count > 1) { report.canonicalIssues += 1; add('Multiple Canonical Tags', 'medium', p.url, '<link rel="canonical">', `${c.count} canonical tags found.`, 'Conflicting canonical tags are ignored by search engines.'); }
    if (!c.href) continue;
    let cu; let pu;
    try { cu = new URL(c.href); pu = new URL(p.baseUrl); } catch (e) { continue; }
    if (stripWww(cu.hostname) !== stripWww(pu.hostname)) {
      report.canonicalIssues += 1;
      add('Canonical Points to a Different Domain', 'high', p.url, '<link rel="canonical">', `Canonical: ${c.href}`, 'This tells search engines the content belongs to another site, so this page may drop out of results. Check that it is intentional.');
    } else if (cu.protocol === 'http:' && pu.protocol === 'https:') {
      report.canonicalIssues += 1;
      add('Canonical Uses HTTP on an HTTPS Page', 'medium', p.url, '<link rel="canonical">', `Canonical: ${c.href}`, 'The preferred URL is the insecure version, which can send search engines to the wrong address.');
    } else if (!pu.search && norm(c.href) !== norm(p.baseUrl)) {
      report.canonicalIssues += 1;
      add('Canonical Points to a Different URL', 'medium', p.url, '<link rel="canonical">', `Page ${p.baseUrl} declares canonical ${c.href}.`, 'This page asks search engines to index another URL instead. That is correct for true duplicates but a problem if it is set by mistake (for example, every page pointing to the homepage).');
    }
    const target = pageIndex.get(norm(c.href)) || linkStatus.get(c.href);
    const ts = target && (target.statusCode ?? target.status);
    if (ts && ts >= 400) { report.canonicalIssues += 1; add('Canonical Points to a Broken URL', 'high', p.url, '<link rel="canonical">', `Canonical ${c.href} returned HTTP ${ts}.`, 'A canonical pointing at an error page can cause the page to be dropped from search results.'); }
  }

  // ---------------- sitemap
  if (sitemap.found) {
    sitemap.errors.forEach((e) => add('Sitemap Problem', 'high', `${ctx.origin || ''}/sitemap.xml`, 'Sitemap', e, 'Search engines cannot use a sitemap that is unreadable or invalid.'));
    if (sitemap.errors.length === 0 && sitemap.urls.length === 0) add('Sitemap Is Empty', 'medium', `${ctx.origin || ''}/sitemap.xml`, 'Sitemap', 'The sitemap contains no URLs.', 'An empty sitemap gives search engines no help discovering pages.');

    const siteHost = stripWww(new URL(base || ctx.origin || 'http://x').hostname);
    const siteProto = (() => { try { return new URL(ctx.origin || base).protocol; } catch (e) { return 'https:'; } })();
    const crawlHostVariant = (() => { try { return new URL(ctx.origin || base).hostname; } catch (e) { return ''; } })();
    const foreign = []; const variant = []; const invalid = []; const unexpected = [];
    for (const u of sitemap.urls) {
      let x;
      try { x = new URL(u); } catch (e) { invalid.push(u); continue; }
      if (stripWww(x.hostname) !== siteHost) foreign.push(u);
      else if (x.protocol !== siteProto || x.hostname !== crawlHostVariant) variant.push(u);
      if (x.search || /\/(wp-admin|cart|checkout|login|my-account|wp-json)\b/i.test(x.pathname) || /^(staging|dev|test)\./i.test(x.hostname)) unexpected.push(u);
    }
    const sm = `${ctx.origin || ''}/sitemap.xml`;
    if (invalid.length) add('Sitemap Contains Invalid URLs', 'high', sm, 'Sitemap', `${invalid.length} invalid URL(s), e.g. ${invalid.slice(0, 2).join(', ')}.`, 'Sitemap URLs must be complete, absolute addresses.');
    if (foreign.length) add('Sitemap Contains URLs From Another Domain', 'high', sm, 'Sitemap', `${foreign.length} URL(s) on other domains, e.g. ${foreign.slice(0, 2).join(', ')}.`, 'A sitemap may only list URLs from its own site; others are ignored and can signal a misconfiguration.');
    if (variant.length) add('Sitemap URLs Use a Different Protocol or Hostname', 'medium', sm, 'Sitemap', `${variant.length} URL(s) use a different protocol or www/non-www variant than the site, e.g. ${variant.slice(0, 2).join(', ')}.`, 'These URLs redirect to the real address, wasting crawl budget, and the redirect target may differ from what you want indexed.');
    if (unexpected.length) add('Unexpected URLs in Sitemap', 'low', sm, 'Sitemap', `${unexpected.length} URL(s) with parameters, admin/cart/login paths or a staging hostname, e.g. ${unexpected.slice(0, 2).join(', ')}.`, 'Sitemaps should list only clean, indexable, canonical pages.');

    // sitemap URLs that we fetched (crawled) or probed
    const inSitemap = new Set(sitemap.urls.map(norm));
    let seenInSitemap = 0;
    for (const u of sitemap.urls) {
      const p = pageIndex.get(norm(u));
      if (p) {
        seenInSitemap += 1;
        const st = p.statusCode;
        if (p.error || (st && st >= 400)) add('Sitemap URL Returns an Error', 'high', u, 'Sitemap', p.error ? `Unreachable: ${p.error}` : `HTTP ${st}.`, 'Sitemaps should only list pages that load successfully.');
        else if (p.redirectChain.length && norm(p.finalUrl) !== norm(u)) add('Sitemap URL Redirects', 'medium', u, 'Sitemap', `Redirects to ${p.finalUrl}.`, 'List the final URL in the sitemap, not one that redirects.');
        if (p.html) {
          const rb = isNoindex(p);
          if (rb.meta || rb.header) add('Sitemap URL Is Marked Noindex', 'high', u, 'Sitemap', 'The page is in the sitemap but tells search engines not to index it.', 'Contradictory signals: the sitemap says "index this", the page says "do not".');
          const c = canonicalOf(p);
          if (c.href && norm(c.href) !== norm(p.baseUrl) && norm(c.href) !== norm(u)) add('Sitemap URL Canonicalized Elsewhere', 'medium', u, 'Sitemap', `Canonical points to ${c.href}.`, 'A sitemap should list the canonical version of a page, not a duplicate that points elsewhere.');
        }
        if (parsed) {
          let path = '/'; try { const x = new URL(u); path = x.pathname + x.search; } catch (e) { /* keep */ }
          if (!isAllowed(parsed, 'googlebot', path)) add('Sitemap URL Blocked by robots.txt', 'high', u, 'Sitemap', `robots.txt disallows ${path}.`, 'The sitemap invites search engines to a URL that robots.txt forbids them to crawl.');
        }
      } else if (linkStatus.has(u)) {
        const t = linkStatus.get(u);
        if ((t.status && t.status >= 400) || (!t.status && t.error)) add('Sitemap URL Returns an Error', 'high', u, 'Sitemap', t.status ? `HTTP ${t.status}.` : `Unreachable: ${t.error}`, 'Sitemaps should only list pages that load successfully.');
        else if (t.finalUrl && norm(t.finalUrl) !== norm(u)) add('Sitemap URL Redirects', 'medium', u, 'Sitemap', `Redirects to ${t.finalUrl}.`, 'List the final URL in the sitemap, not one that redirects.');
      }
    }
    void seenInSitemap;

    // sitemap vs crawl
    const crawledIndexable = html.filter((p) => { const r = isNoindex(p); return !r.meta && !r.header; });
    const missing = crawledIndexable.filter((p) => !inSitemap.has(norm(p.url)) && !inSitemap.has(norm(p.finalUrl || p.url)));
    report.crawlComparison.crawledIndexable = crawledIndexable.length;
    report.crawlComparison.notInSitemap = missing.length;
    if (!sitemap.truncated && missing.length) {
      add('Pages Missing From Sitemap', missing.length > 3 ? 'medium' : 'low', missing[0].url, 'Sitemap vs crawl',
        `${missing.length} indexable page(s) found by the crawler are not in the sitemap, e.g. ${missing.slice(0, 3).map((p) => p.url).join(', ')}.`,
        'Pages missing from the sitemap are harder for search engines to discover and may be indexed more slowly.');
    }
    const crawledSet = new Set(pages.flatMap((p) => [norm(p.url), norm(p.finalUrl || p.url)]));
    const notCrawled = sitemap.urls.filter((u) => !crawledSet.has(norm(u)) && (() => { try { return !ASSET_EXT.test(new URL(u).pathname); } catch (e) { return false; } })());
    report.crawlComparison.inSitemapNotCrawled = notCrawled.length;
    if (ctx.crawlComplete) {
      report.crawlComparison.comparedFully = true;
      const linked = new Set(pages.flatMap((p) => p.internalLinks.map(norm)));
      const orphans = notCrawled.filter((u) => !linked.has(norm(u)));
      report.crawlComparison.orphanCount = orphans.length;
      orphans.slice(0, 10).forEach((u) => add('Orphan Page (In Sitemap, Not Linked Internally)', 'medium', u, 'Sitemap vs crawl',
        'This URL is listed in the sitemap but no crawled page links to it.', 'Pages with no internal links are hard for visitors to find and are treated as less important by search engines.'));
    }
  }

  return { issues, report };
}

module.exports = { analyzeIndexability, parseRobots, isAllowed, collectIndexabilityProbeUrls, norm };
