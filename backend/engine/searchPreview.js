/**
 * Google-style search result preview. This is an ESTIMATE built from the
 * page's <title> and meta description using approximate pixel widths.
 * Google may rewrite titles and snippets, so it is never a guarantee of
 * what the real search result will look like.
 */

const NARROW = new Set("iljtfI.,:;'|!()[]/\\ ".split(''));
const WIDE = new Set('mwMW@%'.split(''));

function charWidth(ch, px) {
  const em = (() => {
    if (/[\u0980-\u09FF]/.test(ch)) return 0.62; // Bengali
    if (ch === ' ') return 0.28;
    if (NARROW.has(ch)) return 0.28;
    if (WIDE.has(ch)) return 0.88;
    if (/[A-Z]/.test(ch)) return 0.67;
    if (/[0-9]/.test(ch)) return 0.56;
    if (/[^\x00-\x7F]/.test(ch)) return 0.9;
    return 0.52;
  })();
  return em * px;
}

function textWidth(text, px) {
  let w = 0;
  for (const ch of text) w += charWidth(ch, px);
  return w;
}

function truncateToWidth(text, maxPx, px) {
  if (!text) return { text: '', truncated: false, width: 0 };
  if (textWidth(text, px) <= maxPx) return { text, truncated: false, width: Math.round(textWidth(text, px)) };
  let out = '';
  let w = 0;
  const ell = charWidth('…', px);
  for (const ch of text) {
    const cw = charWidth(ch, px);
    if (w + cw + ell > maxPx) break;
    out += ch; w += cw;
  }
  return { text: out.replace(/\s+\S*$/, '').trimEnd() + '…', truncated: true, width: Math.round(textWidth(text, px)) };
}

function displayUrl(url) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean).map((p) => decodeURIComponent(p));
    return `${u.protocol}//${u.hostname}${parts.length ? ' › ' + parts.join(' › ') : ''}`;
  } catch (e) { return url; }
}

function bodySnippet($) {
  const t = $('body').clone().find('script,style,noscript,nav,header,footer').remove().end().text().replace(/\s+/g, ' ').trim();
  return t.slice(0, 220);
}

function buildSearchPreviews(pages, limit = 10) {
  const out = [];
  for (const page of pages) {
    if (!page.html || page.statusCode !== 200) continue;
    const $ = page.dom();
    const title = ($('title').first().text() || '').replace(/\s+/g, ' ').trim();
    const description = ($('meta[name="description"]').attr('content') || '').replace(/\s+/g, ' ').trim();
    const generated = !description;
    const descSource = description || bodySnippet($);
    const titleDesk = truncateToWidth(title || '(no title)', 580, 20);
    const titleMob = truncateToWidth(title || '(no title)', 640, 20);
    const descDesk = truncateToWidth(descSource, 920, 14);
    const descMob = truncateToWidth(descSource, 680, 14);
    const meta = (sel) => ($(sel).attr('content') || '').replace(/\s+/g, ' ').trim();
    const ogImg = meta('meta[property="og:image"]');
    let ogImgAbs = ogImg; try { if (ogImg) ogImgAbs = new URL(ogImg, page.baseUrl).toString(); } catch (e) { /* keep */ }
    out.push({
      social: {
        siteName: meta('meta[property="og:site_name"]') || null,
        title: meta('meta[property="og:title"]') || null, description: meta('meta[property="og:description"]') || null,
        image: ogImgAbs || null, url: meta('meta[property="og:url"]') || null, type: meta('meta[property="og:type"]') || null,
        twitterCard: meta('meta[name="twitter:card"]') || null, twitterTitle: meta('meta[name="twitter:title"]') || null,
        twitterImage: meta('meta[name="twitter:image"]') || null,
      },
      url: page.url,
      displayUrl: displayUrl(page.baseUrl),
      title, description,
      desktop: { title: titleDesk.text, titleTruncated: titleDesk.truncated, description: descDesk.text, descriptionTruncated: descDesk.truncated },
      mobile: { title: titleMob.text, titleTruncated: titleMob.truncated, description: descMob.text, descriptionTruncated: descMob.truncated },
      descriptionIsGenerated: generated,
      titleMissing: !title,
      titleChars: title.length,
      descriptionChars: description.length,
    });
    if (out.length >= limit) break;
  }
  return out;
}

module.exports = { buildSearchPreviews, truncateToWidth, textWidth };
