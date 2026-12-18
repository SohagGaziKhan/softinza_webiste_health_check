const { makeIssue } = require('../engine/issueSchema');

// Only publicly observable configuration — no intrusive testing, as the spec requires.
function analyzeSecurity(pages) {
  const issues = [];

  for (const page of pages) {
    if (!page.statusCode) continue;
    const headers = page.headers || {};

    if (!page.url.startsWith('https://')) {
      issues.push(makeIssue({
        category: 'Security', title: 'Not Served Over HTTPS', severity: 'critical',
        affectedUrl: page.url, location: 'Protocol',
        evidence: 'Page is served over HTTP, not HTTPS.',
        explanation: 'HTTPS is required for secure data transmission and is a confirmed ranking signal.',
      }));
    }

    if (!headers['strict-transport-security']) {
      issues.push(makeIssue({
        category: 'Security', title: 'Missing HSTS Header', severity: 'medium',
        affectedUrl: page.url, location: 'Response Headers',
        evidence: 'No Strict-Transport-Security header detected.',
        explanation: 'HSTS forces browsers to use HTTPS, protecting against protocol downgrade attacks.',
      }));
    }

    if (!headers['content-security-policy']) {
      issues.push(makeIssue({
        category: 'Security', title: 'Missing Content-Security-Policy', severity: 'medium',
        affectedUrl: page.url, location: 'Response Headers',
        evidence: 'No Content-Security-Policy header detected.',
        explanation: 'CSP helps prevent cross-site scripting (XSS) and other code-injection attacks.',
      }));
    }

    if (!headers['x-content-type-options']) {
      issues.push(makeIssue({
        category: 'Security', title: 'Missing X-Content-Type-Options', severity: 'low',
        affectedUrl: page.url, location: 'Response Headers',
        evidence: 'No X-Content-Type-Options header detected.',
        explanation: 'This header prevents browsers from MIME-sniffing content in ways that could introduce vulnerabilities.',
      }));
    }

    if (!headers['referrer-policy']) {
      issues.push(makeIssue({
        category: 'Security', title: 'Missing Referrer-Policy', severity: 'low',
        affectedUrl: page.url, location: 'Response Headers',
        evidence: 'No Referrer-Policy header detected.',
        explanation: 'A Referrer-Policy header controls how much referrer information is shared when users navigate away from the page.',
      }));
    }

    if (!headers['permissions-policy']) {
      issues.push(makeIssue({
        category: 'Security', title: 'Missing Permissions-Policy', severity: 'low',
        affectedUrl: page.url, location: 'Response Headers',
        evidence: 'No Permissions-Policy header detected.',
        explanation: 'This header restricts which browser features (camera, microphone, geolocation, etc.) the page can use.',
      }));
    }

    // Mixed content: HTTPS page loading HTTP resources
    if (page.url.startsWith('https://') && page.html) {
      const hasMixedContent = /src=["']http:\/\//i.test(page.html) || /href=["']http:\/\/[^"']*\.css/i.test(page.html);
      if (hasMixedContent) {
        issues.push(makeIssue({
          category: 'Security', title: 'Possible Mixed Content', severity: 'high',
          affectedUrl: page.url, location: 'HTML body',
          evidence: 'This HTTPS page appears to load at least one resource over plain HTTP.',
          explanation: 'Mixed content can be blocked by browsers and undermines the security benefit of HTTPS.',
        }));
      }
    }
  }

  return issues;
}

module.exports = { analyzeSecurity };
