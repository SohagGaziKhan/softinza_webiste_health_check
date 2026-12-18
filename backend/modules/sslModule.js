/**
 * SSL certificate check — validity, expiry, trust chain, hostname match.
 * Connects directly with TLS (no external service needed).
 */
const tls = require('tls');
const net = require('net');
const { makeIssue } = require('../engine/issueSchema');
const { isPublicHost } = require('../engine/http');

function getCertificate(host, port = 443, timeoutMs = 8000) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; try { socket.destroy(); } catch (e) { /* ignore */ } resolve(v); } };
    const socket = tls.connect({
      host, port, servername: net.isIP(host) ? undefined : host, rejectUnauthorized: false, timeout: timeoutMs,
    }, () => {
      const cert = socket.getPeerCertificate();
      done({
        ok: true, cert, authorized: socket.authorized, authError: socket.authorizationError ? String(socket.authorizationError.message || socket.authorizationError) : null,
        protocol: socket.getProtocol(),
        hostnameError: cert && cert.subject ? (tls.checkServerIdentity(host, cert) || null) : null,
      });
    });
    socket.on('timeout', () => done({ ok: false, error: 'Connection timed out' }));
    socket.on('error', (e) => done({ ok: false, error: e.message }));
  });
}

/** Tries a handshake restricted to the given TLS versions. Resolves { ok, protocol }. */
function probeTls(host, port, opts, timeoutMs = 6000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; try { socket.destroy(); } catch (e) { /* ignore */ } resolve(v); } };
    let socket;
    try {
      socket = tls.connect({ host, port, servername: net.isIP(host) ? undefined : host, rejectUnauthorized: false, timeout: timeoutMs, ...opts }, () => finish({ ok: true, protocol: socket.getProtocol() }));
    } catch (e) { return resolve({ ok: false, error: e.message }); }
    socket.on('timeout', () => finish({ ok: false, error: 'timeout' }));
    socket.on('error', (e) => finish({ ok: false, error: e.message }));
  });
}

async function analyzeSsl(startUrl) {
  const issues = [];
  let u;
  try { u = new URL(startUrl); } catch (e) { return { issues, raw: { available: false } }; }
  if (u.protocol !== 'https:') return { issues, raw: { available: false, note: 'Site is not served over HTTPS (reported separately).' } };
  if (!(await isPublicHost(u.hostname))) return { issues, raw: { available: false, note: 'Host not public.' } };

  const port = u.port ? parseInt(u.port, 10) : 443;
  const r = await getCertificate(u.hostname, port);
  if (!r.ok || !r.cert || !r.cert.valid_to) {
    return { issues, raw: { available: false, note: `Certificate could not be read (${r.error || 'no certificate'}).` } };
  }
  const validTo = new Date(r.cert.valid_to);
  const validFrom = new Date(r.cert.valid_from);
  const daysLeft = Math.floor((validTo.getTime() - Date.now()) / 86400000);
  const raw = {
    available: true,
    subject: r.cert.subject?.CN || null,
    issuer: r.cert.issuer?.O || r.cert.issuer?.CN || null,
    validFrom: validFrom.toISOString(), validTo: validTo.toISOString(), daysLeft,
    protocol: r.protocol, trusted: r.authorized, authError: r.authError,
    altNames: (r.cert.subjectaltname || '').split(',').map((s) => s.trim().replace(/^DNS:/, '')).filter(Boolean).slice(0, 12),
  };

  const add = (title, severity, evidence, explanation) =>
    issues.push(makeIssue({ category: 'Security', title, severity, affectedUrl: startUrl, location: 'SSL certificate', evidence, explanation }));

  if (daysLeft < 0) {
    add('SSL Certificate Expired', 'critical', `Expired ${Math.abs(daysLeft)} day(s) ago (${validTo.toISOString().slice(0, 10)}).`, 'Browsers show a full-page security warning, and most visitors will leave. Search engines may also drop the site.');
  } else if (daysLeft <= 7) {
    add('SSL Certificate Expires Within 7 Days', 'critical', `Expires in ${daysLeft} day(s) (${validTo.toISOString().slice(0, 10)}).`, 'If it expires, visitors will see a security warning and the site will appear broken.');
  } else if (daysLeft <= 14) {
    add('SSL Certificate Expiring Soon', 'high', `Expires in ${daysLeft} days (${validTo.toISOString().slice(0, 10)}).`, 'Renew before it expires to avoid a security warning for visitors. Check that automatic renewal works.');
  } else if (daysLeft <= 30) {
    add('SSL Certificate Expiring Soon', 'medium', `Expires in ${daysLeft} days (${validTo.toISOString().slice(0, 10)}).`, 'Plan the renewal now and check that automatic renewal is working.');
  }

  const expiredErr = r.authError && /expired/i.test(r.authError);
  const nameErr = (r.hostnameError && r.hostnameError.message) || (r.authError && /altname|hostname/i.test(r.authError) ? r.authError : null);
  if (nameErr) {
    add('SSL Certificate Does Not Match the Domain', 'critical', nameErr, 'The certificate was issued for a different domain name, so browsers show a security warning.');
  } else if (!r.authorized && !expiredErr) {
    const self = /self[- ]signed|SELF_SIGNED/i.test(r.authError || '');
    add(self ? 'Self-Signed SSL Certificate' : 'SSL Certificate Not Trusted', 'critical', r.authError || 'Certificate chain could not be verified.',
      self ? 'Self-signed certificates are not trusted by browsers, which show a security warning.' : 'The certificate chain is incomplete or issued by an untrusted authority; browsers may warn visitors. A missing intermediate certificate is a common cause.');
  }
  // which protocol versions does the server accept? (TLS 1.3 = modern, TLS 1.0/1.1 = deprecated)
  const [t13, legacy] = await Promise.all([
    probeTls(u.hostname, port, { minVersion: 'TLSv1.3', maxVersion: 'TLSv1.3' }),
    probeTls(u.hostname, port, { minVersion: 'TLSv1', maxVersion: 'TLSv1.1', ciphers: 'DEFAULT@SECLEVEL=0' }),
  ]);
  raw.tls13 = t13.ok; raw.legacyAccepted = legacy.ok;
  if (!t13.ok && !legacy.ok) add('TLS 1.3 Not Supported', 'low', `The server did not accept a TLS 1.3 connection (it negotiated ${r.protocol}).`, 'TLS 1.3 is faster and removes older weak options. Most modern servers support it; enable it in the web server or CDN settings.');
  if (legacy.ok) add('Outdated TLS Versions Accepted', 'high', `The server completed a handshake using ${legacy.protocol} (TLS 1.0/1.1).`, 'TLS 1.0 and 1.1 are deprecated and have known weaknesses; modern browsers no longer use them. Disable them and keep TLS 1.2 and 1.3.');
  if (r.protocol && /TLSv1(\.0|\.1)?$/.test(r.protocol) && r.protocol !== 'TLSv1.2' && r.protocol !== 'TLSv1.3') {
    add('Outdated TLS Version', 'high', `Negotiated ${r.protocol}.`, 'TLS 1.0 and 1.1 are deprecated and blocked by modern browsers.');
  }
  return { issues, raw };
}

module.exports = { analyzeSsl, getCertificate };
