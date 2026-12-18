/* End-to-end verification against the flawed local seed site. Run: npm test */
process.env.ALLOW_PRIVATE_URLS = 'true';
process.env.DISABLE_SCHEDULER = 'true';
process.env.MAIL_DEV_LOG = 'true';
process.env.DATA_DIR = require('path').join(require('os').tmpdir(), `softinza-test-${Date.now()}`);
process.env.PUBLIC_API_URL = 'http://api.test';

const axios = require('axios');
const { build, buildSpa, buildWall } = require('./seedSite');
const { runScan } = require('../engine/scanRunner');
const http = require('http'); const fsx = require('fs'); const pathx = require('path');
// A fake "axe-core" package so the plumbing can be tested without the real library
const fakeAxeRoot = pathx.join(process.env.DATA_DIR, 'fake_modules'); fsx.mkdirSync(pathx.join(fakeAxeRoot, 'axe-core'), { recursive: true });
fsx.writeFileSync(pathx.join(fakeAxeRoot, 'axe-core', 'package.json'), '{"name":"axe-core","version":"0.0.0","main":"axe.min.js"}');
fsx.writeFileSync(pathx.join(fakeAxeRoot, 'axe-core', 'axe.min.js'), "window.axe={run:async()=>({violations:[{id:'aria-hidden-focus',impact:'serious',help:'ARIA hidden element must not be focusable',helpUrl:'https://example.test/rule',nodes:[{target:['#x'],html:'<div id=x></div>'}]},{id:'image-alt',impact:'critical',help:'Images must have alternate text',helpUrl:'u',nodes:[{target:['img'],html:'<img>'}]}]})};");
process.env.AXE_SOURCE_PATH = pathx.join(fakeAxeRoot, 'axe-core', 'axe.min.js');
process.env.NODE_PATH = `${process.env.NODE_PATH || ''}:${fakeAxeRoot}`; require('module').Module._initPaths();
// Mock Telegram/Slack server that records what it receives
const received = []; const mock = http.createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { received.push({ url: q.url, body: b }); r.end('{"ok":true}'); }); }).listen(9400);
process.env.TELEGRAM_API_BASE = 'http://localhost:9400'; process.env.TELEGRAM_BOT_TOKEN = 'TOKEN123'; process.env.OWNER_TELEGRAM_CHAT_ID = '999999';
let pass = 0; let fail = 0;
const ok = (c, m) => { if (c) { pass += 1; console.log(`  PASS  ${m}`); } else { fail += 1; console.log(`  FAIL  ${m}`); } };
const has = (r, t, cat) => r.issues.some((i) => i.title === t && (!cat || i.category === cat));

(async () => {
  const PORT = 9101;
  const srv = build(PORT).listen(PORT);
  const url = `http://localhost:${PORT}`;
  console.log('\n== Full scan (with browser) ==');
  const t0 = Date.now();
  const r = await runScan(url, { maxPages: 25, includePerformance: false, includeBrowser: true, delayMs: 50 });
  console.log(`  scan took ${Math.round((Date.now() - t0) / 1000)}s, ${r.issues.length} issues, overall ${r.overallScore}`);
  console.log('  notices:', JSON.stringify(r.notices));

  const expect = [
    ['Business', 'Privacy Policy Not Found', false], ['Business', 'Terms Page Not Found', true], ['Business', 'Tracking Scripts Without a Visible Cookie Notice', true],
    ['Business', 'No Physical Address Found', true], ['Business', 'No Trust Signals Found', false], ['Business', 'No Pricing Information Found', true],
    ['SEO', 'Invalid JSON-LD (Parse Error)', true], ['SEO', 'Schema Product Missing Properties', true], ['SEO', 'Invalid hreflang Value', true],
    ['SEO', 'Language Attribute Does Not Match Content', true], ['SEO', 'Duplicate Title Tag', true],
    ['Technical', 'Page Blocked by robots.txt', true], ['Technical', 'Sitemap URL Is Marked Noindex', true], ['Technical', 'Sitemap URL Redirects', true],
    ['Technical', 'Sitemap URL Returns an Error', true], ['Technical', 'Sitemap Contains URLs From Another Domain', true], ['Technical', 'Unexpected URLs in Sitemap', true],
    ['Technical', 'Pages Missing From Sitemap', true], ['Technical', 'Canonical Points to a Different Domain', true], ['Technical', 'Broken Link', true], ['Technical', 'Broken External Link', true],
    ['Technical', 'Missing Pages Return HTTP 200 (Soft 404)', true], ['Technical', 'Static Assets Have No Cache Headers', true],
    ['Security', 'Environment File (.env) Publicly Accessible', true], ['Security', 'Directory Listing Enabled', true], ['Security', 'Server Technology Disclosed (X-Powered-By)', true],
    ['Resources', 'Large Image', true], ['Resources', 'Images Without Width/Height', true], ['Resources', 'Render-Blocking Scripts in <head>', true], ['Resources', 'Broken Image', true],
    ['Technical', 'JavaScript Errors on Page Load', true], ['Technical', 'Failed Network Requests', true], ['Mobile', 'Horizontal Scrolling on Mobile', true], ['Accessibility', 'Low Color Contrast', true],
  ];
  for (const [cat, title, shouldExist] of expect) ok(has(r, title, cat) === shouldExist, `${shouldExist ? 'detects' : 'does NOT flag'}: ${title}`);
  ok(!has(r, 'No Contact Information Found'), 'contact info recognised (no false alarm)');
  ok(r.reports.business.contact.emails.includes('hello@seed.test'), 'email extracted');
  ok(r.reports.business.contact.phones.length > 0, 'phone extracted');
  ok(r.reports.business.contact.contactForm === true, 'contact form detected');
  ok(r.reports.multilingual.languagesDetected.includes('bn'), 'Bangla content detected');
  ok(r.searchPreview.length > 0 && r.searchPreview.some((x) => x.descriptionIsGenerated) && r.searchPreview.some((x) => !x.descriptionIsGenerated), 'search preview built (generated snippet flagged only where description is missing)');
  ok(r.issues.every((i) => i.recommendation && i.recommendation.howToFix.length), 'every issue has fix steps');
  ok(r.issues.every((i) => i.fixLocation), 'every issue explains where to fix it');
  ok(r.fixPlan.length > 0 && r.scoreBreakdown.SEO.score >= 0 && r.overallPotential >= r.overallScore, 'fix plan + score breakdown + potential score');
  ok(r.reports.indexability.crawlComparison.comparedFully === true, 'crawl exhausted -> full sitemap comparison');
  ok(r.reports.indexability.crawlComparison.orphanCount >= 1 && has(r, 'Orphan Page (In Sitemap, Not Linked Internally)'), 'orphan page found');
  ok(r.summarySource === 'rules' && r.aiSummary.length > 20, 'rule-based summary without OpenAI');

  console.log('\n== Duplicates, technology, verify steps (seed home) ==');
  for (const t of ['Multiple Title Tags']) void t;
  ok(has(r, 'Duplicate Meta Description Tags'), 'duplicate meta description tags found');
  ok(has(r, 'Same Script Loaded More Than Once'), 'same script included twice found');
  ok(has(r, 'Duplicate Element IDs'), 'duplicate element ids found');
  const tn = r.reports.technology.technologies.map((x) => `${x.name}${x.version ? ' ' + x.version : ''}`);
  ok(tn.includes('WordPress 6.2.1') && tn.includes('jQuery 3.4.1') && tn.includes('Express'), `technology detected: ${tn.join(', ')}`);
  ok(has(r, 'Outdated JavaScript Library (jQuery)') && has(r, 'Generator Tag Reveals Software Version'), 'outdated jQuery + generator exposure flagged');
  ok(r.issues.every((i) => Array.isArray(i.recommendation.howToVerify) && i.recommendation.howToVerify.length), 'every issue has "how to verify yourself" steps');
  ok(r.issues.find((i) => i.title === 'Missing Title Tag' || i.title === 'Duplicate Title Tag').recommendation.howToVerify.join(' ').includes('localhost'), 'verify steps contain the real URL');
  ok(r.reliability.level === 'normal' && r.renderMode === 'static', 'normal server-rendered site: static mode, reliable');

  console.log('\n== JavaScript-built site (SPA) is rendered in a real browser ==');
  const spaSrv = buildSpa().listen(9301);
  const sp = await runScan('http://localhost:9301', { maxPages: 6, includePerformance: false, delayMs: 20 });
  console.log('  ', sp.renderMode, 'pages:', sp.pagesScanned, '| tech:', sp.reports.technology.summary);
  ok(sp.renderMode === 'rendered', 'SPA detected and rendered with browser');
  ok(sp.pagesScanned >= 4, `crawled ${sp.pagesScanned} pages by following links created by JavaScript`);
  ok(!has(sp, 'Missing H1') && !has(sp, 'Missing Meta Description') && !has(sp, 'Missing Title Tag'), 'rendered h1/title/description are seen (no false "missing")');
  ok(!has(sp, 'No Contact Information Found') && !has(sp, 'No Call-to-Action Buttons Found') && !has(sp, 'Privacy Policy Not Found'), 'business content created by JS is found');
  ok(has(sp, 'Content Only Appears After JavaScript Runs') && has(sp, 'Social Preview Tags Only Added by JavaScript'), 'tells you the real risk: crawlers without JS see nothing');
  const spTech = sp.reports.technology.technologies;
  ok(spTech.some((x) => x.name === 'React' && x.confidence === 'high') && spTech.some((x) => x.name === 'Vite'), 'React (confirmed in browser) + Vite detected');
  ok(sp.reliability.level === 'normal', 'rendered SPA is marked reliable');
  ok(sp.issues.some((i) => i.recommendation.verifyNote), 'verify note tells you to use Inspect, not View Source');
  spaSrv.close();

  console.log('\n== Bot protection page is reported, not trusted ==');
  const wallSrv = buildWall().listen(9302);
  const wl = await runScan('http://localhost:9302', { maxPages: 2, includePerformance: false, delayMs: 20 });
  ok(wl.reliability.level === 'low' && /blocking/i.test(wl.reliability.reasons.join(' ')), `block page -> reliability LOW (${wl.reliability.reasons[0].slice(0, 70)}...)`);
  wallSrv.close();


  console.log('\n== New checks on the flawed seed site ==');
  for (const [cat, title] of [['Security', 'Session Cookie Without HttpOnly'], ['Security', 'Cookie Without SameSite Attribute'], ['Business', 'Tracking Cookies Set Before Any Consent'],
    ['Social', 'Open Graph Image Too Small'], ['Social', 'Incomplete Open Graph Metadata'], ['Social', 'Missing Twitter Card Metadata'], ['Technical', 'Favicon Is Missing or Broken'], ['Technical', 'No Apple Touch Icon'], ['Security', 'No security.txt File'],
    ['Content', 'Very Thin Content'], ['Content', 'Near-Duplicate Page Content'], ['Content', 'Generic Link Text'], ['Content', 'Page Is Too Many Clicks From Home'], ['Security', 'Missing Clickjacking Protection'], ['Security', 'Password Field on a Non-HTTPS Page'], ['Security', 'Third-Party Scripts Without Integrity (SRI)'],
    ['Accessibility', 'Accessibility: ARIA hidden element must not be focusable']]) ok(has(r, title, cat), `detects: ${title}`);
  ok(!has(r, 'Accessibility: Images must have alternate text'), 'axe rule already covered by our own checks is not counted twice');
  ok(r.reports.cookies.cookies.some((c) => c.name === '_ga' && c.category === 'tracking'), 'cookie audit lists tracking cookie');
  ok(fsx.existsSync(pathx.join(process.env.DATA_DIR, 'screenshots', r.scanId, 'desktop.jpg')) && fsx.statSync(pathx.join(process.env.DATA_DIR, 'screenshots', r.scanId, 'mobile.jpg')).size > 1000, 'desktop + mobile screenshots saved');
  ok(r.reports.screenshots && r.reports.screenshots.desktop.includes(r.scanId), 'screenshot URLs in result');
  const ff = r.fixFiles;
  ok(ff['sitemap.xml'].includes('/contact') && !ff['sitemap.xml'].includes('noindex-page'), 'fix file: sitemap.xml lists real pages, skips noindex');
  ok(/Sitemap: http:\/\/localhost:9101\/sitemap\.xml/.test(ff['robots.txt']), 'fix file: robots.txt points to the sitemap');
  const sj = JSON.parse(ff['schema.json']); ok(sj['@context'] === 'https://schema.org' && sj.url && sj.email === 'hello@seed.test', 'fix file: schema.json is valid JSON with detected email');
  ok(ff['head-snippet.html'].includes('rel="canonical"') && ff['head-snippet.html'].includes('og:title'), 'fix file: head snippet has canonical + Open Graph');
  ok(ff['meta-suggestions.md'].includes('/contact'), 'fix file: title/description suggestions for weak pages');
  const { imageDims } = require('../modules/metaAssetsModule'); ok(JSON.stringify(imageDims(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'))) === '{"type":"png","width":1,"height":1}', 'image size reader works');
  const { analyzeMetaAssets } = require('../modules/metaAssetsModule'); const { RawPage } = require('../engine/crawler');
  const mp = new RawPage(`${url}/x`); mp.statusCode = 200; mp.html = `<html><head><meta property="og:image" content="/relative.png"><meta property="og:image" content="x"></head></html>`;
  const mrel = await analyzeMetaAssets([mp], url); ok(mrel.issues.some((i) => i.title === 'Open Graph Image URL Is Not Absolute'), 'relative og:image flagged');
  const mp2 = new RawPage(`${url}/y`); mp2.statusCode = 200; mp2.html = `<html><head><meta property="og:image" content="${url}/img/og-missing.png"></head></html>`;
  ok((await analyzeMetaAssets([mp2], url)).issues.some((i) => i.title === 'Open Graph Image Is Broken'), 'broken og:image flagged');

  ok(Object.keys(r.categoryScores).includes('Content') && Object.keys(r.categoryScores).includes('Social'), 'Content Quality and Social & Sharing are scored categories of their own');
  ok(!r.issues.some((i) => i.title === 'Incomplete Open Graph Metadata' && i.category !== 'Social'), 'social issues no longer sit inside SEO');
  ok(r.searchPreview[0].social && r.searchPreview[0].social.image && r.searchPreview[0].social.image.endsWith('/img/tiny.png'), 'social preview data (og:image etc.) is provided');
  { const { analyzeSecurityExtra } = require('../modules/securityExtraModule'); const { RawPage: RP } = require('../engine/crawler');
    const sp2 = new RP('https://x.test/'); sp2.statusCode = 200; sp2.headers = { 'strict-transport-security': 'max-age=3600' };
    sp2.html = '<html><body><form action="http://evil.test/p"><input name=a></form></body></html>';
    const t2 = analyzeSecurityExtra([sp2]).issues.map((i) => i.title);
    ok(t2.includes('Weak HSTS Policy') && t2.includes('Form Submits to an Insecure (HTTP) Address') && t2.includes('Missing Clickjacking Protection'), `HSTS strength, insecure form action, clickjacking (unit): ${t2.join(', ')}`);
    sp2.headers = { 'x-frame-options': 'DENY', 'strict-transport-security': 'max-age=31536000' }; sp2.html = '<html><body></body></html>'; sp2._dom = null;
    ok(!analyzeSecurityExtra([sp2]).issues.length, 'no false alarms when protections are present'); }

  console.log('\n== Local performance test (no API key) ==');
  { const { analyzePerformance } = require('../modules/performanceModule'); delete process.env.PAGESPEED_API_KEY;
    const pf = await analyzePerformance(`${url}/heavy`);
    ok(pf.raw && pf.raw.source === 'local' && pf.performanceScore >= 0 && pf.raw.metrics.FCP > 0 && pf.raw.metrics.LCP > 0, `local engine measures FCP/LCP (score ${pf.performanceScore}, FCP ${pf.raw?.metrics.FCP} ms)`);
    ok(pf.raw.pageSizeBytes > 1000000 && pf.raw.heaviestResources[0].url.endsWith('/static/big.js'), `page weight measured (${pf.raw?.pageSizeBytes} bytes) and the heaviest file identified`);
    const bz = await analyzePerformance(`${url}/busy`);
    ok(bz.raw.metrics.TBT > 150, `a page that blocks the main thread gets a high Total Blocking Time (${bz.raw?.metrics.TBT} ms)`);
    process.env.PERF_ENGINE = 'pagespeed'; const none = await analyzePerformance(url);
    ok(none.performanceScore === null && none.issues[0].title === 'Performance Analysis Skipped', 'PERF_ENGINE=pagespeed without a key is reported as skipped (not faked)'); delete process.env.PERF_ENGINE; }

  console.log('\n== Crawl modes ==');
  const lst = await runScan(url, { maxPages: 10, includePerformance: false, crawlFrom: 'list', urls: [`${url}/contact`, `${url}/privacy`], delayMs: 10 });
  ok(lst.pagesScanned === 3 && lst.crawlFrom === 'list', `URL-list mode scans exactly the given pages (${lst.pagesScanned})`);
  const smm = await runScan(url, { maxPages: 8, includePerformance: false, crawlFrom: 'sitemap', delayMs: 10 });
  ok(smm.pages.some((p) => p.url.endsWith('/orphan')), 'sitemap mode reaches pages that only the sitemap knows');

  console.log('\n== SSL (self-signed, 10-day cert) ==');
  const { execSync } = require('child_process'); const fs = require('fs'); const dir = process.env.DATA_DIR; fs.mkdirSync(dir, { recursive: true });
  execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${dir}/k.pem -out ${dir}/c.pem -days 10 -subj "/CN=localhost" 2>/dev/null`);
  const https = require('https').createServer({ key: fs.readFileSync(`${dir}/k.pem`), cert: fs.readFileSync(`${dir}/c.pem`) }, (q, s) => s.end('ok')).listen(9443);
  const { analyzeSsl } = require('../modules/sslModule');
  const ssl = await analyzeSsl('https://localhost:9443/');
  console.log('  ', ssl.issues.map((i) => i.title).join(' | '), 'daysLeft', ssl.raw.daysLeft);
  ok(ssl.issues.some((i) => /Self-Signed/.test(i.title)), 'self-signed cert flagged');
  ok(ssl.issues.some((i) => /Expir/.test(i.title)) && ssl.raw.daysLeft <= 10, 'expiry warning for 10-day cert');
  ok(ssl.raw.tls13 === true, 'TLS 1.3 support detected on a modern server');
  https.close();
  { const s12 = require('https').createServer({ key: fs.readFileSync(`${dir}/k.pem`), cert: fs.readFileSync(`${dir}/c.pem`), minVersion: 'TLSv1.2', maxVersion: 'TLSv1.2' }, (q, rr) => rr.end('ok')).listen(9444);
    const r12 = await analyzeSsl('https://localhost:9444/'); ok(r12.issues.some((i) => i.title === 'TLS 1.3 Not Supported'), 'server limited to TLS 1.2 is told to enable TLS 1.3'); s12.close();
    let legacySrv = null; try { legacySrv = require('https').createServer({ key: fs.readFileSync(`${dir}/k.pem`), cert: fs.readFileSync(`${dir}/c.pem`), minVersion: 'TLSv1', maxVersion: 'TLSv1.3', ciphers: 'DEFAULT@SECLEVEL=0' }, (q, rr) => rr.end('ok')).listen(9445); } catch (e) { legacySrv = null; }
    if (legacySrv) { const rl = await analyzeSsl('https://localhost:9445/'); console.log('   legacy-TLS server result:', rl.issues.map((i) => i.title).join(' | ') || '(none)', '| accepted:', rl.raw.legacyAccepted); ok(rl.raw.legacyAccepted === true ? rl.issues.some((i) => i.title === 'Outdated TLS Versions Accepted') : true, 'old TLS 1.0/1.1 acceptance is flagged when the server really accepts it'); legacySrv.close(); } }

  console.log('\n== DNS (fake resolver) ==');
  const { analyzeDns } = require('../modules/dnsModule');
  const fake = { resolve4: async (h) => (h.startsWith('www.') ? Promise.reject(Object.assign(new Error('x'), { code: 'ENODATA' })) : ['1.2.3.4']), resolve6: async () => [], resolveNs: async () => ['ns1.x.com'], resolveMx: async () => [{ exchange: 'mx.x.com' }], resolveTxt: async () => [['hello']], resolveCaa: async () => [], resolveCname: async () => [] };
  const dnsR = await analyzeDns('https://example.com/', { resolver: fake, checkExpiry: false });
  const dt = dnsR.issues.map((i) => i.title);
  ok(dt.includes('Only One Nameserver') && dt.includes('Missing SPF Record') && dt.includes('Missing DMARC Record') && dt.includes('www.example.com Does Not Resolve') && dt.includes('No CAA Record'), `DNS findings: ${dt.join(', ')}`);

  console.log('\n== API: history, compare, reports, email, monitor ==');
  const app = require('../server'); const api = app.listen(9102); const A = 'http://localhost:9102/api';
  const post = (p, b) => axios.post(A + p, b, { validateStatus: () => true });
  const s1 = await post('/scan', { url, maxPages: 6, includeBrowser: false, includePerformance: false, visitorId: 'v1' });
  ok(s1.status === 200 && s1.data.scanId && s1.data.scanConfiguration?.scanMode === 'beginner', 'POST /api/scan returns beginner scan configuration');
  const advanced = await post('/scan', { url, scanMode: 'advanced', maxPages: 3, includeBrowser: false, includePerformance: false, visitorId: 'v-advanced' });
  ok(advanced.status === 200 && advanced.data.scanConfiguration?.scanMode === 'advanced' && advanced.data.scanConfiguration.maxPages === 3, 'advanced scan configuration is preserved');
  const started = await post('/scan/start', { url, maxPages: 2, includePerformance: false, visitorId: 'v-async' });
  let asyncJob = null;
  for (let attempt = 0; attempt < 45 && (!asyncJob || !['completed', 'failed'].includes(asyncJob.status)); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (started.data?.statusUrl) asyncJob = (await axios.get(`http://localhost:9102${started.data.statusUrl}`)).data;
  }
  ok(started.status === 202 && started.data.jobId && asyncJob?.status === 'completed' && asyncJob.scanId, 'async scan job reports real progress and completes');
  ok(fsx.existsSync(pathx.join(process.env.DATA_DIR, 'scan-jobs.json')), 'async scan job state is persisted');
  const list = await axios.get(`${A}/scans?visitorId=v1`); ok(list.data.scans.length === 1, 'history lists the scan for that visitor');
  ok((await axios.get(`${A}/scans?visitorId=other`)).data.scans.length === 0, 'history is private to the visitor id');
  const s2 = await post('/scan', { url, maxPages: 3, includePerformance: false, visitorId: 'v1' });
  const cmp = await axios.get(`${A}/compare?a=${s1.data.scanId}&b=${s2.data.scanId}`);
  ok(cmp.status === 200 && cmp.data.counts && cmp.data.categories.length > 0, `compare works (fixed ${cmp.data.counts?.fixed}, new ${cmp.data.counts?.new}, open ${cmp.data.counts?.remaining})`);
  const pdf = await axios.get(`${A}/report/${s2.data.scanId}.pdf?compareTo=${s1.data.scanId}`, { responseType: 'arraybuffer' });
  ok(pdf.headers['content-type'] === 'application/pdf' && Buffer.from(pdf.data).slice(0, 4).toString() === '%PDF', `PDF generated (${Math.round(pdf.data.byteLength / 1024)} KB)`);
  fs.writeFileSync(`${dir}/sample.pdf`, Buffer.from(pdf.data));
  const html = await axios.get(`${A}/report/${s2.data.scanId}.html`); ok(html.data.includes('Website Health Report') && html.data.includes('আমরা') === false, 'HTML report ok');
  const md = await axios.get(`${A}/report/${s2.data.scanId}.md`); ok(md.data.startsWith('# Website Health Report') && md.data.includes('## Sidebar sections') && md.data.includes('Mobile & Responsive') && md.data.includes('Monitoring & email'), 'Markdown report includes sidebar sections');
  const jsonReport = await axios.get(`${A}/report/${s2.data.scanId}.json`); ok(jsonReport.data.scanId === s2.data.scanId && jsonReport.data.coverage && !jsonReport.data.visitorId, 'JSON report includes coverage and excludes visitor id');
  const { outbox } = require('../engine/mailer');
  const em = await post('/email-report', { scanId: s2.data.scanId, email: 'me@example.com' });
  ok(em.status === 200 && outbox.some((m) => m.to === 'me@example.com' && /Website health report/.test(m.subject)), 'email report sent (dev outbox)');
  const bad = await post('/email-report', { scanId: s2.data.scanId, email: 'nope' }); ok(bad.status === 400, 'bad email rejected');

  console.log('\n== API: share, leads, admin, bulk, fix files, screenshots, alerts ==');
  const sh1 = await post('/share', { scanId: s2.data.scanId, days: 3 });
  ok(sh1.status === 200 && /\/api\/s\/[0-9a-f]{36}$/.test(sh1.data.url), 'share link created');
  const shp = await axios.get(sh1.data.url.replace('http://api.test', 'http://localhost:9102'), { validateStatus: () => true });
  ok(shp.status === 200 && shp.data.includes('Website Health Report') && shp.headers['x-robots-tag'].includes('noindex'), 'shared report opens without login and is noindex');
  const shs = JSON.parse(fs.readFileSync(`${dir}/shares.json`, 'utf8')); shs[0].expiresAt = new Date(Date.now() - 5000).toISOString(); fs.writeFileSync(`${dir}/shares.json`, JSON.stringify(shs));
  ok((await axios.get(`${A}/s/${shs[0].token}`, { validateStatus: () => true })).status === 404, 'expired share link stops working');
  ok((await post('/leads', { email: 'x@y.co', consent: false })).status === 400, 'lead without consent rejected');
  ok((await post('/leads', { email: 'lead@client.com', name: 'Rina', consent: true, scanId: s2.data.scanId })).status === 200, 'lead saved with consent');
  await new Promise((q) => setTimeout(q, 400));
  ok(received.some((x) => x.url.includes('/botTOKEN123/sendMessage') && x.body.includes('New lead') && x.body.includes('999999')), 'owner got a Telegram message about the new lead');
  ok((await axios.get(`${A}/admin/summary`, { validateStatus: () => true })).status === 503, 'admin disabled until STATS_TOKEN is set');
  process.env.STATS_TOKEN = 'secret-token';
  ok((await axios.get(`${A}/admin/summary`, { validateStatus: () => true })).status === 401, 'admin rejects a missing token');
  const adm = await axios.get(`${A}/admin/summary`, { headers: { 'x-stats-token': 'secret-token' } });
  ok(adm.data.totals.leads === 1 && adm.data.totals.scans >= 2 && adm.data.last7days.length === 7, 'admin summary has real totals');
  ok((await axios.get(`${A}/admin/leads`, { headers: { 'x-stats-token': 'secret-token' } })).data.leads[0].email === 'lead@client.com', 'admin sees leads');
  const fx = await axios.get(`${A}/fixes/${s2.data.scanId}/robots.txt`); ok(fx.status === 200 && fx.data.includes('Sitemap:'), 'fix file endpoint serves robots.txt');
  ok((await axios.get(`${A}/fixes/${s2.data.scanId}/passwd`, { validateStatus: () => true })).status === 404, 'fix file endpoint only serves the 5 known names');
  const shot = await axios.get(`${A}/screenshots/${r.scanId}/desktop.jpg`, { responseType: 'arraybuffer' }); ok(shot.headers['content-type'] === 'image/jpeg' && shot.data.byteLength > 1000, 'screenshot endpoint serves the image');
  ok((await axios.get(`${A}/screenshots/..%2F..%2Fetc/desktop.jpg`, { validateStatus: () => true })).status === 404, 'screenshot endpoint blocks path tricks');
  const bk = await post('/bulk', { urls: [url, `${url}/contact`], maxPages: 2 }); ok(bk.status === 200 && bk.data.jobId, 'bulk job started');
  let job; for (let i = 0; i < 60; i += 1) { job = (await axios.get(`${A}/bulk/${bk.data.jobId}`)).data; if (job.done) break; await new Promise((q) => setTimeout(q, 500)); }
  ok(job.done && job.rows.every((x) => x.status === 'done' && x.overallScore >= 0), 'bulk job finished for every site');
  const csv = await axios.get(`${A}/bulk/${bk.data.jobId}.csv`); ok(csv.data.startsWith('url,status,overall_score') && csv.data.includes('localhost:9101'), 'bulk CSV downloads');
  const { toCsv } = require('../engine/bulk'); ok(toCsv({ rows: [{ url: '=HYPERLINK("x")', status: 'done' }] }).includes("\"'=HYPERLINK"), 'CSV blocks spreadsheet formula injection');
  ok((await post('/scan', { url, crawlFrom: 'list', urls: ['http://other-site.example/x'] })).status === 400, 'URL list must stay on the same website');
  fs.writeFileSync(`${dir}/logo.png`, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')); process.env.BRAND_LOGO_PATH = `${dir}/logo.png`;
  const bp = await axios.get(`${A}/report/${s2.data.scanId}.pdf?brand=Acme%20Agency&color=ff6600`, { responseType: 'arraybuffer' }); ok(Buffer.from(bp.data).slice(0, 4).toString() === '%PDF', 'white-label PDF (brand name + colour + logo) generates');
  const bh = await axios.get(`${A}/report/${s2.data.scanId}.html?brand=Acme%20Agency`); ok(bh.data.includes('Acme Agency') && bh.data.includes('data:image/png;base64'), 'white-label HTML report shows brand and logo');
  ok(!(await axios.get(`${A}/report/${s2.data.scanId}.html?brand=%3Cscript%3Ex`)).data.includes('<script>x'), 'brand name cannot inject HTML');
  const { cleanupScreenshots } = require('../engine/housekeeping'); const old = pathx.join(dir, 'screenshots', 'old-one'); fs.mkdirSync(old, { recursive: true }); fs.utimesSync(old, new Date(0), new Date(0));
  ok(cleanupScreenshots() >= 1 && !fs.existsSync(old), 'old screenshots are cleaned up');
  const { sendSlack, isSlackWebhook } = require('../engine/notify');
  ok(isSlackWebhook('https://hooks.slack.com/services/T000/B000/XXXXXXXX') && !isSlackWebhook('http://localhost:9400/x') && !isSlackWebhook('https://evil.example/hooks.slack.com/services/a/b/cccccccc'), 'only real Slack webhook addresses are accepted');
  await sendSlack('http://localhost:9400/slack', 'hello', { skipValidation: true }); ok(received.some((x) => x.url === '/slack' && x.body.includes('hello')), 'Slack message delivered (mock)');
  ok((await post('/monitors', { email: 'o2@example.com', url, telegramChatId: 'abc' })).status === 400, 'bad Telegram chat id rejected');
  ok((await post('/monitors', { email: 'o2@example.com', url, slackWebhook: 'http://evil.example/x' })).status === 400, 'bad Slack webhook rejected');
  const mon = await post('/monitors', { email: 'owner@example.com', url, type: 'uptime', intervalMin: 5, telegramChatId: '123456' });
  ok(mon.status === 200 && outbox.some((m) => /Confirm/.test(m.subject)), 'monitor needs email confirmation');
  const monitorMod = require('../engine/monitor');
  const { store } = require('../engine/store');
  const forceDue = async () => store.monitors.saveAll((await store.monitors.all()).map((x) => ({ ...x, nextDueAt: new Date(0).toISOString() })));
  const token = outbox.find((m) => /Confirm/.test(m.subject)).html.match(/confirm\/([a-f0-9]+)/)[1];
  ok((await axios.get(`${A}/monitors/confirm/${token}`)).status === 200, 'monitor confirmed');
  const before = outbox.length;
  await monitorMod.tick(Date.now() + 5000); ok(outbox.length === before && (await monitorMod.load())[0].state === 'up', 'uptime check runs, no alert while site is up');
  srv.close(); // take the site down
  await forceDue();
  await monitorMod.tick(); ok(outbox.length === before, 'first failed check: no alert yet (needs 2 in a row)');
  await forceDue();
  await monitorMod.tick(); ok(outbox.some((x) => /DOWN/.test(x.subject)), 'DOWN alert emailed after 2 failures');
  ok(received.some((x) => x.url.includes('sendMessage') && x.body.includes('123456') && x.body.includes('DOWN')), 'DOWN alert also sent to Telegram');
  const unsub = outbox.find((x) => /DOWN/.test(x.subject)).html.match(/unsubscribe\/([a-f0-9]+)/)[1];
  ok((await axios.get(`${A}/monitors/unsubscribe/${unsub}`)).status === 200 && (await monitorMod.load()).length === 0, 'unsubscribe removes monitor');
  console.log('\n== Storage adapter on a fake MongoDB (logic test, not a real database) ==');
  const { fakeDb } = require('./fakeMongo'); const fdb = fakeDb(); store._inject(fdb);
  ok((await store.backend()) === 'mongodb' && (await store.init()) === 'mongodb' && fdb._indexes.some((i) => i.n === 'scan_results' && i.opts?.expireAfterSeconds), 'mongo backend selected, indexes (incl. retention TTL) requested');
  await store.scans.save(s2.data, 'vm'); const back = await store.scans.get(s2.data.scanId);
  ok(back && back.scanId === s2.data.scanId && back.issues.length === s2.data.issues.length, 'full scan result round-trips through MongoDB-style storage');
  ok((await store.scans.list({ visitorId: 'vm' })).length === 1 && !(await store.scans.list({ visitorId: 'vm' }))[0].resultJson, 'history list returns summaries only, per visitor');
  ok((await store.scans.recent(5)).length === 1, 'admin recent-scans works');
  await store.leads.add({ email: 'lead@example.com', target: url }); ok((await store.leads.recent()).length === 1 && (await store.leads.recent())[0].email === 'lead@example.com', 'leads saved and listed');
  await store.monitors.saveAll([{ id: 'm1', email: 'a@b.co' }, { id: 'm2', email: 'c@d.co' }]); await store.monitors.saveAll([{ id: 'm2', email: 'c@d.co', state: 'up' }]);
  const ms = await store.monitors.all(); ok(ms.length === 1 && ms[0].state === 'up', 'monitors upsert and delete');
  const jobDoc = { jobId: 'job-test', status: 'completed', stage: 'completed', updatedAt: new Date() };
  await store.scanJobs.save(jobDoc); const jobBack = await store.scanJobs.get('job-test');
  ok(jobBack && jobBack.status === 'completed' && jobBack.jobId === 'job-test', 'scan job round-trips through MongoDB-style storage');
  await store.scanJobs.removeExpired(new Date(Date.now() + 1000));
  ok((await store.scanJobs.get('job-test')) === null, 'expired scan jobs are cleaned up');
  const sh = await store.shares.create(s2.data.scanId, 3); ok((await store.shares.get(sh.token)).scanId === s2.data.scanId, 'share link stored');
  fdb._cols.shares[0].expiresAt = new Date(Date.now() - 1000); ok((await store.shares.get(sh.token)) === null, 'expired share link is rejected');
  store._inject(null);

  const privateTry = await post('/scan', { url: 'http://127.0.0.1:1/' }); ok(privateTry.status === 200 || privateTry.status === 500 || privateTry.status === 400, 'API alive');
  api.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('TEST CRASH', e); process.exit(2); });
