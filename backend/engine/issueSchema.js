/**
 * Normalized Issue structure:
 * { id, category, title, severity, affectedUrl, location, status, evidence, explanation }
 *
 * After the modules run, engine/recommendations.js attaches a `recommendation`
 * object (what happened / why it matters / how to fix / developer note) to
 * each issue using fixed rules — no AI involved.
 *
 * Categories: Performance | SEO | Mobile | Security | Accessibility |
 *             Technical | Resources | Business
 */

let counter = 0;
function nextId() {
  counter += 1;
  return `issue-${Date.now()}-${counter}`;
}

function makeIssue({ category, title, severity, affectedUrl, location, evidence, explanation }) {
  return {
    id: nextId(),
    category,
    title,
    severity, // "critical" | "high" | "medium" | "low"
    affectedUrl,
    location,
    status: 'detected',
    evidence,
    explanation,
  };
}

function makeBrokenLinkIssue({ sourcePage, brokenUrl, httpStatus, severity = 'high', external = false, error = null }) {
  return {
    id: nextId(),
    category: 'Technical',
    title: external ? 'Broken External Link' : 'Broken Link',
    severity,
    sourcePage,
    brokenUrl,
    httpStatus,
    // aliases so reports/fix plans can treat every issue the same way
    affectedUrl: sourcePage,
    location: brokenUrl,
    evidence: httpStatus ? `Link returned HTTP ${httpStatus}.` : `Link could not be reached${error ? ` (${error})` : ''}.`,
    explanation: external
      ? 'Links to pages that no longer exist frustrate visitors and make the site look neglected.'
      : 'Broken internal links waste crawl budget, hurt user experience and can pass no value to the target page.',
    status: 'detected',
  };
}

module.exports = { makeIssue, makeBrokenLinkIssue };
