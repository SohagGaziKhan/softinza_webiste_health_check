/**
 * Meta assets: Open Graph image really loads (and is big enough), favicon,
 * apple-touch-icon, web app manifest, security.txt.
 */
const { makeIssue } = require('../engine/issueSchema');
const { fetchUrl, probeUrl } = require('../engine/http');

/** Reads width/height from the first bytes of PNG, JPEG, GIF and WebP files. */
function imageDims(buf) {
  if (!buf || buf.length < 24) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return { type: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.toString('ascii', 0, 3) === 'GIF') return { type: 'gif', width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const k = buf.toString('ascii', 12, 16);
    if (k === 'VP8 ') return { type: 'webp', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (k === 'VP8L') { const b = buf.readUInt32LE(21); return { type: 'webp', width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 }; }
    if (k === 'VP8X') return { type: 'webp', width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i += 1; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { type: 'jpeg', height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

const abs = (href, base) => { try { return new URL(href, base).toString(); } catch (e) { return null; } };

async function analyzeMetaAssets(pages, origin) {
  const issues = []; const report = { ogImage: null, favicon: null, appleTouchIcon: false, manifest: null, securityTxt: false };
  const html = pages.filter((p) => p.html && p.statusCode === 200);
  if (!html.length) return { issues, report };
  const home = html[0]; const $ = home.dom();
  const add = (category, title, severity, location, evidence, explanation, affectedUrl = home.url) =>
    issues.push(makeIssue({ category, title, severity, affectedUrl, location, evidence, explanation }));

  // ---- Open Graph image (homepage + up to 2 other pages, each distinct image once)
  const seenOg = new Set();
  for (const pg of html.slice(0, 3)) {
    const og = (pg.dom()('meta[property="og:image"]').attr('content') || '').trim();
    if (!og || seenOg.has(og)) continue;
    seenOg.add(og);
    const isHome = pg === home;
    const loc = '<meta property="og:image">';
    const full = abs(og, pg.baseUrl);
    if (!/^https?:\/\//i.test(og)) add('Social', 'Open Graph Image URL Is Not Absolute', 'medium', loc, `og:image is "${og}". It must be a full https:// address.`, 'Social networks do not resolve relative image paths, so link previews will have no image.', pg.url);
    const r = full ? await fetchUrl(full, { timeout: 10000, maxContentLength: 3 * 1024 * 1024, responseType: 'arraybuffer' }) : { ok: false, error: 'Invalid URL' };
    const type = String(r.headers?.['content-type'] || '').split(';')[0];
    const info = { url: full, status: r.ok ? r.status : null, type: type || null };
    if (isHome) report.ogImage = info;
    if (!r.ok || r.status >= 400) add('Social', 'Open Graph Image Is Broken', 'high', loc, `${full} ${r.ok ? `returned HTTP ${r.status}` : `could not be loaded (${r.error})`}.`, 'Shared links will show no picture, which lowers clicks from social media and chat apps.', pg.url);
    else if (!/^image\//.test(type)) add('Social', 'Open Graph Image Is Not an Image', 'high', loc, `${full} returned content type "${type || 'unknown'}".`, 'The og:image address must point to an image file.', pg.url);
    else {
      const bytes = r.data ? r.data.byteLength : 0; const dims = imageDims(Buffer.from(r.data || []));
      Object.assign(info, { bytes, width: dims?.width || null, height: dims?.height || null });
      if (dims && dims.width < 600) add('Social', 'Open Graph Image Too Small', 'medium', loc, `Image is ${dims.width}×${dims.height}px. Social networks want at least 600×315, ideally 1200×630.`, 'Small images are shown as tiny thumbnails or not at all.', pg.url);
      else if (dims && dims.width < 1200) add('Social', 'Open Graph Image Could Be Larger', 'low', loc, `Image is ${dims.width}×${dims.height}px; 1200×630 gives the best preview.`, 'A larger image makes a bigger, sharper preview card.', pg.url);
      if (bytes > 5 * 1024 * 1024) add('Social', 'Open Graph Image Very Large', 'low', loc, `Image is ${(bytes / 1048576).toFixed(1)} MB.`, 'Some platforms ignore images above about 5 MB.', pg.url);
    }
  }

  // ---- favicon / apple-touch-icon
  const icons = $('link[rel~="icon"]').toArray().map((e) => abs($(e).attr('href'), home.baseUrl)).filter(Boolean);
  const targets = icons.length ? icons.slice(0, 2) : [`${origin}/favicon.ico`];
  let okIcon = false; const badIcons = [];
  for (const u of targets) { const r = await probeUrl(u, { timeout: 8000 }); if (r.ok && r.status < 400 && /image|icon/i.test(String(r.headers?.['content-type'] || ''))) okIcon = true; else badIcons.push(`${u} (${r.ok ? `HTTP ${r.status}` : r.error})`); }
  report.favicon = { found: okIcon, checked: targets };
  if (!okIcon) add('Technical', 'Favicon Is Missing or Broken', 'low', '<link rel="icon">', `Favicon request failed: ${badIcons.join('; ')}.`, 'The small icon in browser tabs, bookmarks and search results will be blank or a default globe, which looks unfinished.');
  report.appleTouchIcon = $('link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]').length > 0;
  if (!report.appleTouchIcon) add('Technical', 'No Apple Touch Icon', 'low', '<head>', 'No apple-touch-icon link was found.', 'iPhones and iPads use it when someone adds your site to their home screen.');

  // ---- manifest
  const mHref = $('link[rel="manifest"]').attr('href');
  if (mHref) {
    const mu = abs(mHref, home.baseUrl); const r = await fetchUrl(mu, { timeout: 8000, responseType: 'text' });
    report.manifest = { url: mu, found: r.ok && r.status === 200, valid: false };
    if (!r.ok || r.status !== 200) add('Technical', 'Web App Manifest Not Found', 'low', '<link rel="manifest">', `${mu} ${r.ok ? `returned HTTP ${r.status}` : 'could not be loaded'}.`, 'The page links to a manifest that does not load.');
    else {
      try { const j = JSON.parse(r.data); report.manifest.valid = true; if (!j.name && !j.short_name) add('Technical', 'Web App Manifest Incomplete', 'low', 'manifest.json', 'No "name" or "short_name".', 'Installable apps need a name.'); else if (!Array.isArray(j.icons) || !j.icons.length) add('Technical', 'Web App Manifest Incomplete', 'low', 'manifest.json', 'No "icons" listed.', 'Installable apps need icons.'); }
      catch (e) { add('Technical', 'Web App Manifest Is Invalid', 'low', 'manifest.json', `Manifest is not valid JSON: ${e.message}`, 'Browsers ignore an invalid manifest.'); }
    }
  }

  // ---- security.txt
  for (const p of ['/.well-known/security.txt', '/security.txt']) {
    const r = await fetchUrl(`${origin}${p}`, { timeout: 6000, responseType: 'text', maxContentLength: 100 * 1024 });
    if (r.ok && r.status === 200 && /^\s*contact:/im.test(String(r.data))) { report.securityTxt = true; break; }
  }
  if (!report.securityTxt) add('Security', 'No security.txt File', 'low', '/.well-known/security.txt', 'No security.txt with a Contact line was found.', 'It tells security researchers how to report a problem to you. This is a recommendation, not a requirement.');
  return { issues, report };
}
module.exports = { analyzeMetaAssets, imageDims };
