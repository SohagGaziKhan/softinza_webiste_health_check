/**
 * Publicly exposed sensitive information — basic, passive signals only.
 * Requests a handful of well-known paths and checks that the RESPONSE
 * CONTENT really looks like a sensitive file (so soft-404 pages do not
 * trigger false alarms). File contents are never stored or shown.
 * This is not a penetration test.
 */
const { makeIssue } = require('../engine/issueSchema');
const { fetchUrl, mapLimit } = require('../engine/http');

const PROBES = [
  { path: '/.env', title: 'Environment File (.env) Publicly Accessible', severity: 'critical', test: (b) => /^[A-Z][A-Z0-9_]{2,}\s*=\s*\S+/m.test(b) && !/<html/i.test(b), why: 'These files usually hold database passwords and API keys. Anyone can download them.' },
  { path: '/.git/config', group: 'git', title: 'Git Repository Publicly Accessible', severity: 'critical', test: (b) => /\[core\]/.test(b), why: 'An exposed .git folder lets anyone download your source code and its history, often including secrets.' },
  { path: '/.git/HEAD', group: 'git', title: 'Git Repository Publicly Accessible', severity: 'critical', test: (b) => /^ref:\s*refs\//.test(b.trim()), why: 'An exposed .git folder lets anyone download your source code and its history, often including secrets.' },
  { path: '/wp-config.php.bak', title: 'Configuration Backup File Publicly Accessible', severity: 'critical', test: (b) => /DB_PASSWORD|DB_NAME/.test(b), why: 'Backup copies of config files are served as plain text and reveal database credentials.' },
  { path: '/phpinfo.php', title: 'phpinfo() Page Publicly Accessible', severity: 'high', test: (b) => /PHP Version|phpinfo\(\)/i.test(b), why: 'phpinfo reveals server paths, versions and settings that help attackers.' },
  { path: '/.DS_Store', title: '.DS_Store File Publicly Accessible', severity: 'medium', test: (b) => b.startsWith('\u0000\u0000\u0000\u0001Bud1'), why: 'This macOS file lists the names of files and folders on the server.' },
  { path: '/server-status', title: 'Apache Server Status Page Publicly Accessible', severity: 'medium', test: (b) => /Apache Server Status/i.test(b), why: 'It exposes live request data and internal URLs.' },
  { path: '/uploads/', title: 'Directory Listing Enabled', severity: 'medium', test: (b) => /<title>\s*Index of \//i.test(b), why: 'Directory listings let anyone browse and download every file in the folder.' },
  { path: '/backup/', title: 'Directory Listing Enabled', severity: 'medium', test: (b) => /<title>\s*Index of \//i.test(b), why: 'Directory listings let anyone browse and download every file in the folder.' },
  { path: '/backup.zip', title: 'Backup Archive Publicly Accessible', severity: 'high', binary: true, why: 'Site backups contain source code and data, and can be downloaded by anyone.' },
];

const SECRET_PATTERNS = [
  ['AWS access key', /AKIA[0-9A-Z]{16}/],
  ['Private key block', /-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['Stripe live secret key', /sk_live_[0-9a-zA-Z]{20,}/],
  ['Slack token', /xox[baprs]-[0-9A-Za-z-]{10,}/],
  ['GitHub token', /gh[pousr]_[A-Za-z0-9]{30,}/],
];

const mask = (s) => `${s.slice(0, 4)}${'*'.repeat(8)}`;

async function analyzeExposure(origin, pages) {
  const issues = [];
  const reported = new Set();

  const results = await mapLimit(PROBES, 4, async (p) => {
    const r = await fetchUrl(`${origin}${p.path}`, { maxRedirects: 0, timeout: 8000, maxContentLength: 64 * 1024, responseType: p.binary ? 'stream' : 'text', decompress: !p.binary });
    if (!r.ok || r.status !== 200) return null;
    if (p.binary) {
      if (r.data?.destroy) r.data.destroy();
      const type = String(r.headers['content-type'] || '').toLowerCase();
      const len = parseInt(r.headers['content-length'] || '0', 10);
      return /zip|octet-stream|x-tar|gzip/.test(type) && len > 1000 ? { p, evidence: `GET ${p.path} returned HTTP 200 with a ${type.split(';')[0]} download (${Math.round(len / 1024)} KB).` } : null;
    }
    const body = typeof r.data === 'string' ? r.data : '';
    return p.test(body) ? { p, evidence: `GET ${p.path} returned HTTP 200 and the content looks like ${p.title.replace(/ Publicly Accessible| Enabled/, '').toLowerCase()} (content is not stored or shown).` } : null;
  });

  for (const hit of results.filter(Boolean)) {
    const key = `${hit.p.group || hit.p.path}|${hit.p.title}`;
    if (reported.has(key)) continue;
    reported.add(key);
    issues.push(makeIssue({ category: 'Security', title: hit.p.title, severity: hit.p.severity, affectedUrl: `${origin}${hit.p.path}`, location: hit.p.path, evidence: hit.evidence, explanation: hit.p.why }));
  }

  // Secret-looking strings inside crawled pages
  for (const page of pages) {
    if (!page.html) continue;
    for (const [name, rx] of SECRET_PATTERNS) {
      const m = page.html.match(rx);
      if (m) {
        issues.push(makeIssue({ category: 'Security', title: `Possible Exposed Secret in Page Source (${name})`, severity: 'critical', affectedUrl: page.url, location: 'Page HTML / inline scripts',
          evidence: `Found a value that looks like a ${name}: ${mask(m[0])} (masked).`, explanation: 'Secrets placed in front-end code are visible to every visitor. Revoke the key and move it to the server side.' }));
      }
    }
  }
  return { issues, raw: { probed: PROBES.length, found: issues.length } };
}

module.exports = { analyzeExposure };
