/**
 * Shared finding metadata. Audit modules still produce their existing issue
 * shape; this boundary adds the fields consumed by scoring, reports and UI.
 */
function inferDetectionMethod(issue) {
  if (issue.sourcePage || issue.brokenUrl || issue.httpStatus) return 'http_probe';
  if (issue.location && /<|head|body|selector|dom/i.test(String(issue.location))) return 'static_html';
  if (issue.category === 'Performance') return 'browser_or_external_api';
  return 'rule_analysis';
}

function inferConfidence(issue) {
  const evidence = String(issue.evidence || '').trim();
  const affected = issue.affectedUrl || issue.sourcePage;
  if (evidence && affected && (issue.httpStatus || issue.location)) return 'high';
  if (evidence && affected) return 'medium';
  return 'low';
}

function inferFixLocation(issue) {
  const title = String(issue.title || '').toLowerCase();
  const category = String(issue.category || '').toLowerCase();
  if (/dns|spf|dmarc|caa|nameserver|domain expiring/.test(title)) return 'Domain registrar or DNS provider (DNS records)';
  if (/ssl|tls|https|hsts|certificate/.test(title)) return 'Hosting, reverse proxy or CDN security settings';
  if (/header|cookie|clickjacking|content-security|permissions-policy|referrer-policy|sri|security\.txt/.test(title)) return 'Web server, CDN rules or the page/application configuration';
  if (/robots|sitemap|canonical|noindex|hreflang/.test(title)) return 'Website root files, SEO plugin or the page <head> template';
  if (category === 'performance' || category === 'resources' || /image|script|stylesheet|font|cache|compression/.test(title)) return 'Page template and static assets (images, CSS, JavaScript or fonts)';
  if (category === 'accessibility' || category === 'mobile') return 'The affected page HTML/CSS component or frontend template';
  if (category === 'business' || category === 'content') return 'CMS page editor, website content or the relevant application route';
  if (category === 'social' || /meta|open graph|twitter/.test(title)) return 'The affected page <head> or social metadata template';
  if (/broken link|redirect|page unreachable|soft 404|http/.test(title)) return 'The affected page, application router or web server configuration';
  return 'The affected page HTML, template or application code';
}

function normalizeFinding(issue) {
  return {
    ...issue,
    status: issue.status === 'detected' ? 'fail' : (issue.status || 'fail'),
    detectionMethod: issue.detectionMethod || inferDetectionMethod(issue),
    confidence: issue.confidence || inferConfidence(issue),
    fixLocation: issue.fixLocation || inferFixLocation(issue),
  };
}

function normalizeFindings(issues) {
  return (issues || []).map(normalizeFinding);
}

module.exports = { normalizeFinding, normalizeFindings, inferDetectionMethod, inferConfidence, inferFixLocation };
