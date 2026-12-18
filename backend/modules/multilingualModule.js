/**
 * Multilingual Website Checker (Bangla + English focus).
 * Detects the language actually written on each page by script (Bengali vs
 * Latin letters), compares it with the lang attribute, and validates hreflang
 * alternates and the document charset. It cannot judge translation quality.
 */
const { makeIssue } = require('../engine/issueSchema');

const BN = /[\u0980-\u09FF]/g;
const LATIN = /[A-Za-z]/g;
const HREFLANG_OK = /^(x-default|[a-z]{2,3}(-[a-z]{4})?(-([a-z]{2}|\d{3}))?)$/i;

function bodyText($) {
  return $('body').clone().find('script,style,noscript,template').remove().end().text().replace(/\s+/g, ' ');
}

function dominant(text) {
  const bn = (text.match(BN) || []).length;
  const la = (text.match(LATIN) || []).length;
  const total = bn + la;
  if (total < 60) return { lang: 'unknown', bnRatio: 0, total };
  const bnRatio = bn / total;
  return { lang: bnRatio >= 0.6 ? 'bn' : bnRatio <= 0.1 ? 'en' : 'mixed', bnRatio: Math.round(bnRatio * 100) / 100, total };
}

function analyzeMultilingual(pages) {
  const issues = [];
  const html = pages.filter((p) => p.html && p.statusCode === 200);
  const report = { pages: [], languagesDetected: [], hreflangPages: 0, charset: null };
  if (!html.length) return { issues, report };

  const add = (page, title, severity, location, evidence, explanation) =>
    issues.push(makeIssue({ category: 'SEO', title, severity, affectedUrl: page.url, location, evidence, explanation }));

  const byUrl = new Map(html.map((p) => [p.url.replace(/\/$/, ''), p]));
  const detected = new Set();
  let anyHreflang = false;

  for (const page of html) {
    const $ = page.dom();
    const lang = ($('html').attr('lang') || '').trim();
    const langBase = lang.toLowerCase().split('-')[0];
    const dom = dominant(bodyText($));
    if (dom.lang === 'bn' || dom.lang === 'en') detected.add(dom.lang);
    if (dom.lang === 'mixed') { detected.add('bn'); detected.add('en'); }
    report.pages.push({ url: page.url, lang: lang || null, detected: dom.lang, bengaliShare: dom.bnRatio });

    // lang attribute vs actual language
    if (lang && ((dom.lang === 'bn' && langBase !== 'bn') || (dom.lang === 'en' && langBase === 'bn'))) {
      add(page, 'Language Attribute Does Not Match Content', 'medium', '<html lang>',
        `lang="${lang}" but the page text is mostly ${dom.lang === 'bn' ? 'Bangla' : 'English'} (${Math.round(dom.bnRatio * 100)}% Bangla letters).`,
        'Screen readers pick pronunciation from lang, and search engines use it as a language hint. A wrong value causes mispronunciation and weaker language targeting.');
    }
    if (dom.lang === 'mixed') {
      add(page, 'Mixed Bangla and English Content on One Page', 'low', 'Page text',
        `About ${Math.round(dom.bnRatio * 100)}% of letters are Bangla and the rest English.`,
        'Mixed-language pages are fine for design, but search engines and translation tools work best when each URL has one main language. Mark foreign phrases with their own lang attribute.');
    }

    // charset
    const metaCharset = ($('meta[charset]').attr('charset') || '').toLowerCase();
    const httpEquiv = ($('meta[http-equiv="Content-Type" i]').attr('content') || '').toLowerCase();
    const headerCs = (String(page.contentType || '').match(/charset=([^;]+)/i) || [])[1]?.toLowerCase();
    const charset = metaCharset || (httpEquiv.match(/charset=([^;]+)/) || [])[1] || headerCs || null;
    if (!report.charset) report.charset = charset;
    if (dom.bnRatio > 0 && (!charset || !/utf-?8/.test(charset))) {
      add(page, 'Page Does Not Declare UTF-8 Encoding', 'high', '<meta charset>',
        `Bangla text is present but declared encoding is ${charset || 'missing'}.`,
        'Bangla needs UTF-8. Without it, characters can appear as ??? or garbled symbols.');
    }

    // hreflang
    const alts = $('link[rel="alternate"][hreflang]').toArray().map((e) => ({ code: ($(e).attr('hreflang') || '').trim(), href: ($(e).attr('href') || '').trim() }));
    if (alts.length) {
      anyHreflang = true; report.hreflangPages += 1;
      const seen = new Set();
      const bad = alts.filter((a) => !HREFLANG_OK.test(a.code));
      if (bad.length) add(page, 'Invalid hreflang Value', 'medium', '<link rel="alternate" hreflang>', `Invalid code(s): ${bad.map((b) => b.code || '(empty)').join(', ')}. Use codes like "en", "bn", "bn-BD" or "x-default".`, 'Search engines ignore alternates with invalid language codes.');
      const dups = alts.filter((a) => (seen.has(a.code.toLowerCase()) ? true : (seen.add(a.code.toLowerCase()), false)));
      if (dups.length) add(page, 'Duplicate hreflang Entries', 'low', '<link rel="alternate" hreflang>', `Duplicate code(s): ${[...new Set(dups.map((d) => d.code))].join(', ')}.`, 'Each language/region should be listed once.');
      const rel = alts.filter((a) => a.href && !/^https?:\/\//i.test(a.href));
      if (rel.length) add(page, 'Relative URL in hreflang', 'medium', '<link rel="alternate" hreflang>', `Relative href(s): ${rel.slice(0, 2).map((r) => r.href).join(', ')}.`, 'hreflang URLs must be absolute (full https://…).');
      const here = page.url.replace(/\/$/, '');
      const self = alts.some((a) => a.href.replace(/\/$/, '') === here || (page.finalUrl && a.href.replace(/\/$/, '') === page.finalUrl.replace(/\/$/, '')));
      if (!self) add(page, 'hreflang Missing Self-Reference', 'low', '<link rel="alternate" hreflang>', 'The page does not list itself among its language alternates.', 'Each page in a language set should include a hreflang entry for itself.');
      if (!alts.some((a) => a.code.toLowerCase() === 'x-default')) add(page, 'hreflang Missing x-default', 'low', '<link rel="alternate" hreflang>', 'No x-default alternate is declared.', 'x-default tells search engines which version to show visitors whose language you do not target.');
      for (const a of alts) {
        const target = byUrl.get(a.href.replace(/\/$/, ''));
        if (target && target !== page && target.html) {
          const back = target.dom()('link[rel="alternate"][hreflang]').toArray().some((e) => {
            const h = (target.dom()(e).attr('href') || '').replace(/\/$/, '');
            return h === here || h === (page.finalUrl || '').replace(/\/$/, '');
          });
          if (!back) add(page, 'hreflang Missing Return Link', 'medium', '<link rel="alternate" hreflang>', `${a.href} (${a.code}) does not link back to this page.`, 'hreflang must be reciprocal: if page A points to page B, B must point back to A, or both are ignored.');
        }
      }
    }
  }

  report.languagesDetected = [...detected];
  if (detected.has('bn') && detected.has('en') && !anyHreflang && html.length > 1) {
    add(html[0], 'Multiple Languages Without hreflang', 'medium', 'Site-wide',
      'Both Bangla and English pages were detected but no hreflang alternates are declared.',
      'hreflang helps search engines show the right language version to each visitor and avoids treating translations as duplicates.');
  }
  return { issues, report };
}

module.exports = { analyzeMultilingual, dominant };
