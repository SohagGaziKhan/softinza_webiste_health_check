/**
 * Cookie audit: flags (Secure / HttpOnly / SameSite) and tracking cookies.
 * Sources: Set-Cookie headers of the pages the scanner fetched, plus — when the
 * deep browser check ran — the cookies the browser actually holds right after
 * the first page load (before anyone clicked "accept"). Not legal advice.
 */
const { makeIssue } = require('../engine/issueSchema');

const TRACKER = /^(_ga|_gid|_gat|_gcl_|__utm|_fbp|_fbc|_hj|_clck|_clsk|ajs_|mp_|hubspotutk|__hstc|__hssc|__hssrc|IDE$|fr$|_uet|_tt_|li_|MUID|_pin_|_scid|__gads|__gpi)/i;
const SESSION = /(sess|sid$|^sid|auth|token|jwt|login|csrf|xsrf|remember)/i;

function parseSetCookie(str) {
  const parts = String(str).split(';').map((x) => x.trim());
  const [name, ...v] = parts[0].split('=');
  const attrs = parts.slice(1).join(';').toLowerCase();
  const ss = (attrs.match(/samesite=(lax|strict|none)/) || [])[1] || null;
  const maxAge = (attrs.match(/max-age=(-?\d+)/) || [])[1];
  return { name: name.trim(), value: v.join('='), secure: /(^|;)\s*secure/.test(attrs), httpOnly: /(^|;)\s*httponly/.test(attrs), sameSite: ss, expiresInDays: maxAge !== undefined ? Math.round(parseInt(maxAge, 10) / 86400) : null, source: 'header' };
}

function headerCookies(page) {
  const raw = page?.headers?.['set-cookie'];
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : String(raw).split(/\n/);
  return list.filter(Boolean).map(parseSetCookie);
}

function analyzeCookies(pages, browserCookies = []) {
  const home = pages.find((p) => p.html) || pages[0];
  const url = home?.url || '';
  let host = ''; let https = false;
  try { const u = new URL(home.baseUrl || url); host = u.hostname.replace(/^www\./, ''); https = u.protocol === 'https:'; } catch (e) { /* ignore */ }

  const map = new Map();
  headerCookies(home).forEach((c) => map.set(c.name, { ...c, domain: host }));
  for (const c of browserCookies) {
    const prev = map.get(c.name); // the server's own header shows what was REALLY set (Chrome silently treats a missing SameSite as Lax)
    map.set(c.name, {
      name: c.name, domain: String(c.domain || '').replace(/^\./, ''), secure: !!c.secure, httpOnly: !!c.httpOnly,
      sameSite: prev ? prev.sameSite : (c.sameSite ? String(c.sameSite).toLowerCase() : null),
      expiresInDays: c.expires && c.expires > 0 ? Math.round((c.expires * 1000 - Date.now()) / 86400000) : null, source: 'browser',
    });
  }
  const cookies = [...map.values()].map((c) => ({
    ...c, firstParty: !c.domain || c.domain.endsWith(host) || host.endsWith(c.domain),
    category: TRACKER.test(c.name) ? 'tracking' : SESSION.test(c.name) ? 'session / security' : 'other',
  }));
  const report = { count: cookies.length, browserChecked: browserCookies.length > 0 || false, cookies: cookies.slice(0, 40) };
  const issues = [];
  const add = (category, title, severity, evidence, explanation) => issues.push(makeIssue({ category, title, severity, affectedUrl: url, location: 'Cookies', evidence, explanation }));
  const names = (list) => list.slice(0, 5).map((c) => c.name).join(', ') + (list.length > 5 ? ` (+${list.length - 5} more)` : '');

  if (https) {
    const noSecure = cookies.filter((c) => !c.secure);
    if (noSecure.length) add('Security', 'Cookie Without Secure Flag', noSecure.some((c) => SESSION.test(c.name)) ? 'medium' : 'low', `${noSecure.length} cookie(s) can be sent over plain HTTP: ${names(noSecure)}.`, 'Without the Secure flag a cookie can leak on an insecure connection.');
  }
  const noHttpOnly = cookies.filter((c) => SESSION.test(c.name) && !c.httpOnly && c.firstParty);
  if (noHttpOnly.length) add('Security', 'Session Cookie Without HttpOnly', 'medium', `${names(noHttpOnly)} can be read by JavaScript.`, 'If an attacker injects a script, an HttpOnly flag stops it from stealing the session cookie.');
  const noSameSite = cookies.filter((c) => !c.sameSite && c.firstParty);
  if (noSameSite.length) add('Security', 'Cookie Without SameSite Attribute', 'low', `${names(noSameSite)} do not set SameSite.`, 'SameSite limits when cookies are sent from other sites and reduces cross-site request forgery risk.');
  const badNone = cookies.filter((c) => c.sameSite === 'none' && !c.secure);
  if (badNone.length) add('Security', 'SameSite=None Cookie Without Secure', 'medium', `${names(badNone)} use SameSite=None without Secure; browsers reject these.`, 'SameSite=None requires the Secure flag.');
  const trackers = cookies.filter((c) => c.category === 'tracking' && c.source === 'browser');
  if (trackers.length) add('Business', 'Tracking Cookies Set Before Any Consent', 'medium', `${trackers.length} tracking cookie(s) were present right after the first page load, before any consent choice: ${names(trackers)}.`, 'Many jurisdictions (for example the EU/UK) require consent before non-essential tracking. Whether this applies to you depends on your audience — confirm with a legal professional. This tool does not certify compliance.');
  return { issues, report };
}
module.exports = { analyzeCookies, parseSetCookie };
