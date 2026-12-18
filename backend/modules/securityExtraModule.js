/**
 * Extra defensive checks (read-only, passive):
 *  - clickjacking protection (X-Frame-Options or CSP frame-ancestors)
 *  - weak HSTS policy (short max-age)
 *  - third-party library scripts loaded without Subresource Integrity (SRI)
 *  - forms that submit to plain HTTP, password fields on non-HTTPS pages
 */
const { makeIssue } = require('../engine/issueSchema');
const { stripWww } = require('../engine/crawler');

// Tag managers / analytics change their code on purpose, so SRI cannot be used for them.
const NO_SRI = /googletagmanager|google-analytics|connect\.facebook|googleadservices|doubleclick|clarity\.ms|hotjar|fonts\.googleapis|fonts\.gstatic|recaptcha|gstatic\.com\/recaptcha|js\.stripe|checkout\.stripe|paypal|tawk\.to|intercom|crisp\.chat|tidio|livechat|hs-scripts|segment\.com|cdn\.shopify/i;
const CDN_LIB = /cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|code\.jquery\.com|stackpath\.bootstrapcdn\.com|maxcdn\.bootstrapcdn\.com|cdn\.tailwindcss\.com|ajax\.googleapis\.com|use\.fontawesome\.com|kit\.fontawesome\.com/i;

function analyzeSecurityExtra(pages) {
  const issues = [];
  const html = pages.filter((p) => p.html && p.statusCode === 200);
  if (!html.length) return { issues };
  const home = html[0];
  const add = (page, title, severity, location, evidence, explanation) =>
    issues.push(makeIssue({ category: 'Security', title, severity, affectedUrl: page.url, location, evidence, explanation }));
  const h = home.headers || {};
  const isHttps = /^https:/i.test(home.baseUrl);

  const csp = String(h['content-security-policy'] || '');
  if (!h['x-frame-options'] && !/frame-ancestors/i.test(csp)) {
    add(home, 'Missing Clickjacking Protection', 'medium', 'Response headers', 'Neither X-Frame-Options nor a CSP "frame-ancestors" rule was found.', 'Without it, another website can load your pages inside an invisible frame and trick visitors into clicking buttons they cannot see (clickjacking).');
  }
  const hsts = String(h['strict-transport-security'] || '');
  if (isHttps && hsts) {
    const age = parseInt((hsts.match(/max-age=(\d+)/i) || [])[1] || '0', 10);
    if (age < 15552000) add(home, 'Weak HSTS Policy', 'low', 'Strict-Transport-Security', `max-age is ${age} seconds (${Math.round(age / 86400)} days). At least 6 months is recommended, 1 year is common.`, 'A short HSTS lifetime lets browsers forget that the site must use HTTPS, which weakens the protection.');
  }

  for (const page of html) {
    const $ = page.dom(); const siteHost = (() => { try { return stripWww(new URL(page.baseUrl).hostname); } catch (e) { return ''; } })();
    const pageHttps = /^https:/i.test(page.baseUrl);

    const noSri = [];
    $('script[src], link[rel="stylesheet"][href]').each((_, el) => {
      const src = $(el).attr('src') || $(el).attr('href') || '';
      let u; try { u = new URL(src, page.baseUrl); } catch (e) { return; }
      if (stripWww(u.hostname) === siteHost || !CDN_LIB.test(u.hostname + u.pathname) || NO_SRI.test(u.href)) return;
      if (!$(el).attr('integrity')) noSri.push(u.href);
    });
    if (noSri.length) add(page, 'Third-Party Scripts Without Integrity (SRI)', 'low', '<script>/<link>', `${noSri.length} library file(s) from a public CDN have no integrity attribute, e.g. ${noSri[0]}.`, 'If the CDN is hacked, every visitor receives the tampered file. An integrity hash makes the browser refuse a changed file.');

    if (pageHttps) {
      const bad = $('form[action]').toArray().map((f) => $(f).attr('action') || '').filter((a) => /^http:\/\//i.test(a));
      if (bad.length) add(page, 'Form Submits to an Insecure (HTTP) Address', 'high', '<form action>', `${bad.length} form(s) send data to plain HTTP, e.g. ${bad[0]}.`, 'Anything typed into the form (emails, passwords) can be read by anyone on the network.');
    }
    if (!pageHttps && $('input[type="password"]').length) add(page, 'Password Field on a Non-HTTPS Page', 'critical', '<input type="password">', 'A password field is shown on a page served over plain HTTP.', 'Passwords typed on an HTTP page travel unencrypted and can be stolen on public Wi-Fi.');
  }
  return { issues };
}
module.exports = { analyzeSecurityExtra };
