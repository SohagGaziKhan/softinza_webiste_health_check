const cheerio = require('cheerio');
const { makeIssue } = require('../engine/issueSchema');

const TITLE_MIN = 30, TITLE_MAX = 60;
const DESC_MIN = 70, DESC_MAX = 160;

function analyzeSeo(pages) {
  const issues = [];
  const htmlPages = pages.filter((p) => p.html);

  const titleCounts = new Map();
  const descCounts = new Map();

  const parsed = htmlPages.map((p) => {
    const $ = cheerio.load(p.html);
    const title = $('title').first().text().trim();
    const metaDescription = $('meta[name="description"]').attr('content')?.trim() || '';
    if (title) titleCounts.set(title, (titleCounts.get(title) || 0) + 1);
    if (metaDescription) descCounts.set(metaDescription, (descCounts.get(metaDescription) || 0) + 1);
    return { page: p, $, title, metaDescription };
  });

  for (const { page, $, title, metaDescription } of parsed) {
    if (!title) {
      issues.push(makeIssue({
        category: 'SEO', title: 'Missing Title Tag', severity: 'critical',
        affectedUrl: page.url, location: 'HTML head',
        evidence: 'No <title> tag detected.',
        explanation: 'A page-specific title tag was not detected.',
      }));
    } else {
      if (titleCounts.get(title) > 1) {
        issues.push(makeIssue({
          category: 'SEO', title: 'Duplicate Title Tag', severity: 'medium',
          affectedUrl: page.url, location: 'HTML head',
          evidence: `This title is used on ${titleCounts.get(title)} pages.`,
          explanation: 'Duplicate titles make it harder for search engines to understand which page to rank for a query.',
        }));
      }
      if (title.length < TITLE_MIN || title.length > TITLE_MAX) {
        issues.push(makeIssue({
          category: 'SEO', title: 'Title Length Out of Range', severity: 'low',
          affectedUrl: page.url, location: 'HTML head',
          evidence: `Title length: ${title.length} characters.`,
          explanation: `Titles outside the ${TITLE_MIN}-${TITLE_MAX} character range may be truncated in search results.`,
        }));
      }
    }

    if (!metaDescription) {
      issues.push(makeIssue({
        category: 'SEO', title: 'Missing Meta Description', severity: 'high',
        affectedUrl: page.url, location: 'HTML head',
        evidence: 'No meta description tag detected.',
        explanation: 'A page-specific meta description was not detected.',
      }));
    } else {
      if (descCounts.get(metaDescription) > 1) {
        issues.push(makeIssue({
          category: 'SEO', title: 'Duplicate Meta Description', severity: 'medium',
          affectedUrl: page.url, location: 'HTML head',
          evidence: `This description is used on ${descCounts.get(metaDescription)} pages.`,
          explanation: 'Duplicate descriptions reduce differentiation in search results.',
        }));
      }
      if (metaDescription.length < DESC_MIN || metaDescription.length > DESC_MAX) {
        issues.push(makeIssue({
          category: 'SEO', title: 'Meta Description Length Out of Range', severity: 'low',
          affectedUrl: page.url, location: 'HTML head',
          evidence: `Length: ${metaDescription.length} characters.`,
          explanation: `Descriptions outside ${DESC_MIN}-${DESC_MAX} characters are often truncated or under-utilized.`,
        }));
      }
    }

    const h1s = $('h1');
    if (h1s.length === 0) {
      issues.push(makeIssue({
        category: 'SEO', title: 'Missing H1', severity: 'high',
        affectedUrl: page.url, location: 'HTML body',
        evidence: 'No <h1> tag detected on the page.',
        explanation: 'The H1 heading helps both users and search engines understand the page topic.',
      }));
    } else if (h1s.length > 1) {
      issues.push(makeIssue({
        category: 'SEO', title: 'Multiple H1 Tags', severity: 'medium',
        affectedUrl: page.url, location: 'HTML body',
        evidence: `${h1s.length} H1 tags detected.`,
        explanation: 'Multiple H1 tags can dilute topical focus for a single page.',
      }));
    }

    // Open Graph
    const ogTitle = $('meta[property="og:title"]').attr('content');
    const ogImage = $('meta[property="og:image"]').attr('content');
    if (!ogTitle || !ogImage) {
      issues.push(makeIssue({
        category: 'SEO', title: 'Incomplete Open Graph Metadata', severity: 'low',
        affectedUrl: page.url, location: 'HTML head',
        evidence: `og:title ${ogTitle ? 'present' : 'missing'}, og:image ${ogImage ? 'present' : 'missing'}.`,
        explanation: 'Open Graph tags control how the page appears when shared on social platforms.',
      }));
    }

    // Twitter/X metadata
    const twitterCard = $('meta[name="twitter:card"]').attr('content');
    if (!twitterCard) {
      issues.push(makeIssue({
        category: 'SEO', title: 'Missing Twitter Card Metadata', severity: 'low',
        affectedUrl: page.url, location: 'HTML head',
        evidence: 'No twitter:card meta tag detected.',
        explanation: 'Twitter/X card metadata controls how the page appears when shared on X.',
      }));
    }

    // Image alt attributes
    const imgs = $('img');
    const missingAlt = imgs.filter((_, el) => !$(el).attr('alt')).length;
    if (missingAlt > 0) {
      issues.push(makeIssue({
        category: 'SEO', title: 'Images Missing Alt Text', severity: 'medium',
        affectedUrl: page.url, location: 'HTML body',
        evidence: `${missingAlt} of ${imgs.length} images missing alt text.`,
        explanation: 'Alt text helps search engines understand image content and improves image search visibility.',
      }));
    }

    // Structured data
    const jsonLdCount = $('script[type="application/ld+json"]').length;
    if (jsonLdCount === 0) {
      issues.push(makeIssue({
        category: 'SEO', title: 'No Structured Data Detected', severity: 'low',
        affectedUrl: page.url, location: 'HTML head/body',
        evidence: 'No JSON-LD structured data blocks detected.',
        explanation: 'Structured data helps search engines understand page content and can enable rich results.',
      }));
    }

    // Internal links count (orphan-ish signal)
    if (page.internalLinks.length === 0) {
      issues.push(makeIssue({
        category: 'SEO', title: 'No Internal Links Found', severity: 'low',
        affectedUrl: page.url, location: 'HTML body',
        evidence: 'This page contains no links to other pages on the same domain.',
        explanation: 'Internal links help distribute authority and help search engines discover other pages.',
      }));
    }
  }

  return issues;
}

module.exports = { analyzeSeo };
