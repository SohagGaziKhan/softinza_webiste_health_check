/**
 * Font & Resource Audit — fonts, render-blocking resources and unnecessary
 * resource loading, based on the page's HTML. (Real render-blocking numbers
 * come from PageSpeed when an API key is set; this is a static check.)
 */
const { makeIssue } = require('../engine/issueSchema');
const { stripWww } = require('../engine/crawler');

function hostOf(url, base) {
  try { return new URL(url, base).hostname; } catch (e) { return null; }
}

function analyzeResources(pages) {
  const issues = [];
  const html = pages.filter((p) => p.html && p.statusCode === 200);
  const report = { fontFamilies: [], fontFiles: 0, thirdPartyHosts: [], scripts: 0, stylesheets: 0, renderBlockingScripts: 0, perPage: [] };
  if (!html.length) return { issues, report };

  const add = (page, title, severity, location, evidence, explanation) =>
    issues.push(makeIssue({ category: 'Resources', title, severity, affectedUrl: page.url, location, evidence, explanation }));

  html.forEach((page, idx) => {
    const $ = page.dom();
    const siteHost = stripWww(hostOf(page.baseUrl, page.baseUrl));
    const scripts = $('script[src]').toArray();
    const sheets = $('link[rel="stylesheet"]').toArray();
    const inlineCss = $('style').map((_, e) => $(e).html() || '').get().join('\n');

    // --- render-blocking scripts in <head>
    const blocking = $('head script[src]').filter((_, e) => {
      const el = $(e);
      return !el.attr('async') && !el.attr('defer') && (el.attr('type') || '').toLowerCase() !== 'module';
    }).toArray();
    if (blocking.length) {
      add(page, 'Render-Blocking Scripts in <head>', blocking.length >= 4 ? 'high' : 'medium', '<head>',
        `${blocking.length} script(s) without async/defer, e.g. ${blocking.slice(0, 2).map((e) => $(e).attr('src')).join(', ')}.`,
        'The browser must download and run these scripts before it can show the page, delaying first paint.');
    }

    // --- stylesheets / scripts count
    if (sheets.length > 6) add(page, 'Many Separate Stylesheets', 'low', '<link rel="stylesheet">', `${sheets.length} stylesheets are loaded.`, 'Each stylesheet is a separate request that blocks rendering; combining or inlining critical CSS is faster.');
    if (scripts.length > 15) add(page, 'Too Many Script Files', 'medium', '<script src>', `${scripts.length} external scripts are loaded.`, 'Every script adds download, parse and execution time, especially on mobile devices.');
    if (/@import\s+(url\()?['"]?/i.test(inlineCss) || $('link[rel="stylesheet"][href*="@import"]').length) {
      add(page, 'CSS @import Used', 'low', '<style>', 'An @import rule was found in inline CSS.', '@import makes the browser fetch CSS one file at a time, delaying rendering. Use <link> tags instead.');
    }
    const inlineScriptBytes = $('script:not([src])').map((_, e) => ($(e).html() || '').length).get().reduce((a, b) => a + b, 0);
    if (inlineScriptBytes > 100 * 1024) add(page, 'Large Inline Scripts', 'low', 'Inline <script>', `${Math.round(inlineScriptBytes / 1024)} KB of inline JavaScript.`, 'Large inline scripts bloat the HTML and cannot be cached separately.');

    // --- duplicated libraries
    const jq = scripts.filter((e) => /jquery(-\d|\.min|\.js)|jquery[/@]/i.test($(e).attr('src') || '') && !/migrate|ui/i.test($(e).attr('src') || ''));
    if (jq.length > 1) add(page, 'jQuery Loaded More Than Once', 'low', '<script src>', `${jq.length} jQuery files: ${jq.map((e) => $(e).attr('src')).join(', ')}.`, 'Loading the same library twice wastes bandwidth and can cause conflicts.');

    // --- fonts
    const families = new Set(); const fontFileUrls = new Set();
    let googleFontsNoSwap = false; let googleFonts = false; let hasPreconnect = false; let faceNoDisplay = false;
    $('link[href*="fonts.googleapis.com"]').each((_, e) => {
      googleFonts = true;
      const href = $(e).attr('href') || '';
      if (!/display=swap|display=optional|display=fallback/i.test(href)) googleFontsNoSwap = true;
      const fam = [...href.matchAll(/family=([^&:]+)/g)].map((m) => decodeURIComponent(m[1]).replace(/\+/g, ' ').trim());
      fam.forEach((f) => families.add(f));
    });
    $('link[rel="preconnect"], link[rel="dns-prefetch"]').each((_, e) => { if (/fonts\.g(oogleapis|static)\.com/.test($(e).attr('href') || '')) hasPreconnect = true; });
    $('link[href*=".woff"], link[href*=".ttf"], link[href*=".otf"]').each((_, e) => fontFileUrls.add($(e).attr('href')));
    for (const m of inlineCss.matchAll(/@font-face\s*{[^}]*}/gi)) {
      const fam = (m[0].match(/font-family\s*:\s*['"]?([^;'"]+)/i) || [])[1];
      if (fam) families.add(fam.trim());
      for (const u of m[0].matchAll(/url\(['"]?([^'")]+\.(woff2?|ttf|otf)[^'")]*)/gi)) fontFileUrls.add(u[1]);
      if (!/font-display/i.test(m[0])) faceNoDisplay = true;
    }
    $('link[href*="font-awesome"], link[href*="fontawesome"], link[href*="bootstrap-icons"], link[href*="material-icons"], link[href*="icon"][rel="stylesheet"]').each((_, e) => families.add('icon font (' + ($(e).attr('href') || '').split('/').pop().split('?')[0] + ')'));

    if (families.size > 3) add(page, 'Too Many Font Families', 'medium', 'Fonts', `${families.size} font families: ${[...families].slice(0, 6).join(', ')}.`, 'Each font family/weight is another file to download. Most sites need two at most.');
    if (googleFonts && !hasPreconnect) add(page, 'Google Fonts Without Preconnect', 'low', '<head>', 'Google Fonts are used but no preconnect hint to fonts.gstatic.com was found.', 'A preconnect hint lets the browser open the connection earlier, so fonts appear sooner.');
    if ((googleFonts && googleFontsNoSwap) || faceNoDisplay) add(page, 'Fonts Without font-display: swap', 'low', 'Fonts', 'Font loading does not set font-display (swap/optional/fallback).', 'Without it, text may stay invisible until the font file arrives (flash of invisible text).');
    if (fontFileUrls.size > 6) add(page, 'Many Font Files Loaded', 'medium', 'Fonts', `${fontFileUrls.size} font files are referenced.`, 'Loading many font files delays text rendering. Subset fonts or drop unused weights.');

    // --- third-party hosts
    const hosts = new Set();
    [...scripts.map((e) => $(e).attr('src')), ...sheets.map((e) => $(e).attr('href')), ...$('img[src], iframe[src]').map((_, e) => $(e).attr('src')).get()]
      .forEach((u) => { const h = u && !u.startsWith('data:') ? hostOf(u, page.baseUrl) : null; if (h && stripWww(h) !== siteHost) hosts.add(h); });
    if (hosts.size > 8) add(page, 'Many Third-Party Hosts', 'medium', 'External resources', `Resources are loaded from ${hosts.size} outside hosts, e.g. ${[...hosts].slice(0, 4).join(', ')}.`, 'Each extra host needs its own DNS lookup and connection, and any one of them can slow or break your page.');
    const insecure = [...scripts.map((e) => $(e).attr('src')), ...sheets.map((e) => $(e).attr('href'))].filter((u) => u && /^http:\/\//i.test(u));
    if (insecure.length && /^https:/i.test(page.baseUrl)) add(page, 'Insecure (HTTP) Scripts or Styles on HTTPS Page', 'high', '<script>/<link>', `${insecure.length} resource(s) loaded over HTTP, e.g. ${insecure[0]}.`, 'Browsers block or warn about insecure resources on secure pages, which can break functionality.');

    report.perPage.push({ url: page.url, scripts: scripts.length, stylesheets: sheets.length, renderBlockingScripts: blocking.length, thirdPartyHosts: hosts.size, fontFamilies: families.size });
    if (idx === 0) {
      report.fontFamilies = [...families]; report.fontFiles = fontFileUrls.size; report.thirdPartyHosts = [...hosts];
      report.scripts = scripts.length; report.stylesheets = sheets.length; report.renderBlockingScripts = blocking.length;
    }
  });
  return { issues, report };
}

module.exports = { analyzeResources };
