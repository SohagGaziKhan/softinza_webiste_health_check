/**
 * Image Optimization Audit — size, dimensions, modern formats, lazy loading.
 * (Missing alt text is already reported by the Accessibility and SEO modules.)
 * Sizes come from HTTP Content-Length headers of a limited sample of images.
 */
const { makeIssue } = require('../engine/issueSchema');
const { probeUrl, mapLimit } = require('../engine/http');

const KB = 1024;
const LEGACY = /\.(jpe?g|png|gif|bmp)(\?|$)/i;
const MODERN = /\.(webp|avif)(\?|$)/i;

function firstSrc(el, $) {
  const srcset = $(el).attr('srcset') || $(el).attr('data-srcset');
  const src = $(el).attr('src') || $(el).attr('data-src') || $(el).attr('data-lazy-src') || (srcset ? srcset.split(',')[0].trim().split(/\s+/)[0] : null);
  return src && !src.startsWith('data:') ? src : null;
}

function resolve(src, base) {
  try { return new URL(src, base).toString(); } catch (e) { return null; }
}

async function analyzeImages(pages, { sizeSampleLimit = 30 } = {}) {
  const issues = [];
  const html = pages.filter((p) => p.html && p.statusCode === 200);
  const report = { totalImageTags: 0, uniqueImages: 0, sizesChecked: 0, formats: {}, largest: [], legacyFormatCount: 0, modernFormatCount: 0, missingDimensions: 0 };
  const sizeQueue = new Map(); // url -> first page seen on

  const add = (page, title, severity, location, evidence, explanation) =>
    issues.push(makeIssue({ category: 'Resources', title, severity, affectedUrl: page.url, location, evidence, explanation }));

  for (const page of html) {
    const $ = page.dom();
    const imgs = $('img').toArray();
    report.totalImageTags += imgs.length;
    const noDims = []; const legacy = []; let lazy = 0; const eagerBelow = [];

    imgs.forEach((el, i) => {
      const src = firstSrc(el, $);
      if (!src) return;
      const abs = resolve(src, page.baseUrl);
      if (!abs) return;
      const ext = (abs.split('?')[0].match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || 'other';
      report.formats[ext] = (report.formats[ext] || 0) + 1;
      if (!sizeQueue.has(abs)) sizeQueue.set(abs, page.url);

      const hasW = $(el).attr('width'); const hasH = $(el).attr('height');
      const style = $(el).attr('style') || '';
      const aspect = /aspect-ratio/i.test(style);
      if ((!hasW || !hasH) && !aspect && ext !== 'svg') noDims.push(abs);

      const inPicture = $(el).closest('picture').find('source[type="image/webp"], source[type="image/avif"]').length > 0;
      if (MODERN.test(abs) || inPicture) report.modernFormatCount += 1;
      else if (LEGACY.test(abs)) { legacy.push(abs); report.legacyFormatCount += 1; }

      if ($(el).attr('loading') === 'lazy' || $(el).attr('data-src') || $(el).attr('data-lazy-src')) lazy += 1;
      else if (i >= 3) eagerBelow.push(abs);
    });

    if (noDims.length) {
      report.missingDimensions += noDims.length;
      add(page, 'Images Without Width/Height', 'medium', '<img> tags',
        `${noDims.length} image(s) lack width and/or height attributes, e.g. ${noDims.slice(0, 2).join(', ')}.`,
        'Without dimensions the browser cannot reserve space, so the page jumps as images load (layout shift, which hurts Core Web Vitals).');
    }
    if (legacy.length >= 2) {
      add(page, 'Images Could Use WebP or AVIF', 'low', '<img> tags',
        `${legacy.length} JPEG/PNG/GIF image(s) with no WebP/AVIF alternative, e.g. ${legacy.slice(0, 2).join(', ')}.`,
        'WebP and AVIF are typically 25–50% smaller than JPEG/PNG at similar quality, so pages load faster.');
    }
    if (imgs.length > 6 && lazy === 0) {
      add(page, 'Images Not Lazy-Loaded', 'low', '<img> tags', `${imgs.length} images on the page and none use loading="lazy".`, 'Loading every image at once slows the initial page load; images below the fold can load later.');
    }
  }

  // Size sample (Content-Length headers of the first N unique images)
  const sample = [...sizeQueue.keys()].slice(0, sizeSampleLimit);
  report.uniqueImages = sizeQueue.size;
  const sized = await mapLimit(sample, 6, async (url) => {
    const r = await probeUrl(url, { timeout: 8000 });
    const len = r.ok ? parseInt(r.headers?.['content-length'] || '', 10) : NaN;
    return { url, status: r.ok ? r.status : null, bytes: Number.isFinite(len) ? len : null, page: sizeQueue.get(url) };
  });
  const measured = sized.filter((s) => s && s.bytes !== null && s.status && s.status < 400);
  report.sizesChecked = measured.length;
  report.largest = [...measured].sort((a, b) => b.bytes - a.bytes).slice(0, 5).map((s) => ({ url: s.url, bytes: s.bytes }));

  for (const s of measured) {
    if (s.bytes > 1024 * KB) {
      issues.push(makeIssue({ category: 'Resources', title: 'Very Large Image', severity: 'high', affectedUrl: s.page, location: s.url,
        evidence: `Image is ${(s.bytes / 1024 / 1024).toFixed(2)} MB.`, explanation: 'Images over 1 MB are a major cause of slow loading, especially on mobile data.' }));
    } else if (s.bytes > 300 * KB) {
      issues.push(makeIssue({ category: 'Resources', title: 'Large Image', severity: 'medium', affectedUrl: s.page, location: s.url,
        evidence: `Image is ${Math.round(s.bytes / KB)} KB.`, explanation: 'Images over ~300 KB can usually be compressed or resized with no visible quality loss.' }));
    }
  }
  for (const s of sized.filter((x) => x && x.status && x.status >= 400)) {
    issues.push(makeIssue({ category: 'Resources', title: 'Broken Image', severity: 'high', affectedUrl: s.page, location: s.url,
      evidence: `Image returned HTTP ${s.status}.`, explanation: 'A broken image shows an empty box or alt text and makes the page look unfinished.' }));
  }
  if (sizeQueue.size > sample.length) report.note = `Sizes checked for the first ${sample.length} of ${sizeQueue.size} unique images.`;
  return { issues, report };
}

module.exports = { analyzeImages };
