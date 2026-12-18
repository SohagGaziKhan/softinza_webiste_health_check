/**
 * Fix files: ready-to-use files and snippets generated from what the scan found.
 * They are STARTING POINTS built only from this scan (limited crawl): check them,
 * fill in the TODO parts, then add them to your site.
 */
const { textOf } = require('./pageState');

const xml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
const PRIVATE = ['/admin', '/wp-admin', '/cart', '/checkout', '/login', '/my-account', '/dashboard'];

function siteNameOf(home, host) {
  const $ = home.dom();
  const og = ($('meta[property="og:site_name"]').attr('content') || '').trim();
  if (og) return og;
  const t = ($('title').first().text() || '').trim();
  const parts = t.split(/\s[|–—-]\s/).map((x) => x.trim()).filter(Boolean);
  return (parts.length > 1 ? parts[parts.length - 1] : parts[0]) || host;
}
const cut = (t, n) => (t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);
function firstSentences(text, min = 70, max = 155) {
  const clean = text.replace(/\s+/g, ' ').trim();
  const sents = clean.split(/(?<=[.!?।])\s+/);
  let out = '';
  for (const s of sents) { if ((out + ' ' + s).trim().length > max) break; out = `${out} ${s}`.trim(); if (out.length >= min) break; }
  return out.length >= min ? out : cut(clean, max);
}

function buildFixFiles(result, pages) {
  const html = pages.filter((p) => p.html && p.statusCode === 200);
  if (!html.length) return {};
  const home = html[0];
  let origin = ''; let host = '';
  try { const u = new URL(home.baseUrl); origin = u.origin; host = u.hostname.replace(/^www\./, ''); } catch (e) { return {}; }
  const files = {};
  const site = siteNameOf(home, host);

  // ---------- sitemap.xml
  const urls = new Set();
  for (const p of html) {
    const $ = p.dom();
    const robots = ($('meta[name="robots" i]').attr('content') || '').toLowerCase();
    if (/noindex/.test(robots) || String(p.headers?.['x-robots-tag'] || '').includes('noindex')) continue;
    let u; try { u = new URL(p.baseUrl); } catch (e) { continue; }
    if (u.search || PRIVATE.some((x) => u.pathname.startsWith(x))) continue;
    u.hash = '';
    urls.add(u.toString());
  }
  files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generated from a scan on ${result.scannedAt.slice(0, 10)}: ${urls.size} page(s) found${result.crawlComplete ? '' : ' (the scan stopped at its page limit, so add any pages that are missing)'}. -->\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...urls].map((u) => `  <url><loc>${xml(u)}</loc></url>`).join('\n')}\n</urlset>\n`;

  // ---------- robots.txt
  const seenPrivate = PRIVATE.filter((x) => html.some((p) => p.internalLinks.some((l) => { try { return new URL(l).pathname.startsWith(x); } catch (e) { return false; } })));
  files['robots.txt'] = `User-agent: *\nAllow: /\n${seenPrivate.map((x) => `Disallow: ${x}`).join('\n')}${seenPrivate.length ? '\n' : ''}\nSitemap: ${origin}/sitemap.xml\n`;

  // ---------- structured data (Organization or LocalBusiness)
  const b = result.reports?.business;
  const $h = home.dom();
  const hasAddr = !!b?.contact?.address; const tel = b?.contact?.phones?.[0]; const mail = b?.contact?.emails?.[0];
  const schema = { '@context': 'https://schema.org', '@type': hasAddr && tel ? 'LocalBusiness' : 'Organization', name: site, url: `${origin}/` };
  const desc = ($h('meta[name="description"]').attr('content') || '').trim();
  if (desc) schema.description = desc;
  if (mail) schema.email = mail;
  if (tel) schema.telephone = tel;
  if (hasAddr) schema.address = { '@type': 'PostalAddress', streetAddress: 'TODO', addressLocality: 'TODO', addressCountry: 'TODO' };
  schema.logo = 'TODO: full https:// address of your logo image';
  if (b?.contact?.socialUrls?.length) schema.sameAs = b.contact.socialUrls;
  files['schema.json'] = `${JSON.stringify(schema, null, 2)}\n`;

  // ---------- head snippet for the homepage / index.html
  const h1 = ($h('h1').first().text() || '').replace(/\s+/g, ' ').trim();
  const title = ($h('title').first().text() || '').trim() || cut(`${h1 || site} | ${site}`, 60);
  const description = desc || firstSentences(textOf(home));
  files['head-snippet.html'] = `<!-- Paste inside <head>. Fill in the TODO values. For single-page apps (React/Vue) the safest place is the server HTML (index.html or a prerender step), not JavaScript. -->\n<title>${xml(title)}</title>\n<meta name="description" content="${xml(description)}">\n<link rel="canonical" href="${xml(origin)}/">\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="${xml(site)}">\n<meta property="og:title" content="${xml(title)}">\n<meta property="og:description" content="${xml(description)}">\n<meta property="og:url" content="${xml(origin)}/">\n<meta property="og:image" content="TODO: full https:// address of a 1200x630 image">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="${xml(title)}">\n<meta name="twitter:description" content="${xml(description)}">\n<meta name="twitter:image" content="TODO: same image address">\n<script type="application/ld+json">\n${JSON.stringify(schema, null, 2)}\n</script>\n`;

  // ---------- title / description suggestions
  const rows = [];
  for (const p of html) {
    const $ = p.dom();
    const t = ($('title').first().text() || '').trim(); const d = ($('meta[name="description"]').attr('content') || '').trim();
    const needT = !t || t.length < 25 || t.length > 65; const needD = !d || d.length < 70 || d.length > 160;
    if (!needT && !needD) continue;
    const heading = ($('h1').first().text() || '').replace(/\s+/g, ' ').trim();
    let path = '/'; try { path = new URL(p.baseUrl).pathname; } catch (e) { /* keep */ }
    rows.push(`### ${p.url}\n${needT ? `- Current title: ${t ? `"${t}" (${t.length} characters)` : '(none)'}\n- Suggested title: ${cut(`${heading || path.split('/').filter(Boolean).pop() || site} | ${site}`, 60)}\n` : ''}${needD ? `- Current description: ${d ? `"${d}" (${d.length} characters)` : '(none)'}\n- Suggested description: ${firstSentences(textOf(p))}\n` : ''}`);
  }
  files['meta-suggestions.md'] = `# Title and description suggestions\n\nBuilt automatically from each page's own text. Edit them so they are accurate and make people want to click. Titles: about 30–60 characters. Descriptions: about 70–160 characters.\n\n${rows.length ? rows.join('\n') : 'All scanned pages already have a title and description of a good length.'}\n`;
  return files;
}
module.exports = { buildFixFiles };
