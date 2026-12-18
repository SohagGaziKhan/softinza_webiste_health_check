/**
 * Local performance test — runs on YOUR server, no API key needed.
 *
 * Opens the page in Chromium with a phone-like setup (similar to Lighthouse's
 * mobile profile: 4× slower CPU, ~1.6 Mbps network, 150 ms latency, cache off) and
 * measures real browser metrics: FCP, LCP, CLS, Total Blocking Time, page weight and
 * render-blocking files. The 0–100 score uses Lighthouse-style weights and curves.
 *
 * HONEST LIMITS: this is not Lighthouse itself and not Google's number. Results
 * depend on the power of the machine running the scan, so use them to compare
 * before/after on the same server, and treat Google PageSpeed Insights (set
 * PAGESPEED_API_KEY) as the reference.
 */
const { withBrowser, guardContext } = require('./browserModule');

// Scoring curves for mobile (median = score 50, p10 = score 90)
const CURVES = { FCP: { p10: 1800, median: 3000, w: 0.10 }, LCP: { p10: 2500, median: 4000, w: 0.25 }, TBT: { p10: 200, median: 600, w: 0.30 }, CLS: { p10: 0.1, median: 0.25, w: 0.25 } };

function erf(x) { // Abramowitz–Stegun 7.1.26
  const sign = x < 0 ? -1 : 1; const a = Math.abs(x); const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return sign * y;
}
function curveScore(value, { p10, median }) {
  if (value === null || value === undefined) return null;
  if (value <= 0) return 1;
  const INV = 0.9061938024368232;
  const x = Math.log(Math.max(Number.MIN_VALUE, value / median));
  const p = -Math.log(Math.max(Number.MIN_VALUE, p10 / median));
  const score = (1 - erf((x * INV) / p)) / 2;
  return Math.min(1, Math.max(0, score));
}
function overallScore(m) {
  let sum = 0; let wsum = 0;
  for (const [k, c] of Object.entries(CURVES)) { const s = curveScore(m[k], c); if (s !== null) { sum += s * c.w; wsum += c.w; } }
  return wsum ? Math.round((sum / wsum) * 100) : null;
}

async function measureLocalPerformance(url) {
  const out = await withBrowser(async (browser) => {
    const ctx = await browser.newContext({
      viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    });
    await guardContext(ctx);
    await ctx.addInitScript(() => {
      window.__perf = { lcp: null, cls: 0, tasks: [], fcp: null };
      try {
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__perf.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.tasks.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__perf.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
      } catch (e) { /* older engines */ }
    });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Math.round((1.6 * 1024 * 1024) / 8), uploadThroughput: Math.round((750 * 1024) / 8) });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const resp = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    try { await page.waitForLoadState('networkidle', { timeout: 6000 }); } catch (e) { /* some pages never idle */ }
    await page.waitForTimeout(1500);
    const data = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] || {};
      const res = performance.getEntriesByType('resource').map((e) => ({ url: e.name, type: e.initiatorType, size: e.transferSize || e.encodedBodySize || 0, enc: e.encodedBodySize || 0, dec: e.decodedBodySize || 0, dur: Math.round(e.duration), rb: e.renderBlockingStatus || null }));
      return { perf: window.__perf, nav: { ttfb: nav.responseStart || null, docSize: nav.transferSize || nav.encodedBodySize || 0, load: nav.loadEventEnd || null }, res };
    });
    return { data, status: resp ? resp.status() : null };
  });
  if (out.error) return { skipped: true, reason: out.error };

  const { data } = out;
  const fcp = data.perf.fcp; const tasks = data.perf.tasks || [];
  const tbt = fcp === null ? null : Math.round(tasks.reduce((sum, [start, dur]) => (start + dur > fcp ? sum + Math.max(0, dur - 50) : sum), 0));
  const metrics = { FCP: fcp === null ? null : Math.round(fcp), LCP: data.perf.lcp === null ? null : Math.round(data.perf.lcp), CLS: Math.round(data.perf.cls * 1000) / 1000, TBT: tbt, TTFB: data.nav.ttfb ? Math.round(data.nav.ttfb) : null };
  const textRes = data.res.filter((r) => ['script', 'css', 'link', 'fetch', 'xmlhttprequest'].includes(r.type) && r.dec > 1500);
  const usesTextCompression = textRes.length === 0 || textRes.filter((r) => r.enc > 0 && r.enc < r.dec * 0.9).length >= Math.ceil(textRes.length / 2);
  const toRes = (r) => ({ url: r.url, type: r.type, sizeBytes: r.size, durationMs: r.dur });
  return {
    performanceScore: overallScore(metrics),
    metrics,
    pageSizeBytes: data.res.reduce((a, r) => a + r.size, 0) + data.nav.docSize,
    requestCount: data.res.length + 1,
    renderBlockingResources: data.res.filter((r) => r.rb === 'blocking').length,
    usesTextCompression,
    heaviestResources: [...data.res].sort((a, b) => b.size - a.size).slice(0, 8).filter((r) => r.size > 0).map(toRes),
    slowestResources: [...data.res].sort((a, b) => b.dur - a.dur).slice(0, 8).map(toRes),
    fieldData: null,
    source: 'local',
    method: 'Chromium, mobile emulation, 4× CPU slowdown, ~1.6 Mbps network, 150 ms latency, cache off',
  };
}
module.exports = { measureLocalPerformance, curveScore, overallScore };
