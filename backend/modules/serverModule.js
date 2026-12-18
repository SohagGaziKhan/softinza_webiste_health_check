/**
 * Server configuration + availability + error-page checks.
 *
 * - Availability: status, response time (median of 3 requests), redirect chain.
 * - HTTP -> HTTPS redirect and www/non-www consistency.
 * - Compression and caching headers (HTML + a sample of static assets).
 * - Technology disclosure headers.
 * - Error pages: requests a URL that cannot exist and checks that the server
 *   answers 404 (not a "soft 404"), and whether the error page is custom.
 *   403 and 500 pages cannot be triggered safely on demand, so they are only
 *   reported when the crawl happened to encounter them.
 *
 * A single scan only shows the state at that moment; continuous uptime needs
 * monitoring (see the Monitoring feature).
 */
const net = require('net');
const { makeIssue } = require('../engine/issueSchema');
const { fetchUrl } = require('../engine/http');
const { stripWww } = require('../engine/crawler');

function median(a) { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }

const DEFAULT_404 = [
  /the requested url was not found on this server/i, /<h1>\s*not found\s*<\/h1>/i, /404 not found\s*<hr>\s*<center>nginx/i,
  /the resource you are looking for has been removed/i, /http error 404/i, /whitelabel error page/i, /cannot get \//i, /<title>404 not found<\/title>/i,
];

async function headersOnly(url, headers = {}) {
  const r = await fetchUrl(url, { method: 'GET', responseType: 'stream', decompress: false, headers, timeout: 8000, maxRedirects: 3 });
  if (r.ok && r.data && typeof r.data.destroy === 'function') r.data.destroy();
  return { ...r, data: undefined };
}

function collectAssets(page) {
  const $ = page.dom(); const out = new Map();
  const add = (src, kind) => { try { const u = new URL(src, page.baseUrl); if (stripWww(u.hostname) === stripWww(new URL(page.baseUrl).hostname)) out.set(u.toString(), kind); } catch (e) { /* skip */ } };
  $('link[rel="stylesheet"]').each((_, e) => add($(e).attr('href'), 'css'));
  $('script[src]').each((_, e) => add($(e).attr('src'), 'js'));
  $('img[src]').each((_, e) => { const s = $(e).attr('src'); if (s && !s.startsWith('data:') && !/\.svg(\?|$)/i.test(s)) add(s, 'img'); });
  $('link[href*=".woff"]').each((_, e) => add($(e).attr('href'), 'font'));
  return [...out.entries()].slice(0, 10);
}

async function analyzeServer(startUrl, pages, ctx = {}) {
  const out = { Technical: [], Security: [] };
  const raw = { availability: {}, httpsRedirect: null, wwwConsistency: null, compression: {}, caching: {}, errorPage: {}, headersExposed: [] };
  const home = pages[0];
  if (!home || home.error) return { issues: out, raw };

  let origin; try { origin = new URL(home.baseUrl).origin; } catch (e) { return { issues: out, raw }; }
  const url = new URL(origin);
  const add = (cat, title, severity, location, evidence, explanation, affectedUrl = startUrl) =>
    out[cat].push(makeIssue({ category: cat, title, severity, affectedUrl, location, evidence, explanation }));

  // ---------------- availability + response time
  const samples = [home.responseTimeMs].filter(Boolean);
  for (let i = 0; i < 2; i += 1) {
    const r = await fetchUrl(home.baseUrl, { timeout: 15000, responseType: 'stream', decompress: false });
    if (r.ok) { samples.push(r.timeMs); if (r.data?.destroy) r.data.destroy(); }
  }
  const med = samples.length ? median(samples) : null;
  raw.availability = {
    online: home.statusCode !== null && !home.error, statusCode: home.statusCode, redirectChain: home.redirectChain,
    responseTimeMs: med, samples, note: 'Measured from the scanner\'s location; includes network distance. One scan shows only the state right now.',
  };
  if (med !== null && med > 1800) add('Technical', 'Slow Server Response Time', 'high', 'HTTP response', `Median response time ${med} ms over ${samples.length} requests.`, 'Slow responses delay everything else on the page and hurt both visitors and search rankings.');
  else if (med !== null && med > 800) add('Technical', 'Slow Server Response Time', 'medium', 'HTTP response', `Median response time ${med} ms over ${samples.length} requests.`, 'Slow responses delay everything else on the page. Under ~800 ms is a common target.');

  // ---------------- HTTP -> HTTPS redirect + www consistency
  const isIpHost = net.isIP(url.hostname) || url.hostname === 'localhost';
  if (url.protocol === 'https:' && !isIpHost) {
    const r = await fetchUrl(`http://${url.host}/`, { maxRedirects: 0, timeout: 8000 });
    if (!r.ok) {
      raw.httpsRedirect = { status: 'unreachable', note: r.error };
      add('Technical', 'HTTP Version of the Site Is Not Reachable', 'low', 'http://' + url.host, `Request to http://${url.host}/ failed (${r.error}).`, 'Visitors who type the address without https:// get an error instead of being sent to the secure site.');
    } else if ([301, 302, 303, 307, 308].includes(r.status)) {
      const loc = String(r.headers.location || '');
      const toHttps = /^https:\/\//i.test(loc) || (loc.startsWith('/') && false);
      raw.httpsRedirect = { status: toHttps ? (r.status === 301 || r.status === 308 ? 'ok' : 'temporary') : 'not-https', code: r.status, location: loc };
      if (!toHttps) add('Technical', 'HTTP Does Not Redirect to HTTPS', 'high', 'http://' + url.host, `HTTP request redirects to ${loc || '(no location)'} which is not HTTPS.`, 'Visitors and links using http:// should be sent to the secure version.');
      else if (r.status !== 301 && r.status !== 308) add('Technical', 'HTTP to HTTPS Redirect Is Temporary', 'low', 'http://' + url.host, `Redirect uses HTTP ${r.status} instead of 301/308.`, 'A permanent redirect tells search engines to move all ranking signals to the HTTPS URL.');
    } else if (r.status === 200) {
      raw.httpsRedirect = { status: 'none', code: 200 };
      add('Technical', 'HTTP Version Is Not Redirected to HTTPS', 'high', 'http://' + url.host, 'http:// serves the page directly with HTTP 200 instead of redirecting to https://.', 'Visitors can use the insecure version, and search engines may index duplicate HTTP and HTTPS pages.');
    } else raw.httpsRedirect = { status: 'other', code: r.status };
  }
  if (!isIpHost && process.env.ALLOW_PRIVATE_URLS !== 'true') {
    const host = url.hostname; const variantHost = host.startsWith('www.') ? host.slice(4) : `www.${host}`;
    const r = await fetchUrl(`${url.protocol}//${variantHost}/`, { maxRedirects: 0, timeout: 8000 });
    if (r.ok) {
      const redirected = [301, 302, 307, 308].includes(r.status);
      raw.wwwConsistency = { variant: variantHost, redirects: redirected, status: r.status };
      if (r.status === 200) add('Technical', 'Both www and non-www Versions Serve the Site', 'medium', variantHost, `${url.protocol}//${variantHost}/ returns the page (HTTP 200) without redirecting to ${host}.`, 'Two addresses with identical content split ranking signals and can be treated as duplicates. Redirect one to the other.');
    }
  }

  // ---------------- compression (HTML + assets)
  const enc = { 'Accept-Encoding': 'gzip, deflate, br' };
  const h = await fetchUrl(home.baseUrl, { timeout: 12000, headers: enc, decompress: false, responseType: 'arraybuffer' });
  if (h.ok) {
    const ce = h.headers['content-encoding'] || null;
    const bytes = h.data ? h.data.byteLength : 0;
    raw.compression.html = { encoding: ce, bytes };
    if (!ce && bytes > 1500 && String(h.headers['content-type'] || '').includes('html')) add('Technical', 'HTML Not Compressed', 'medium', 'Response headers', `HTML (${Math.round(bytes / 1024)} KB) was sent without gzip/brotli compression.`, 'Compression typically cuts HTML size by 70% or more, speeding up every page.');
    raw.caching.html = { cacheControl: h.headers['cache-control'] || null, etag: !!h.headers.etag, lastModified: !!h.headers['last-modified'] };
  }
  const assets = collectAssets(home);
  const results = [];
  for (const [aurl, kind] of assets) {
    const r = await headersOnly(aurl, enc);
    if (r.ok && r.status < 400) results.push({ url: aurl, kind, headers: r.headers });
  }
  const textAssets = results.filter((x) => ['css', 'js'].includes(x.kind));
  const uncompressed = textAssets.filter((x) => !x.headers['content-encoding'] && parseInt(x.headers['content-length'] || '0', 10) > 2000);
  raw.compression.assets = { checked: textAssets.length, uncompressed: uncompressed.length };
  if (uncompressed.length) add('Technical', 'CSS/JavaScript Not Compressed', 'medium', 'Static assets', `${uncompressed.length} of ${textAssets.length} CSS/JS file(s) sent without compression, e.g. ${uncompressed[0].url}.`, 'Text assets compress very well; uncompressed files make pages load slower.');

  const noCache = []; const short = []; const noStore = [];
  for (const x of results) {
    const cc = String(x.headers['cache-control'] || ''); const exp = x.headers.expires;
    if (!cc && !exp) { noCache.push(x.url); continue; }
    if (/no-store|no-cache/i.test(cc)) { noStore.push(x.url); continue; }
    const m = cc.match(/max-age=(\d+)/i) || cc.match(/s-maxage=(\d+)/i);
    if (m && parseInt(m[1], 10) < 86400) short.push({ url: x.url, age: parseInt(m[1], 10) });
  }
  raw.caching.assets = { checked: results.length, withoutCacheHeaders: noCache.length, shortLived: short.length, noStore: noStore.length };
  if (noCache.length) add('Technical', 'Static Assets Have No Cache Headers', 'medium', 'Static assets', `${noCache.length} of ${results.length} sampled file(s) have no Cache-Control or Expires header, e.g. ${noCache[0]}.`, 'Without cache headers, returning visitors re-download files they already have, making repeat visits slower.');
  if (noStore.length) add('Technical', 'Static Assets Marked No-Cache', 'medium', 'Static assets', `${noStore.length} file(s) send no-store/no-cache, e.g. ${noStore[0]}.`, 'Images, CSS and JavaScript rarely need to bypass the cache.');
  if (short.length) add('Technical', 'Short Cache Lifetime on Static Assets', 'low', 'Static assets', `${short.length} file(s) cache for under a day, e.g. ${short[0].url} (max-age=${short[0].age}).`, 'Static files that rarely change can be cached for weeks or longer (use versioned file names).');

  // ---------------- technology disclosure
  const xp = home.headers['x-powered-by']; const srv = home.headers.server;
  if (xp) { raw.headersExposed.push(`X-Powered-By: ${xp}`); add('Security', 'Server Technology Disclosed (X-Powered-By)', 'low', 'Response headers', `X-Powered-By: ${xp}`, 'Revealing the platform and version helps attackers pick known exploits. Remove the header.'); }
  if (srv && /\d+\.\d+/.test(srv)) { raw.headersExposed.push(`Server: ${srv}`); add('Security', 'Server Version Disclosed', 'low', 'Response headers', `Server: ${srv}`, 'Exact server versions make targeted attacks easier. Configure the server to hide the version number.'); }

  // ---------------- error pages
  const observed = {};
  pages.forEach((p) => { if (p.statusCode && p.statusCode >= 400) observed[p.statusCode] = (observed[p.statusCode] || 0) + 1; });
  const probeUrl404 = `${origin}/softinza-check-${Math.random().toString(36).slice(2, 10)}-does-not-exist`;
  const e = await fetchUrl(probeUrl404, { maxRedirects: 0, timeout: 10000, responseType: 'text' });
  raw.errorPage = { testedUrl: probeUrl404, observedStatusesOnCrawledPages: observed, note: '403 and 500 pages cannot be triggered safely on demand; they are reported only if the crawl encountered them.' };
  if (e.ok) {
    const body = typeof e.data === 'string' ? e.data : '';
    raw.errorPage.status = e.status;
    if (e.status === 404 || e.status === 410) {
      const isDefault = DEFAULT_404.some((rx) => rx.test(body)) || body.length < 200;
      const hasLinks = /<a\s[^>]*href=/i.test(body);
      raw.errorPage.custom = !isDefault; raw.errorPage.hasNavigation = hasLinks;
      if (isDefault) add('Technical', 'Default Server 404 Page', 'low', probeUrl404, 'Missing pages show a plain server error page, not a branded one.', 'A custom 404 page with navigation and a search/contact option helps lost visitors stay on the site.');
      else if (!hasLinks) add('Technical', 'Error Page Has No Navigation Links', 'low', probeUrl404, 'The 404 page has no links back to the site.', 'A dead-end error page loses visitors. Add links to the homepage and main sections.');
    } else if (e.status === 200) {
      add('Technical', 'Missing Pages Return HTTP 200 (Soft 404)', 'high', probeUrl404, 'A URL that cannot exist returned HTTP 200 instead of 404.', 'Search engines may index error pages as real pages, wasting crawl budget and creating thin, duplicate content.');
    } else if ([301, 302, 303, 307, 308].includes(e.status)) {
      add('Technical', 'Missing Pages Redirect Instead of Returning 404', 'medium', probeUrl404, `Non-existent URL redirects (HTTP ${e.status}) to ${e.headers.location || 'another page'}.`, 'Redirecting every unknown URL (for example to the homepage) is treated as a soft 404 by search engines.');
    } else if (e.status >= 500) {
      add('Technical', 'Server Error on Missing Pages', 'critical', probeUrl404, `Non-existent URL caused HTTP ${e.status}.`, 'A server error for an unknown address means the site is not handling missing pages, and the same bug may affect real URLs.');
    } else if (e.status === 403) {
      add('Technical', 'Missing Pages Return 403 Forbidden', 'medium', probeUrl404, 'Non-existent URL returned HTTP 403 instead of 404.', 'This is often a firewall or permissions misconfiguration; visitors and search engines get a confusing signal.');
    }
  }
  if (observed[500] || observed[502] || observed[503] || observed[504]) raw.errorPage.serverErrorsSeen = true;
  return { issues: out, raw };
}

module.exports = { analyzeServer };
