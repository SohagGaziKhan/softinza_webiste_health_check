const cheerio = require('cheerio');
const { makeIssue, makeBrokenLinkIssue } = require('../engine/issueSchema');

function analyzeTechnical(pages, robotsTxt, sitemapXml, ctx = {}) {
  const issues = [];
  const urlToPage = new Map(pages.map((p) => [p.url, p]));
  const linkStatus = ctx.linkStatus || new Map(); // url -> { status, error } for links the crawler did not fetch
  const reported = new Set();

  for (const page of pages) {
    if (page.error) {
      issues.push(makeIssue({
        category: 'Technical',
        title: 'Page Unreachable',
        severity: 'critical',
        affectedUrl: page.url,
        location: 'Network',
        evidence: page.error,
        explanation: 'This page could not be reached at all during the scan.',
      }));
      continue;
    }

    if (page.statusCode && page.statusCode >= 400) {
      issues.push(makeIssue({
        category: 'Technical',
        title: `HTTP ${page.statusCode} Error`,
        severity: page.statusCode >= 500 ? 'critical' : 'high',
        affectedUrl: page.url,
        location: 'HTTP Response',
        evidence: `Server responded with status ${page.statusCode}.`,
        explanation: 'A page returning an error status cannot be indexed or used by visitors.',
      }));
    }

    if (page.redirectChain.length > 2) {
      issues.push(makeIssue({
        category: 'Technical',
        title: 'Redirect Chain',
        severity: 'medium',
        affectedUrl: page.url,
        location: 'HTTP Response',
        evidence: `Redirect chain: ${page.redirectChain.join(' -> ')}`,
        explanation: 'Multiple redirect hops slow down crawling and can dilute link equity.',
      }));
    }

    // Broken link detection (crawled pages + probed links beyond the page limit)
    if (page.html) {
      for (const link of page.internalLinks) {
        const target = urlToPage.get(link) || linkStatus.get(link);
        const status = target && (target.statusCode ?? target.status);
        const failed = target && target.error && !status && !target.blocked;
        if (target && ((status && status >= 400) || failed)) {
          const key = `${page.url}|${link}`;
          if (reported.has(key)) continue;
          reported.add(key);
          issues.push(makeBrokenLinkIssue({
            sourcePage: page.url, brokenUrl: link, httpStatus: status || null,
            severity: 'high', error: target.error,
          }));
        }
      }
      for (const link of page.externalLinks) {
        const t = linkStatus.get(link);
        if (!t || t.blocked) continue;
        if ((t.status && t.status >= 400 && t.status !== 429 && t.status !== 999) || (!t.status && t.error)) {
          const key = `${page.url}|${link}`;
          if (reported.has(key)) continue;
          reported.add(key);
          issues.push(makeBrokenLinkIssue({
            sourcePage: page.url, brokenUrl: link, httpStatus: t.status || null,
            severity: 'medium', external: true, error: t.error,
          }));
        }
      }

      const $ = cheerio.load(page.html);
      const canonical = $('link[rel="canonical"]').attr('href');
      if (!canonical) {
        issues.push(makeIssue({
          category: 'Technical',
          title: 'Missing Canonical Tag',
          severity: 'medium',
          affectedUrl: page.url,
          location: 'HTML head',
          evidence: 'No canonical link tag detected.',
          explanation: 'Without a canonical tag, search engines may index the wrong version of a page if duplicates exist.',
        }));
      }

      const metaRobots = $('meta[name="robots"]').attr('content');
      if (metaRobots && metaRobots.toLowerCase().includes('noindex')) {
        issues.push(makeIssue({
          category: 'Technical',
          title: 'Page Set to Noindex',
          severity: 'critical',
          affectedUrl: page.url,
          location: 'HTML head',
          evidence: `meta robots: "${metaRobots}"`,
          explanation: 'This page is explicitly excluded from search engine indexing.',
        }));
      }
    }
  }

  // Pages that look like an empty JavaScript shell: the crawler only sees server HTML.
  for (const page of pages) {
    if (!page.html) continue;
    const $ = page.dom();
    const text = $('body').clone().find('script,style,noscript').remove().end().text().replace(/\s+/g, ' ').trim();
    const hasRoot = $('#root, #app, #__next, #__nuxt, app-root').length > 0;
    if (text.length < 120 && hasRoot && $('script[src]').length > 0) {
      issues.push(makeIssue({
        category: 'Technical', title: 'Content May Be Rendered by JavaScript', severity: 'low',
        affectedUrl: page.url, location: '<body>',
        evidence: `Server HTML contains only ${text.length} characters of visible text and an empty app container.`,
        explanation: 'This scan reads server HTML. If the page content is built in the browser, results for this page (SEO, headings, links) may be incomplete, and search engines that do not run JavaScript will see an empty page.',
      }));
    }
    if (page.responseTimeMs && page.responseTimeMs > 3000) {
      issues.push(makeIssue({
        category: 'Technical', title: 'Slow Page Response', severity: 'medium',
        affectedUrl: page.url, location: 'HTTP Response',
        evidence: `Page took ${page.responseTimeMs} ms to respond (measured from the scanner's location).`,
        explanation: 'Slow server responses delay everything that follows and hurt both visitors and search crawling.',
      }));
    }
  }

  if (!robotsTxt) {
    issues.push(makeIssue({
      category: 'Technical',
      title: 'Missing robots.txt',
      severity: 'low',
      affectedUrl: pages[0]?.url || null,
      location: '/robots.txt',
      evidence: 'No robots.txt file detected at the domain root.',
      explanation: 'robots.txt helps search engines understand which parts of the site to crawl.',
    }));
  }

  if (!sitemapXml) {
    issues.push(makeIssue({
      category: 'Technical',
      title: 'Missing XML Sitemap',
      severity: 'low',
      affectedUrl: pages[0]?.url || null,
      location: '/sitemap.xml',
      evidence: 'No sitemap.xml file detected at the domain root.',
      explanation: 'A sitemap helps search engines discover and index pages more efficiently.',
    }));
  }

  return issues;
}

module.exports = { analyzeTechnical };
