/**
 * Domain & DNS health. DNS records are read from the resolver the server uses.
 * Domain expiry is looked up through RDAP (the public WHOIS replacement),
 * but not every registry or registrar publishes it reliably — when it is not
 * available the report says so instead of guessing.
 */
const dns = require('dns').promises;
const net = require('net');
const { makeIssue } = require('../engine/issueSchema');
const { fetchUrl } = require('../engine/http');

const SLD = new Set(['com', 'co', 'org', 'net', 'gov', 'edu', 'ac', 'mil', 'info', 'ltd', 'sch']);
function registrableDomain(host) {
  const parts = host.toLowerCase().split('.');
  if (parts.length <= 2) return host.toLowerCase();
  const last = parts[parts.length - 1]; const prev = parts[parts.length - 2];
  if (last.length === 2 && SLD.has(prev)) return parts.slice(-3).join('.');
  return parts.slice(-2).join('.');
}

async function safe(fn) {
  try { return await fn(); } catch (e) { return e && (e.code === 'ENODATA' || e.code === 'ENOTFOUND') ? [] : null; }
}

async function lookupDomainExpiry(domain) {
  const r = await fetchUrl(`https://rdap.org/domain/${domain}`, { timeout: 10000, maxRedirects: 5, headers: { Accept: 'application/rdap+json' } });
  if (!r.ok || r.status !== 200 || !r.data || typeof r.data !== 'object') {
    return { available: false, note: 'Expiry date not available for this domain. Not every registry or registrar publishes it through RDAP — check your registrar dashboard.' };
  }
  const events = Array.isArray(r.data.events) ? r.data.events : [];
  const exp = events.find((e) => /expiration/i.test(e.eventAction));
  if (!exp || !exp.eventDate) return { available: false, note: 'The registry did not include an expiry date.' };
  const expiresAt = new Date(exp.eventDate);
  return { available: true, expiresAt: expiresAt.toISOString(), daysLeft: Math.floor((expiresAt.getTime() - Date.now()) / 86400000) };
}

async function analyzeDns(startUrl, { resolver = dns, checkExpiry = true } = {}) {
  const issues = [];
  let host;
  try { host = new URL(startUrl).hostname; } catch (e) { return { issues, raw: { available: false } }; }
  if (net.isIP(host) || host === 'localhost') return { issues, raw: { available: false, note: 'DNS checks skipped for IP addresses and localhost.' } };

  const domain = registrableDomain(host);
  const [a, aaaa, ns, mx, txt, dmarc, caa] = await Promise.all([
    safe(() => resolver.resolve4(host)), safe(() => resolver.resolve6(host)),
    safe(() => resolver.resolveNs(domain)), safe(() => resolver.resolveMx(domain)),
    safe(() => resolver.resolveTxt(domain)), safe(() => resolver.resolveTxt(`_dmarc.${domain}`)),
    safe(() => (resolver.resolveCaa ? resolver.resolveCaa(domain) : [])),
  ]);
  const flat = (x) => (x || []).map((r) => (Array.isArray(r) ? r.join('') : r));
  const spf = flat(txt).find((t) => /^v=spf1/i.test(t)) || null;
  const dmarcRec = flat(dmarc).find((t) => /^v=DMARC1/i.test(t)) || null;
  const raw = {
    available: true, host, domain,
    a: a || [], aaaa: aaaa || [], nameservers: ns || [], mx: (mx || []).map((m) => m.exchange),
    spf: !!spf, dmarc: !!dmarcRec, caa: (caa || []).length > 0,
  };

  const add = (title, severity, evidence, explanation, location = 'DNS') =>
    issues.push(makeIssue({ category: 'Technical', title, severity, affectedUrl: startUrl, location, evidence, explanation }));

  if (raw.a.length === 0 && raw.aaaa.length === 0) add('Domain Does Not Resolve', 'critical', `No A/AAAA records found for ${host}.`, 'Visitors cannot reach a site whose name does not resolve.');
  if (ns !== null && raw.nameservers.length === 1) add('Only One Nameserver', 'medium', `Only ${raw.nameservers[0]} is listed for ${domain}.`, 'With a single nameserver, an outage there takes the whole domain offline. Two or more nameservers are recommended.');
  if (ns !== null && raw.nameservers.length === 0 && raw.a.length > 0) add('Nameservers Not Found for Domain', 'medium', `No NS records returned for ${domain}.`, 'The resolver could not list nameservers; this can indicate a delegation problem. It may also be a resolver limitation.');
  if (raw.a.length > 0 || raw.aaaa.length > 0) {
    const variant = host.startsWith('www.') ? host.slice(4) : `www.${host}`;
    if (domain === (host.startsWith('www.') ? host.slice(4) : host)) {
      const [va, v6] = await Promise.all([safe(() => resolver.resolve4(variant)), safe(() => resolver.resolve6(variant))]);
      const cname = await safe(() => (resolver.resolveCname ? resolver.resolveCname(variant) : []));
      raw.variantResolves = (va || []).length > 0 || (v6 || []).length > 0 || (cname || []).length > 0;
      if (!raw.variantResolves) add(`${variant} Does Not Resolve`, 'low', `No DNS record for ${variant}.`, 'Some visitors type or follow links with the other form of your domain; if it does not resolve they see an error.');
    }
  }
  if (ns !== null && raw.nameservers.length > 0 && raw.a.length > 0 && !raw.caa) add('No CAA Record', 'low', `${domain} has no CAA record.`, 'A CAA record limits which certificate authorities may issue SSL certificates for your domain, which makes mis-issued certificates less likely. Recommended, not required.');
  if (raw.mx.length > 0 && !raw.spf) add('Missing SPF Record', 'low', `${domain} has mail servers but no SPF record.`, 'SPF tells receiving servers which servers may send email for your domain. Without it your emails are more likely to land in spam or be spoofed.');
  if (raw.mx.length > 0 && !raw.dmarc) add('Missing DMARC Record', 'low', `No DMARC record at _dmarc.${domain}.`, 'DMARC protects your domain from email spoofing and is now required by major mailbox providers for bulk senders.');
  if (raw.mx.length === 0 && ns !== null && raw.nameservers.length > 0) add('No Email (MX) Records', 'low', `${domain} has no MX records.`, 'Email to addresses at this domain will not be delivered. Ignore this if you use a different domain for email.');

  if (checkExpiry && process.env.ALLOW_PRIVATE_URLS !== 'true') {
    raw.expiry = await lookupDomainExpiry(domain);
    if (raw.expiry.available) {
      const d = raw.expiry.daysLeft;
      const date = raw.expiry.expiresAt.slice(0, 10);
      if (d < 0) add('Domain Registration Expired', 'critical', `Registration expired on ${date}.`, 'An expired domain can be suspended or taken by someone else.', 'Domain registration');
      else if (d <= 14) add('Domain Expires Within 14 Days', 'critical', `Expires ${date} (${d} days).`, 'Renew now to avoid losing the website and email.', 'Domain registration');
      else if (d <= 30) add('Domain Expiring Soon', 'high', `Expires ${date} (${d} days).`, 'Renew soon; consider enabling auto-renew.', 'Domain registration');
      else if (d <= 60) add('Domain Expiring Within 60 Days', 'medium', `Expires ${date} (${d} days).`, 'Plan the renewal and check that the registrar has a valid payment method.', 'Domain registration');
    }
  } else {
    raw.expiry = { available: false, note: 'Expiry lookup skipped.' };
  }
  return { issues, raw };
}

module.exports = { analyzeDns, registrableDomain, lookupDomainExpiry };
