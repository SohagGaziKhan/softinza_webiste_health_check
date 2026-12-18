/**
 * Safety helpers for a PUBLIC scanning tool.
 *
 * A tool that fetches any URL a stranger types in can be abused to probe
 * private networks (SSRF), e.g. http://localhost or cloud metadata IPs.
 * validateTargetUrl blocks those by resolving the hostname and rejecting
 * private/loopback/link-local addresses.
 *
 * For local development/testing set ALLOW_PRIVATE_URLS=true.
 * Note: this does not fully defend against DNS-rebinding; a hardened
 * production deployment should also egress-filter at the network level.
 */

const dns = require('dns').promises;
const net = require('net');

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 10 || a === 127 || a === 0 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    // IPv4-mapped (::ffff:127.0.0.1) must be judged by its IPv4 part
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80');
  }
  return true;
}

async function validateTargetUrl(input) {
  let parsed;
  try {
    parsed = new URL(input);
  } catch (e) {
    return { ok: false, error: 'Please enter a valid URL including http:// or https://' };
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { ok: false, error: 'Only http and https URLs are supported.' };
  }
  if (process.env.ALLOW_PRIVATE_URLS === 'true') return { ok: true, url: parsed.toString() };

  try {
    const addresses = await dns.lookup(parsed.hostname, { all: true });
    if (addresses.length === 0 || addresses.some((a) => isPrivateIp(a.address))) {
      return { ok: false, error: 'That address is not a publicly reachable website.' };
    }
  } catch (e) {
    return { ok: false, error: 'Could not resolve that domain.' };
  }
  return { ok: true, url: parsed.toString() };
}

// Simple in-memory sliding-window limiter (per IP). Fine for one server
// instance; use Redis or similar if you ever run several.
const hits = new Map();
function rateLimit(key, { max = 5, windowMs = 10 * 60 * 1000 } = {}) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return { allowed: false, retryAfterSec: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(key, recent);
  return { allowed: true };
}

/**
 * Limit for starting scans. Configurable:
 *   SCAN_RATE_MAX         scans allowed per window per IP   (default 20)
 *   SCAN_RATE_WINDOW_MIN  window length in minutes          (default 10)
 * Requests from your own computer (127.0.0.1 / ::1) are not limited unless
 * RATE_LIMIT_LOCALHOST=true, so development is never blocked.
 */
const isLoopback = (ip) => /^(::1|127\.\d+\.\d+\.\d+|::ffff:127\.\d+\.\d+\.\d+)$/.test(String(ip || ''));
function scanRateLimit(ip) {
  if (isLoopback(ip) && process.env.RATE_LIMIT_LOCALHOST !== 'true') return { allowed: true };
  const max = parseInt(process.env.SCAN_RATE_MAX || '20', 10);
  const windowMs = (parseInt(process.env.SCAN_RATE_WINDOW_MIN || '10', 10) || 10) * 60 * 1000;
  return rateLimit(ip, { max, windowMs });
}

module.exports = { validateTargetUrl, rateLimit, scanRateLimit, isPrivateIp };
