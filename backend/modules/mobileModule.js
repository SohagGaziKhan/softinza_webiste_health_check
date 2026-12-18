const cheerio = require('cheerio');
const { makeIssue } = require('../engine/issueSchema');

function analyzeMobile(pages) {
  const issues = [];

  for (const page of pages) {
    if (!page.html) continue;
    const $ = cheerio.load(page.html);

    const viewport = $('meta[name="viewport"]').attr('content');
    if (!viewport) {
      issues.push(makeIssue({
        category: 'Mobile', title: 'Missing Viewport Meta Tag', severity: 'critical',
        affectedUrl: page.url, location: 'HTML head',
        evidence: 'No meta viewport tag detected.',
        explanation: 'Without a viewport tag, mobile browsers render the page at desktop width, which breaks mobile usability.',
      }));
    } else if (!viewport.includes('width=device-width')) {
      issues.push(makeIssue({
        category: 'Mobile', title: 'Non-Responsive Viewport Configuration', severity: 'high',
        affectedUrl: page.url, location: 'HTML head',
        evidence: `Viewport content: "${viewport}"`,
        explanation: 'The viewport tag is present but does not set width=device-width, which is needed for proper mobile scaling.',
      }));
    }

    // Fixed-width elements are a common (if imperfect) horizontal-overflow signal
    const fixedWidthMatches = page.html.match(/width:\s*\d{3,}px/g) || [];
    if (fixedWidthMatches.length > 3) {
      issues.push(makeIssue({
        category: 'Mobile', title: 'Possible Fixed-Width Elements', severity: 'medium',
        affectedUrl: page.url, location: 'Inline styles',
        evidence: `${fixedWidthMatches.length} inline fixed pixel-width declarations detected (e.g. "${fixedWidthMatches[0]}").`,
        explanation: 'Large fixed-width elements can cause horizontal scrolling on small screens.',
      }));
    }

    // Small tap targets are hard to measure without rendering; flag tightly
    // packed inline links as a best-effort signal instead of guessing pixel sizes.
    const inlineLinkCount = $('a').filter((_, el) => {
      const style = $(el).attr('style') || '';
      return /font-size:\s*(?:[0-9]|1[01])px/.test(style);
    }).length;
    if (inlineLinkCount > 0) {
      issues.push(makeIssue({
        category: 'Mobile', title: 'Very Small Text on Links', severity: 'medium',
        affectedUrl: page.url, location: 'HTML body',
        evidence: `${inlineLinkCount} link(s) with inline font-size under 12px detected.`,
        explanation: 'Very small tap targets and text are difficult to use on mobile devices.',
      }));
    }
  }

  return issues;
}

module.exports = { analyzeMobile };
