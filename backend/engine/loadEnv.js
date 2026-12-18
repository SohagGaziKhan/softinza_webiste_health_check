/**
 * Loads backend/.env into process.env (works on every Node version, no extra package).
 * Real environment variables always win over the file. Lines: KEY=value, # comments, optional quotes.
 */
const fs = require('fs');
const path = require('path');

function loadEnv(file = path.join(__dirname, '..', '.env')) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return 0; }
  let n = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    const q = v.match(/^"([^"]*)"\s*(#.*)?$/) || v.match(/^'([^']*)'\s*(#.*)?$/);
    v = q ? q[1] : v.replace(/\s+#.*$/, '');
    if (process.env[m[1]] === undefined && v !== '') { process.env[m[1]] = v; n += 1; }
  }
  return n;
}
module.exports = { loadEnv };
