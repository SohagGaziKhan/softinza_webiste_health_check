const cheerio = require('cheerio');
const { makeIssue } = require('../engine/issueSchema');

function analyzeAccessibility(pages) {
  const issues = [];

  for (const page of pages) {
    if (!page.html) continue;
    const $ = cheerio.load(page.html);

    const imgs = $('img');
    const missingAlt = imgs.filter((_, el) => !$(el).attr('alt')).length;
    if (missingAlt > 0) {
      issues.push(makeIssue({
        category: 'Accessibility', title: 'Images Missing Alt Text', severity: 'high',
        affectedUrl: page.url, location: 'HTML body',
        evidence: `${missingAlt} of ${imgs.length} images missing alt attributes.`,
        explanation: 'Screen readers rely on alt text to describe images to visually impaired users.',
      }));
    }

    // Form inputs without an associated label
    let unlabeledInputs = 0;
    $('input, textarea, select').each((_, el) => {
      const id = $(el).attr('id');
      const ariaLabel = $(el).attr('aria-label');
      const type = $(el).attr('type');
      if (type === 'hidden' || type === 'submit' || type === 'button') return;
      const hasLabel = id ? $(`label[for="${id}"]`).length > 0 : false;
      if (!hasLabel && !ariaLabel) unlabeledInputs++;
    });
    if (unlabeledInputs > 0) {
      issues.push(makeIssue({
        category: 'Accessibility', title: 'Form Fields Missing Labels', severity: 'high',
        affectedUrl: page.url, location: 'HTML forms',
        evidence: `${unlabeledInputs} form field(s) without an associated <label> or aria-label.`,
        explanation: 'Unlabeled form fields are difficult or impossible to use with screen readers.',
      }));
    }

    // Heading structure (skipped levels)
    const headings = $('h1, h2, h3, h4, h5, h6').map((_, el) => parseInt(el.tagName.replace('h', ''), 10)).get();
    let lastLevel = 0;
    let skipFound = false;
    headings.forEach((level) => {
      if (lastLevel > 0 && level > lastLevel + 1) skipFound = true;
      lastLevel = level;
    });
    if (skipFound) {
      issues.push(makeIssue({
        category: 'Accessibility', title: 'Heading Levels Skipped', severity: 'medium',
        affectedUrl: page.url, location: 'HTML body',
        evidence: 'The heading structure skips one or more levels (e.g. H1 to H3 with no H2).',
        explanation: 'Skipped heading levels make the page harder to navigate for screen reader users.',
      }));
    }

    // Links/buttons with no accessible text
    let emptyLinks = 0;
    $('a, button').each((_, el) => {
      const text = $(el).text().trim();
      const ariaLabel = $(el).attr('aria-label');
      const hasImg = $(el).find('img[alt]').length > 0;
      if (!text && !ariaLabel && !hasImg) emptyLinks++;
    });
    if (emptyLinks > 0) {
      issues.push(makeIssue({
        category: 'Accessibility', title: 'Links or Buttons With No Accessible Text', severity: 'high',
        affectedUrl: page.url, location: 'HTML body',
        evidence: `${emptyLinks} link(s)/button(s) with no text content, aria-label, or labeled image.`,
        explanation: 'Interactive elements with no accessible text are unusable for screen reader users.',
      }));
    }

    // lang attribute on <html>
    const htmlLang = $('html').attr('lang');
    if (!htmlLang) {
      issues.push(makeIssue({
        category: 'Accessibility', title: 'Missing Language Attribute', severity: 'low',
        affectedUrl: page.url, location: '<html> tag',
        evidence: 'No lang attribute detected on the <html> element.',
        explanation: 'The lang attribute helps screen readers use the correct pronunciation and language rules.',
      }));
    }
  }

  return issues;
}

module.exports = { analyzeAccessibility };
