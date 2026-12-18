/**
 * Runs one complete scan and returns the result object.
 * Shared by /api/scan, competitor comparison and monitoring re-scans.
 * Every module runs inside a guard: one failing module never kills the scan.
 */
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { SiteCrawler, ASSET_EXT } = require('./crawler');
const { computeScores, buildScoreBreakdown, countBySeverity } = require('./scoringEngine');
const { generateAuditSummary } = require('./aiExplain');
const { attachRecommendations } = require('./recommendations');
const { buildFixPlan } = require('./fixPlan');
const { buildSearchPreviews } = require('./searchPreview');
const { looksLikeJsShell, detectBotWall, textOf } = require('./pageState');

const { analyzeTechnical } = require('../modules/technicalModule');
const { analyzeSeo } = require('../modules/seoModule');
const { analyzeSecurity } = require('../modules/securityModule');
const { analyzeMobile } = require('../modules/mobileModule');
const { analyzeAccessibility } = require('../modules/accessibilityModule');
const { analyzePerformance } = require('../modules/performanceModule');
const { analyzeBusiness } = require('../modules/businessModule');
const { analyzeSchema } = require('../modules/schemaModule');
const { analyzeImages } = require('../modules/imageModule');
const { analyzeResources } = require('../modules/resourceModule');
const { analyzeMultilingual } = require('../modules/multilingualModule');
const { analyzeIndexability, collectIndexabilityProbeUrls } = require('../modules/indexabilityModule');
const { analyzeSsl } = require('../modules/sslModule');
const { analyzeDns } = require('../modules/dnsModule');
const { analyzeServer } = require('../modules/serverModule');
const { analyzeExposure } = require('../modules/exposureModule');
const { analyzeBrowser, createRenderer } = require('../modules/browserModule');
const { detectTechnology } = require('../modules/technologyModule');
const { analyzeDuplicates } = require('../modules/duplicateModule');
const { analyzeCookies } = require('../modules/cookieModule');
const { analyzeMetaAssets } = require('../modules/metaAssetsModule');
const { analyzeContent } = require('../modules/contentModule');
const { analyzeLinkStructure } = require('../modules/linkStructureModule');
const { buildFixFiles } = require('./fixFiles');
const { analyzeSecurityExtra } = require('../modules/securityExtraModule');

const { makeIssue } = require('./issueSchema');
const { normalizeFindings } = require('./findingSchema');
const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };
const CATS = ['Technical', 'SEO', 'Security', 'Mobile', 'Accessibility', 'Resources', 'Business', 'Content', 'Social'];

// Content Quality and Social & Sharing are scored on their own, so their issues leave the SEO/Technical buckets.
const MOVE_TO = {};
['Incomplete Open Graph Metadata', 'Missing Twitter Card Metadata', 'Social Preview Tags Only Added by JavaScript', 'Open Graph Image URL Is Not Absolute', 'Open Graph Image Is Broken', 'Open Graph Image Is Not an Image', 'Open Graph Image Too Small', 'Open Graph Image Could Be Larger', 'Open Graph Image Very Large'].forEach((t) => { MOVE_TO[t] = 'Social'; });
['Very Thin Content', 'Thin Content', 'Long Page Without Subheadings', 'Near-Duplicate Page Content', 'Page Is Too Many Clicks From Home', 'Page Has Only One Internal Link Pointing to It', 'Generic Link Text', 'Too Many Links on One Page', 'Internal Links Marked Nofollow', 'No Internal Links Found'].forEach((t) => { MOVE_TO[t] = 'Content'; });
function regroup(by) {
  for (const cat of Object.keys(by)) {
    by[cat] = by[cat].filter((i) => { const to = MOVE_TO[i.title]; if (to && to !== cat) { i.category = to; by[to].push(i); return false; } return true; });
  }
}

function ruleBasedSummary({ overallScore, categoryScores, severityCounts, issues, overallPotential }) {
  const cats = Object.entries(categoryScores).sort((a, b) => a[1] - b[1]);
  const weakest = cats[0]; const best = cats[cats.length - 1];
  const top = [...new Set(issues.filter((i) => ['critical', 'high'].includes(i.severity)).map((i) => i.title))].slice(0, 3);
  const parts = [`Overall health score: ${overallScore}/100 (SoftInza's own rule-based score).`];
  if (weakest) parts.push(`Weakest area: ${weakest[0]} (${weakest[1]}/100). Strongest: ${best[0]} (${best[1]}/100).`);
  parts.push(`Found ${severityCounts.critical} critical, ${severityCounts.high} high, ${severityCounts.medium} medium and ${severityCounts.low} low priority issue(s).`);
  if (top.length) parts.push(`Most important to fix first: ${top.join('; ')}.`);
  if (overallPotential > overallScore) parts.push(`Fixing the critical and high issues could raise the score to roughly ${overallPotential}/100.`);
  return parts.join(' ');
}

const sameSite = (a, b) => { try { return new URL(a).hostname.replace(/^www\./, '') === new URL(b).hostname.replace(/^www\./, ''); } catch (e) { return false; } };
const dataDir = () => process.env.DATA_DIR || path.join(__dirname, '..', 'data');

/**
 * crawlFrom: 'links'   follow links from the start page (default)
 *            'sitemap' start with the URLs listed in sitemap.xml, then follow links
 *            'list'    scan exactly the URLs in `urls` (same website only), follow nothing
 */
async function runScan(url, { scanMode = 'beginner', maxPages = 10, includeBrowser = false, includePerformance = true, delayMs = 300, crawlFrom = 'links', urls = [], onProgress = () => {} } = {}) {
  const scanId = crypto.randomUUID();
  const notices = [];
  const guard = async (name, fn, fallback) => {
    try { return await fn(); } catch (e) { notices.push({ title: `${name} could not run`, evidence: e.message }); return fallback; }
  };

  let seedUrls = []; let followLinks = true;
  if (crawlFrom === 'list') { seedUrls = urls.filter((u) => sameSite(u, url)); followLinks = false; }
  else if (crawlFrom === 'sitemap') {
    try {
      const pre = new SiteCrawler(url, { maxPages: 1, delayMs: 0 });
      const robots = await pre.fetchRobotsTxt(); const sm = await pre.loadSitemap(robots, await pre.fetchSitemap());
      seedUrls = sm.urls.filter((u) => sameSite(u, url) && !ASSET_EXT.test((() => { try { return new URL(u).pathname; } catch (e) { return ''; } })())).slice(0, maxPages);
      if (!seedUrls.length) notices.push({ title: 'No sitemap URLs found', evidence: 'Scanning by sitemap was requested but no usable sitemap was found, so links were followed instead.' });
    } catch (e) { notices.push({ title: 'Sitemap could not be read', evidence: e.message }); }
  }
  const crawlOpts = { maxPages, delayMs, seedUrls, followLinks };
  onProgress({ stage: 'crawling', detail: 'Discovering and crawling pages' });
  let crawler = new SiteCrawler(url, crawlOpts);
  let pages = await crawler.crawl();
  const staticHome = pages[0];
  const jsShell = looksLikeJsShell(staticHome);
  const reliabilityReasons = [];
  let renderMode = 'static';

  // JavaScript-built site (React/Vue/Angular...): the server HTML is an empty shell, so render it in a real browser.
  if (jsShell) {
    onProgress({ stage: 'rendering', detail: 'Rendering JavaScript pages' });
    const renderer = await createRenderer();
    if (renderer.error) {
      notices.push({ title: 'JavaScript site could not be rendered', evidence: renderer.error });
      reliabilityReasons.push(`This site builds its pages with JavaScript, and the scan could not use a browser to render it (${renderer.error}). The scan only saw an almost empty page, so SEO, Mobile, Accessibility, Resources and Business results are NOT reliable.`);
    } else {
      let rendered = [];
      try { crawler = new SiteCrawler(url, { ...crawlOpts, delayMs: 100, renderer }); rendered = await crawler.crawl(); } finally { await renderer.close(); }
      if (rendered[0] && rendered[0].html && !rendered[0].error) { pages = rendered; renderMode = 'rendered'; }
      else {
        crawler = new SiteCrawler(url, { maxPages: 1, delayMs: 0 }); pages = await crawler.crawl();
        reliabilityReasons.push('The browser could not load the page, so only the empty server HTML was analysed. Results are NOT reliable.');
      }
    }
  }
  const origin = crawler.origin;

  const wall = detectBotWall(pages[0], url);
  if (wall.blocked) {
    reliabilityReasons.push(`The site may be blocking automated scanners: ${wall.reasons.join(' ')} The results describe what the scanner was shown, not necessarily what visitors see.`);
    notices.push({ title: 'Possible bot protection / login or consent page', evidence: wall.reasons.join(' ') });
  }
  const [robotsTxt, sitemapXml] = await Promise.all([crawler.fetchRobotsTxt(), crawler.fetchSitemap()]);
  onProgress({ stage: 'auditing', detail: 'Running audit rules' });
  const sitemap = await guard('Sitemap parsing', () => crawler.loadSitemap(robotsTxt, sitemapXml), { found: !!sitemapXml, urls: [], sources: [], errors: [] });

  // Links beyond the crawl limit + external links + sitemap/canonical samples get a status probe
  const crawled = new Set(pages.map((p) => p.url));
  const internal = [...new Set(pages.flatMap((p) => p.internalLinks))].filter((u) => !crawled.has(u)).slice(0, 40);
  const external = [...new Set(pages.flatMap((p) => p.externalLinks))].slice(0, 20);
  const ctx = { origin, robotsTxt, sitemap, crawlComplete: crawler.exhausted && crawlFrom !== 'list', linkStatus: new Map() };
  const probes = [...internal, ...external, ...collectIndexabilityProbeUrls(pages, ctx)];
  ctx.linkStatus = await guard('Link checking', () => crawler.checkLinks(probes, { limit: 90 }), new Map());

  const by = Object.fromEntries(CATS.map((c) => [c, []]));
  const put = (cat, arr) => { if (arr && arr.length) by[cat].push(...arr); };
  const reports = {};

  put('Technical', await guard('Technical checks', () => analyzeTechnical(pages, robotsTxt, sitemapXml, ctx), []));
  put('SEO', await guard('SEO checks', () => analyzeSeo(pages), []));
  put('Security', await guard('Security checks', () => analyzeSecurity(pages), []));
  put('Security', (await guard('Extra security checks', () => analyzeSecurityExtra(pages), { issues: [] })).issues);
  put('Mobile', await guard('Mobile checks', () => analyzeMobile(pages), []));
  put('Accessibility', await guard('Accessibility checks', () => analyzeAccessibility(pages), []));
  const biz = await guard('Business checks', () => analyzeBusiness(pages), { issues: [], report: null });
  put('Business', biz.issues); reports.business = biz.report;
  const sch = await guard('Schema checks', () => analyzeSchema(pages), { issues: [], report: null });
  put('SEO', sch.issues); reports.schema = sch.report;
  const idx = await guard('Indexability checks', () => analyzeIndexability(pages, ctx), { issues: [], report: null });
  put('Technical', idx.issues); reports.indexability = idx.report;
  const res = await guard('Resource checks', () => analyzeResources(pages), { issues: [], report: null });
  put('Resources', res.issues); reports.resources = res.report;
  const ml = await guard('Multilingual checks', () => analyzeMultilingual(pages), { issues: [], report: null });
  put('SEO', ml.issues); reports.multilingual = ml.report;

  const content = await guard('Content checks', () => analyzeContent(pages), { issues: [], report: null });
  put('SEO', content.issues); reports.content = content.report;
  const links = await guard('Link structure checks', () => analyzeLinkStructure(pages, ctx), { issues: [], report: null });
  put('SEO', links.issues); reports.linkStructure = links.report;
  const dup = await guard('Duplicate checks', () => analyzeDuplicates(pages), { issues: [] });
  dup.issues.forEach((i) => by[i.category].push(i));

  if (renderMode === 'rendered' && staticHome && staticHome.html && pages[0]?.html) {
    const sT = textOf(staticHome).length; const rT = textOf(pages[0]).length;
    const sd = staticHome.dom(); const rd = pages[0].dom(); const u0 = pages[0].url;
    if (sT < 150) by.SEO.push(makeIssue({ category: 'SEO', title: 'Content Only Appears After JavaScript Runs', severity: 'high', affectedUrl: u0, location: 'Server HTML',
      evidence: `The server sends ${sT} characters of text and ${staticHome.internalLinks.length} links. After JavaScript runs in a browser the page has ${rT} characters and ${pages[0].internalLinks.length} links.`,
      explanation: 'Google can usually run JavaScript, but later and less reliably. Other search engines, AI crawlers, link previews and slow devices may see an empty page. Prerendering or server-side rendering fixes this.' }));
    if (rd('meta[property="og:title"]').length && !sd('meta[property="og:title"]').length) by.SEO.push(makeIssue({ category: 'SEO', title: 'Social Preview Tags Only Added by JavaScript', severity: 'medium', affectedUrl: u0, location: '<head>', evidence: 'og:title exists after JavaScript runs but not in the HTML the server sends.', explanation: 'Facebook, WhatsApp, LinkedIn and X read the server HTML only, so shared links will have no title, description or image.' }));
    if (rd('meta[name="description"]').length && !sd('meta[name="description"]').length) by.SEO.push(makeIssue({ category: 'SEO', title: 'Meta Description Only Added by JavaScript', severity: 'low', affectedUrl: u0, location: '<head>', evidence: 'The meta description exists after JavaScript runs but not in the HTML the server sends.', explanation: 'Crawlers that do not run JavaScript will not see it.' }));
  }

  const homeUrl = pages[0]?.url || url;
  const screenshotDir = path.join(dataDir(), 'screenshots', scanId);
  const [img, ssl, dnsR, server, expo, perf, browser, metaA] = await Promise.all([
    guard('Image audit', () => analyzeImages(pages), { issues: [], report: null }),
    guard('SSL check', () => analyzeSsl(pages[0]?.baseUrl || url), { issues: [], raw: null }),
    guard('DNS check', () => analyzeDns(pages[0]?.baseUrl || url), { issues: [], raw: null }),
    guard('Server check', () => analyzeServer(url, pages, ctx), { issues: { Technical: [], Security: [] }, raw: null }),
    guard('Exposure check', () => analyzeExposure(origin, pages), { issues: [], raw: null }),
    includePerformance ? guard('Performance check', () => analyzePerformance(homeUrl), null) : null,
    includeBrowser ? guard('Browser check', () => analyzeBrowser([...new Set([homeUrl, ...pages.filter((p) => p.html && p.statusCode === 200).slice(1, 3).map((p) => p.url)])], { screenshotDir }), null) : null,
    guard('Meta assets check', () => analyzeMetaAssets(pages, origin), { issues: [], report: null }),
  ]);
  put('Resources', img.issues); reports.images = img.report;
  put('Security', ssl.issues); reports.ssl = ssl.raw;
  put('Technical', dnsR.issues); reports.dns = dnsR.raw;
  put('Technical', server.issues.Technical); put('Security', server.issues.Security); reports.server = server.raw;
  put('Security', expo.issues);
  metaA.issues.forEach((i) => by[i.category].push(i)); reports.metaAssets = metaA.report;
  const ck = await guard('Cookie audit', () => analyzeCookies(pages, browser?.report?.pages?.[0]?.cookies || []), { issues: [], report: null });
  ck.issues.forEach((i) => by[i.category].push(i)); reports.cookies = ck.report;
  if (browser) {
    put('Technical', browser.issues.Technical); put('Mobile', browser.issues.Mobile); put('Accessibility', browser.issues.Accessibility);
    reports.browser = browser.report;
    if (browser.report?.screenshots && (browser.report.screenshots.desktop || browser.report.screenshots.mobile)) reports.screenshots = { desktop: browser.report.screenshots.desktop ? `/api/screenshots/${scanId}/desktop.jpg` : null, mobile: browser.report.screenshots.mobile ? `/api/screenshots/${scanId}/mobile.jpg` : null };
    if (browser.notice) notices.push({ title: 'Deep browser check', evidence: browser.notice });
  }

  const browserGlobals = pages[0]?.globals?.length ? pages[0].globals : (browser?.report?.pages?.[0]?.globals || []);
  const tech = await guard('Technology detection', () => detectTechnology(pages, { staticHome, browserGlobals, jsShell, rendered: renderMode === 'rendered' }), { issues: [], report: null });
  put('Security', tech.issues); reports.technology = tech.report;
  reports.rendering = { mode: renderMode, jsShell };

  let performanceRaw = null; let performanceScore = null;
  if (perf) {
    performanceRaw = perf.raw; performanceScore = perf.performanceScore;
    if (performanceScore !== null) by.Performance = perf.issues; else notices.push(...perf.issues);
  }

  regroup(by);
  const overrides = { Performance: performanceScore };
  const { overallScore, categoryScores } = computeScores(by, pages.length, overrides);
  const { breakdown, overallPotential } = buildScoreBreakdown(by, pages.length, overrides);
  const issues = normalizeFindings(attachRecommendations(Object.values(by).flat(), { rendered: renderMode === 'rendered' }).sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9)));
  const severityCounts = countBySeverity(issues);

  let aiSummary = await generateAuditSummary({ overallScore, categoryScores, severityCounts, topIssues: issues }).catch((e) => `AI summary unavailable (${e.message}).`);
  const summarySource = /^AI summary unavailable/.test(aiSummary) ? 'rules' : 'ai';
  if (summarySource === 'rules') aiSummary = ruleBasedSummary({ overallScore, categoryScores, severityCounts, issues, overallPotential });

  const perPageIssues = {};
  issues.forEach((i) => { const u = i.affectedUrl || i.sourcePage; if (u) perPageIssues[u] = (perPageIssues[u] || 0) + 1; });
  const pageSummary = pages.map((p) => ({ url: p.url, status: p.statusCode, error: p.error || null, responseTimeMs: p.responseTimeMs, sizeBytes: p.sizeBytes, title: p.html ? (p.dom()('title').first().text().trim().slice(0, 120) || null) : null, issueCount: perPageIssues[p.url] || 0 }));

  const result = {
    scanId,
    target: url,
    scannedAt: new Date().toISOString(),
    scanVersion: '1.0',
    scoringVersion: 'legacy-v1',
    scanConfiguration: { scanMode, maxPages, includeBrowser, includePerformance, delayMs, crawlFrom },
    pagesScanned: pages.length,
    crawlComplete: crawler.exhausted,
    crawlFrom,
    renderMode,
    reliability: { level: reliabilityReasons.length ? 'low' : 'normal', reasons: reliabilityReasons },
    overallScore, categoryScores, scoreBreakdown: breakdown, overallPotential,
    scoreDisclaimer: "These scores come from SoftInza's own rules. They are not Google's official scores.",
    severityCounts, performance: performanceRaw,
    issues, fixPlan: buildFixPlan(issues),
    searchPreview: buildSearchPreviews(pages),
    pages: pageSummary,
    reports,
    notices, aiSummary, summarySource,
  };
  onProgress({ stage: 'reporting', detail: 'Preparing report and recommendations' });
  const coverageTests = [
    { id: 'crawl', label: 'Website crawl', status: pages.length ? 'completed' : 'error' },
    { id: 'performance', label: 'Performance', status: !includePerformance ? 'not_tested' : performanceRaw ? 'completed' : 'error' },
    { id: 'browser', label: 'Browser rendering', status: !includeBrowser ? 'not_tested' : browser?.report ? 'completed' : 'error' },
    { id: 'seo', label: 'SEO rules', status: by.SEO.length || reports.schema || reports.indexability ? 'completed' : 'completed' },
    { id: 'security', label: 'Security rules', status: reports.ssl || reports.server ? 'completed' : 'inconclusive' },
  ];
  const completedTests = coverageTests.filter((x) => x.status === 'completed').length;
  result.coverage = {
    pagesDiscovered: pages.length,
    pagesScanned: pages.length,
    crawlComplete: crawler.exhausted,
    tests: coverageTests,
    completedTests,
    totalTests: coverageTests.length,
    percent: Math.round((completedTests / coverageTests.length) * 100),
    note: 'Coverage describes what this scan actually tested. Not tested and error states are not treated as passes.',
  };
  result.fixFiles = buildFixFiles(result, pages);
  return result;
}

module.exports = { runScan, ruleBasedSummary };
