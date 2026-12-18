const axios = require('axios');
const { makeIssue } = require('../engine/issueSchema');
const { measureLocalPerformance } = require('./localPerformanceModule');

/**
 * Performance module — uses Google PageSpeed Insights API (official, free,
 * needs an API key — see GOOGLE_PAGESPEED_SETUP.md). Only analyzes the
 * homepage/start URL by default to keep API usage and scan time reasonable
 * (PageSpeed Insights is slow — often 10-30s per URL).
 *
 * If PAGESPEED_API_KEY is not set, this module returns a single informational
 * issue explaining it was skipped, rather than crashing the whole scan.
 */

const THRESHOLDS = {
  LCP: { good: 2500, needsWork: 4000 }, // ms
  CLS: { good: 0.1, needsWork: 0.25 },
  FCP: { good: 1800, needsWork: 3000 }, // ms
  TBT: { good: 200, needsWork: 600 }, // ms
};

function verdictFor(value, { good, needsWork }, lowerIsBetter = true) {
  if (value === null || value === undefined) return null;
  if (lowerIsBetter) {
    if (value <= good) return 'good';
    if (value <= needsWork) return 'needs-work';
    return 'poor';
  }
  return null;
}

async function fetchPageSpeedData(url, strategy = 'mobile') {
  const apiKey = process.env.PAGESPEED_API_KEY;
  if (!apiKey) {
    return { skipped: true, reason: 'PAGESPEED_API_KEY not set' };
  }

  let resp;
  try {
    resp = await axios.get('https://www.googleapis.com/pagespeedonline/v5/runPagespeed', {
      params: {
        url,
        key: apiKey,
        strategy,
        category: ['performance'],
      },
      timeout: 60000,
      validateStatus: () => true,
    });
  } catch (e) {
    return { skipped: true, reason: `PageSpeed API request failed: ${e.message}` };
  }

  if (resp.status !== 200) {
    return { skipped: true, reason: `PageSpeed API returned HTTP ${resp.status}: ${JSON.stringify(resp.data?.error?.message || '')}` };
  }

  const lighthouse = resp.data.lighthouseResult;
  const audits = lighthouse?.audits || {};

  // Which resources are heaviest / slowest (from the Lighthouse network log)
  const netItems = audits['network-requests']?.details?.items || [];
  const mapRes = (i) => ({
    url: i.url, type: i.resourceType || null, sizeBytes: i.transferSize ?? null,
    durationMs: i.networkEndTime != null && i.networkRequestTime != null ? Math.round(i.networkEndTime - i.networkRequestTime) : null,
  });
  const heaviestResources = [...netItems].filter((i) => i.transferSize > 0).sort((a, b) => b.transferSize - a.transferSize).slice(0, 8).map(mapRes);
  const slowestResources = [...netItems].map(mapRes).filter((i) => i.durationMs !== null).sort((a, b) => b.durationMs - a.durationMs).slice(0, 8);

  // Real-user Core Web Vitals (Chrome UX Report), only present for sites with enough traffic
  const fm = resp.data.loadingExperience?.metrics || null;
  const fieldData = fm ? {
    overall: resp.data.loadingExperience.overall_category || null,
    LCP: fm.LARGEST_CONTENTFUL_PAINT_MS ? { value: fm.LARGEST_CONTENTFUL_PAINT_MS.percentile, category: fm.LARGEST_CONTENTFUL_PAINT_MS.category } : null,
    CLS: fm.CUMULATIVE_LAYOUT_SHIFT_SCORE ? { value: fm.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100, category: fm.CUMULATIVE_LAYOUT_SHIFT_SCORE.category } : null,
    INP: fm.INTERACTION_TO_NEXT_PAINT ? { value: fm.INTERACTION_TO_NEXT_PAINT.percentile, category: fm.INTERACTION_TO_NEXT_PAINT.category } : null,
    FCP: fm.FIRST_CONTENTFUL_PAINT_MS ? { value: fm.FIRST_CONTENTFUL_PAINT_MS.percentile, category: fm.FIRST_CONTENTFUL_PAINT_MS.category } : null,
  } : null;

  return {
    skipped: false,
    performanceScore: Math.round((lighthouse?.categories?.performance?.score || 0) * 100),
    metrics: {
      LCP: audits['largest-contentful-paint']?.numericValue ?? null,
      CLS: audits['cumulative-layout-shift']?.numericValue ?? null,
      FCP: audits['first-contentful-paint']?.numericValue ?? null,
      TBT: audits['total-blocking-time']?.numericValue ?? null,
      SpeedIndex: audits['speed-index']?.numericValue ?? null,
    },
    pageSizeBytes: audits['total-byte-weight']?.numericValue ?? null,
    requestCount: audits['network-requests']?.details?.items?.length ?? null,
    renderBlockingResources: audits['render-blocking-resources']?.details?.items?.length ?? 0,
    unoptimizedImages: audits['uses-optimized-images']?.details?.items?.length ?? 0,
    usesTextCompression: audits['uses-text-compression']?.score === 1,
    heaviestResources,
    slowestResources,
    fieldData,
  };
}

/**
 * Engine choice (PERF_ENGINE in .env):
 *   auto (default)  Google PageSpeed when PAGESPEED_API_KEY is set, otherwise the local Chromium test
 *   local           always the local Chromium test (no key, runs on your server)
 *   pagespeed       only Google PageSpeed Insights
 * If the chosen engine cannot run, the other one is tried.
 */
async function analyzePerformance(startUrl) {
  const issues = [];
  const engine = String(process.env.PERF_ENGINE || 'auto').toLowerCase();
  const wantPageSpeed = engine === 'pagespeed' || (engine === 'auto' && !!process.env.PAGESPEED_API_KEY);
  let data = null; const reasons = [];
  if (wantPageSpeed) {
    data = await fetchPageSpeedData(startUrl, 'mobile');
    if (data.skipped) { reasons.push(`PageSpeed: ${data.reason}`); data = null; } else data.source = 'pagespeed';
  }
  if (!data && engine !== 'pagespeed') {
    data = await measureLocalPerformance(startUrl);
    if (data.skipped) { reasons.push(`Local test: ${data.reason}`); data = null; }
  }

  if (!data) {
    issues.push(makeIssue({
      category: 'Performance', title: 'Performance Analysis Skipped', severity: 'low',
      affectedUrl: startUrl, location: 'Scan configuration',
      evidence: reasons.join(' | ') || 'No performance engine available.',
      explanation: 'Performance needs either Chromium on the server (npx playwright install chromium) for the local test, or a free PageSpeed Insights API key (PAGESPEED_API_KEY).',
    }));
    return { issues, performanceScore: null, raw: null };
  }

  const m = data.metrics;

  if (verdictFor(m.LCP, THRESHOLDS.LCP) === 'poor') {
    issues.push(makeIssue({
      category: 'Performance', title: 'Poor Largest Contentful Paint (LCP)', severity: 'high',
      affectedUrl: startUrl, location: 'Page load',
      evidence: `LCP: ${(m.LCP / 1000).toFixed(2)}s (threshold: under ${THRESHOLDS.LCP.good / 1000}s is good).`,
      explanation: 'LCP measures how long the main content takes to load. Slow LCP hurts both user experience and Core Web Vitals ranking signals.',
    }));
  } else if (verdictFor(m.LCP, THRESHOLDS.LCP) === 'needs-work') {
    issues.push(makeIssue({
      category: 'Performance', title: 'LCP Needs Improvement', severity: 'medium',
      affectedUrl: startUrl, location: 'Page load',
      evidence: `LCP: ${(m.LCP / 1000).toFixed(2)}s`,
      explanation: 'LCP is in the "needs improvement" range per Google\'s Core Web Vitals thresholds.',
    }));
  }

  if (verdictFor(m.CLS, THRESHOLDS.CLS) === 'poor') {
    issues.push(makeIssue({
      category: 'Performance', title: 'Poor Cumulative Layout Shift (CLS)', severity: 'high',
      affectedUrl: startUrl, location: 'Page load',
      evidence: `CLS: ${m.CLS?.toFixed(3)} (threshold: under ${THRESHOLDS.CLS.good} is good).`,
      explanation: 'CLS measures unexpected layout movement. High CLS is frustrating for users and is a Core Web Vitals signal.',
    }));
  }

  if (verdictFor(m.TBT, THRESHOLDS.TBT) === 'poor') {
    issues.push(makeIssue({
      category: 'Performance', title: 'High Total Blocking Time (TBT)', severity: 'medium',
      affectedUrl: startUrl, location: 'Page load',
      evidence: `TBT: ${m.TBT}ms`,
      explanation: 'TBT measures how long the page is unresponsive to user input during load.',
    }));
  }

  if (data.renderBlockingResources > 2) {
    issues.push(makeIssue({
      category: 'Performance', title: 'Render-Blocking Resources', severity: 'medium',
      affectedUrl: startUrl, location: 'Page load',
      evidence: `${data.renderBlockingResources} render-blocking resource(s) detected.`,
      explanation: 'Render-blocking CSS/JS delays when the page becomes visible to users.',
    }));
  }

  if (!data.usesTextCompression) {
    issues.push(makeIssue({
      category: 'Performance', title: 'Text Compression Not Enabled', severity: 'medium',
      affectedUrl: startUrl, location: 'Server configuration',
      evidence: 'Text-based resources are not served with compression (e.g. gzip/brotli).',
      explanation: 'Compression reduces transfer size and speeds up page load.',
    }));
  }

  if (data.pageSizeBytes && data.pageSizeBytes > 3_000_000) {
    issues.push(makeIssue({
      category: 'Performance', title: 'Large Page Size', severity: 'medium',
      affectedUrl: startUrl, location: 'Page resources',
      evidence: `Total page weight: ${(data.pageSizeBytes / 1_000_000).toFixed(1)} MB`,
      explanation: 'Large page sizes slow down load time, especially on mobile connections.',
    }));
  }

  return { issues, performanceScore: data.performanceScore, raw: data };
}

module.exports = { analyzePerformance };
