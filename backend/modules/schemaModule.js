/**
 * Schema Markup (structured data) checker.
 * Parses every JSON-LD block, reports parse errors, and checks common
 * required/recommended properties for popular schema.org types. It does
 * NOT replace Google's Rich Results Test — eligibility for rich results
 * depends on rules Google can change.
 */
const { makeIssue } = require('../engine/issueSchema');

const REQUIRED = {
  Organization: ['name', 'url'],
  LocalBusiness: ['name', 'address', 'telephone'],
  ProfessionalService: ['name', 'address', 'telephone'],
  Store: ['name', 'address'],
  Restaurant: ['name', 'address'],
  Product: ['name'],
  Article: ['headline', 'author', 'datePublished'],
  BlogPosting: ['headline', 'author', 'datePublished'],
  NewsArticle: ['headline', 'author', 'datePublished'],
  WebSite: ['name', 'url'],
  WebPage: ['name'],
  Person: ['name'],
  Event: ['name', 'startDate', 'location'],
  FAQPage: ['mainEntity'],
  BreadcrumbList: ['itemListElement'],
  Review: ['itemReviewed', 'reviewRating'],
  Service: ['name'],
  JobPosting: ['title', 'description', 'datePosted'],
  VideoObject: ['name', 'thumbnailUrl', 'uploadDate'],
};
const PRODUCT_ONE_OF = ['offers', 'review', 'aggregateRating'];

function typesOf(node) {
  const t = node['@type'];
  if (!t) return [];
  return (Array.isArray(t) ? t : [t]).map((x) => String(x).replace(/^https?:\/\/schema\.org\//, ''));
}

function isEmpty(v) {
  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);
}

function flatten(json) {
  const nodes = [];
  const visit = (n, topLevel) => {
    if (Array.isArray(n)) { n.forEach((x) => visit(x, topLevel)); return; }
    if (!n || typeof n !== 'object') return;
    if (n['@graph']) { visit(n['@graph'], false); if (!n['@type']) return; }
    nodes.push({ node: n, topLevel });
  };
  visit(json, true);
  return nodes;
}

function analyzeSchema(pages) {
  const issues = [];
  const report = { pagesWithStructuredData: 0, jsonLdBlocks: 0, invalidBlocks: 0, types: {}, microdataPages: 0, homepageEntity: false };
  const html = pages.filter((p) => p.html && p.statusCode === 200);

  const add = (page, title, severity, location, evidence, explanation) =>
    issues.push(makeIssue({ category: 'SEO', title, severity, affectedUrl: page.url, location, evidence, explanation }));

  html.forEach((page, idx) => {
    const $ = page.dom();
    const blocks = $('script[type="application/ld+json"]');
    const hasMicro = $('[itemscope], [typeof]').length > 0;
    if (hasMicro) report.microdataPages += 1;
    if (blocks.length > 0 || hasMicro) report.pagesWithStructuredData += 1;

    blocks.each((i, el) => {
      report.jsonLdBlocks += 1;
      const raw = $(el).contents().text();
      let json;
      try {
        json = JSON.parse(raw.trim());
      } catch (e) {
        report.invalidBlocks += 1;
        add(page, 'Invalid JSON-LD (Parse Error)', 'high', `JSON-LD block #${i + 1}`,
          `JSON could not be parsed: ${e.message}`,
          'Search engines ignore structured data that is not valid JSON, so none of it can produce rich results.');
        return;
      }
      for (const { node, topLevel } of flatten(json)) {
        const types = typesOf(node);
        if (topLevel && !node['@context'] && !Array.isArray(json)) {
          add(page, 'JSON-LD Missing @context', 'medium', `JSON-LD block #${i + 1}`, 'The block has no "@context" (expected "https://schema.org").', 'Without @context, parsers cannot tell which vocabulary the properties belong to.');
        } else if (topLevel && node['@context'] && !/schema\.org/i.test(JSON.stringify(node['@context']))) {
          add(page, 'JSON-LD Unexpected @context', 'low', `JSON-LD block #${i + 1}`, `@context is ${JSON.stringify(node['@context']).slice(0, 80)}.`, 'Google structured-data features expect schema.org vocabulary.');
        }
        if (types.length === 0) {
          add(page, 'JSON-LD Missing @type', 'medium', `JSON-LD block #${i + 1}`, 'An entity has no "@type".', 'Without @type the entity cannot be understood or used for rich results.');
          continue;
        }
        for (const t of types) {
          report.types[t] = (report.types[t] || 0) + 1;
          if (idx === 0 && ['Organization', 'LocalBusiness', 'WebSite', 'ProfessionalService', 'Store', 'Restaurant', 'Person'].includes(t)) report.homepageEntity = true;
          const req = REQUIRED[t];
          if (!req) continue;
          const missing = req.filter((f) => isEmpty(node[f]));
          if (t === 'Product' && PRODUCT_ONE_OF.every((f) => isEmpty(node[f]))) missing.push('offers (or review / aggregateRating)');
          if (missing.length) {
            add(page, `Schema ${t} Missing Properties`, ['Product', 'Article', 'BlogPosting', 'NewsArticle', 'Event', 'FAQPage', 'JobPosting'].includes(t) ? 'medium' : 'low',
              `JSON-LD ${t}`, `Missing or empty: ${missing.join(', ')}.`,
              `These properties are expected for ${t} markup. Incomplete markup may be ignored or flagged in Google Search Console.`);
          }
          if (t === 'BreadcrumbList' && Array.isArray(node.itemListElement)) {
            const bad = node.itemListElement.filter((it) => isEmpty(it.position) || isEmpty(it.name || it.item?.name));
            if (bad.length) add(page, 'Schema BreadcrumbList Invalid Items', 'medium', 'JSON-LD BreadcrumbList', `${bad.length} breadcrumb item(s) lack "position" or "name".`, 'Breadcrumb items need a position and a name to be used.');
          }
          if (t === 'FAQPage' && Array.isArray(node.mainEntity)) {
            const bad = node.mainEntity.filter((q) => isEmpty(q.name) || isEmpty(q.acceptedAnswer?.text));
            if (bad.length) add(page, 'Schema FAQPage Invalid Questions', 'medium', 'JSON-LD FAQPage', `${bad.length} question(s) lack a name or an acceptedAnswer text.`, 'Every FAQ item needs both a question and an answer.');
          }
          const priceNode = node.offers && (Array.isArray(node.offers) ? node.offers[0] : node.offers);
          if (t === 'Product' && priceNode && !isEmpty(priceNode) && (isEmpty(priceNode.price) && isEmpty(priceNode.lowPrice) || isEmpty(priceNode.priceCurrency))) {
            add(page, 'Schema Product Offer Incomplete', 'medium', 'JSON-LD Product.offers', 'Offer is missing "price" or "priceCurrency".', 'Product rich results need a price and currency.');
          }
        }
      }
    });
  });

  if (html.length > 0 && !report.homepageEntity && report.pagesWithStructuredData >= 0) {
    issues.push(makeIssue({
      category: 'SEO', title: 'Homepage Has No Organization or WebSite Schema', severity: 'low',
      affectedUrl: html[0].url, location: 'Homepage JSON-LD',
      evidence: 'No Organization, LocalBusiness, WebSite or Person structured data was found on the homepage.',
      explanation: 'Organization/LocalBusiness markup helps search engines connect your site to your business name, logo and contact details.',
    }));
  }
  return { issues, report };
}

module.exports = { analyzeSchema };
