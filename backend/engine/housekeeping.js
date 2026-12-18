/** Deletes old screenshot folders so the disk does not fill up. */
const fs = require('fs');
const path = require('path');
function cleanupScreenshots() {
  const root = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'screenshots');
  const maxAge = parseInt(process.env.SCREENSHOT_RETENTION_DAYS || '14', 10) * 86400000;
  let removed = 0;
  try {
    for (const d of fs.readdirSync(root)) {
      const p = path.join(root, d);
      if (Date.now() - fs.statSync(p).mtimeMs > maxAge) { fs.rmSync(p, { recursive: true, force: true }); removed += 1; }
    }
  } catch (e) { /* nothing to clean */ }
  return removed;
}
function startHousekeeping() { cleanupScreenshots(); const t = setInterval(cleanupScreenshots, 3600 * 1000); t.unref(); return t; }
module.exports = { cleanupScreenshots, startHousekeeping };
