/**
 * Safe HTTP helper used by every module that fetches URLs.
 *
 * Why it exists: the tool fetches addresses taken from other people's
 * websites (links, images, sitemap entries). Each of those hosts is checked
 * against private/loopback ranges before a request is made (SSRF guard),
 * and responses are size-limited. Redirects to literal private IPs or
 * "localhost" are blocked too. (DNS-rebinding is not fully covered; also
 * egress-filter at the network level in production.)
 */
const axios = require('axios');
const dns = require('dns').promises;
const net = require('net');
const { isPrivateIp } = require('./safety');

const USER_AGENT = 'SoftinzaHealthBot/1.0 (+https://softinza.com/bot)';
const hostCache = new Map(); // hostname -> { ok, at }
const HOST_TTL_MS = 5 * 60 * 1000;

function allowPrivate() {
  return process.env.ALLOW_PRIVATE_URLS === 'true';
}

function literalPrivate(hostname) {
  if (!hostname) return true;
  const h = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  return net.isIP(h) ? isPrivateIp(h) : false;
}

async function isPublicHost(hostname) {
  if (allowPrivate()) return true;
  const cached = hostCache.get(hostname);
  if (cached && Date.now() - cached.at < HOST_TTL_MS) return cached.ok;
  let ok = false;
  try { ok = !!(await resolvePublicHost(hostname)); } catch (e) { ok = false; }
  hostCache.set(hostname, { ok, at: Date.now() });
  return ok;
}

/** Return one validated public address to pin the following socket lookup. */
async function resolvePublicHost(hostname) {
  const h = hostname.replace(/^\[|\]$/g, '');
  if (allowPrivate()) return null;
  if (literalPrivate(h)) return null;
  if (net.isIP(h)) return { address: h, family: net.isIP(h) };
  const addrs = await dns.lookup(h, { all: true });
  const publicAddress = addrs.find((a) => !isPrivateIp(a.address));
  return publicAddress || null;
}

async function fetchUrl(url, opts = {}) {
  const {
    method = 'GET', timeout = 10000, headers = {}, maxRedirects = 5,
    maxContentLength = 2 * 1024 * 1024, decompress = true, responseType,
  } = opts;
  const started = Date.now();
  let currentUrl = url;
  let currentMethod = method;
  const redirectChain = [];
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    let u;
    try { u = new URL(currentUrl); } catch (e) { return { ok: false, error: 'Invalid URL' }; }
    if (!['http:', 'https:'].includes(u.protocol)) return { ok: false, error: 'Unsupported protocol' };
    const resolved = await resolvePublicHost(u.hostname);
    if (!allowPrivate() && !resolved) return { ok: false, error: 'Blocked: not a public host', blocked: true };
    const lookup = resolved ? (hostname, options, callback) => callback(null, resolved.address, resolved.family) : undefined;
    try {
      const resp = await axios.request({
        url: currentUrl, method: currentMethod, timeout, maxRedirects: 0, maxContentLength, maxBodyLength: maxContentLength,
        decompress, responseType, lookup,
        validateStatus: () => true,
        headers: { 'User-Agent': USER_AGENT, ...headers },
      });
      const location = resp.headers?.location;
      if (resp.status >= 300 && resp.status < 400 && location) {
        if (hop >= maxRedirects) return { ok: false, error: 'Too many redirects', redirectChain, timeMs: Date.now() - started };
        const next = new URL(location, currentUrl).toString();
        redirectChain.push({ from: currentUrl, to: next, status: resp.status });
        currentUrl = next;
        if ([301, 302, 303].includes(resp.status) && !['GET', 'HEAD'].includes(currentMethod)) currentMethod = 'GET';
        continue;
      }
      return { ok: true, status: resp.status, headers: resp.headers, data: resp.data, finalUrl: currentUrl, redirectChain, timeMs: Date.now() - started };
    } catch (e) {
      return { ok: false, error: e.code ? `${e.code}: ${e.message}` : e.message, redirectChain, timeMs: Date.now() - started };
    }
  }
  return { ok: false, error: 'Too many redirects', redirectChain, timeMs: Date.now() - started };
}

/** HEAD first; some servers reject HEAD, so fall back to a plain GET. */
async function probeUrl(url, opts = {}) {
  let r = await fetchUrl(url, { ...opts, method: 'HEAD' });
  if (!r.ok || [403, 405, 400, 501].includes(r.status)) {
    const g = await fetchUrl(url, { ...opts, method: 'GET', maxContentLength: 512 * 1024, responseType: 'stream' });
    if (g.ok && g.data && typeof g.data.destroy === 'function') g.data.destroy();
    if (g.ok || !r.ok) r = { ...g, data: undefined };
  }
  return r;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      try { results[i] = await fn(items[i], i); } catch (e) { results[i] = { error: e.message }; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

module.exports = { fetchUrl, probeUrl, mapLimit, isPublicHost, literalPrivate, resolvePublicHost, USER_AGENT };
