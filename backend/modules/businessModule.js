/**
 * Business module — Business Readiness, Contact Information, Conversion
 * Readiness, Privacy & Cookie check.
 *
 * Everything here is a keyword/structure heuristic over the crawled HTML.
 * It cannot know real conversion rates (that needs analytics data) and the
 * privacy check is NOT a legal compliance certification.
 */
const { makeIssue } = require('../engine/issueSchema');

const RX = {
  email: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,
  // Bangladesh (+880 / 01XXXXXXXXX) and generic international formats
  phone: /(?:\+?880[\s-]?|0)1[3-9][\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{3}\b|\+\d{1,3}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b|\(\d{3}\)\s?\d{3}[\s-]\d{4}/g,
  contactPath: /contact|get-in-touch|reach-us|support|যোগাযোগ/i,
  servicePath: /service|solution|what-we-do|our-work|products?|offerings|সেবা|পণ্য/i,
  pricingPath: /pricing|price|plans?|packages?|rates|cost|মূল্য|প্যাকেজ/i,
  aboutPath: /about|who-we-are|our-story|company|আমাদের-সম্পর্কে|about-us/i,
  privacyPath: /privacy|গোপনীয়তা/i,
  termsPath: /terms|conditions|tos\b|শর্ত/i,
  cta: /\b(contact us|get (a )?quote|request (a )?quote|get started|book( now| a call| a demo| a consultation)?|schedule|call (us )?now|buy now|order now|add to cart|sign up|subscribe|free (trial|consultation|audit|quote)|start (now|free)|hire us|talk to (us|sales)|enquire|inquire|learn more|download)\b|যোগাযোগ|অর্ডার|কিনুন|বুক করুন|কল করুন|ফ্রি/i,
  trust: /testimonial|reviews?|what (our )?(clients|customers) say|trusted by|our clients|case stud|portfolio|certified|certification|award|years of experience|since (19|20)\d\d|guarantee|money[- ]back|5[- ]star|rated|clients served|projects completed|ক্লায়েন্ট|রিভিউ|মতামত|অভিজ্ঞতা/i,
  cookieWords: /(we|this (site|website)) (uses?|utili[sz]es?) cookies|cookie (consent|notice|banner|settings|policy|preferences)|accept (all )?cookies|কুকি/i,
};

const COOKIE_LIBS = ['cookiebot', 'onetrust', 'cookieconsent', 'osano', 'termly', 'iubenda', 'complianz', 'cookieyes', 'cookie-law', 'cookie-notice', 'borlabs', 'usercentrics', 'trustarc', 'quantcast', 'cookie-script', 'civiccomputing'];

const TRACKERS = [
  ['Google Analytics / gtag', /googletagmanager\.com\/gtag|google-analytics\.com|\bga\('create'|gtag\(/i],
  ['Google Tag Manager', /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]+/i],
  ['Meta (Facebook) Pixel', /connect\.facebook\.net|fbq\(/i],
  ['Hotjar', /static\.hotjar\.com|hotjar\.com/i],
  ['Microsoft Clarity', /clarity\.ms/i],
  ['LinkedIn Insight Tag', /snap\.licdn\.com|_linkedin_partner_id/i],
  ['TikTok Pixel', /analytics\.tiktok\.com/i],
  ['Twitter/X Ads', /static\.ads-twitter\.com/i],
  ['Google Ads / DoubleClick', /googleadservices\.com|doubleclick\.net|googlesyndication\.com/i],
  ['Mixpanel', /cdn\.mxpnl\.com|mixpanel\.com/i],
  ['HubSpot', /js\.hs-scripts\.com|hubspot\.com\/analytics/i],
  ['Segment', /cdn\.segment\.com/i],
];

const CHAT_WIDGETS = [
  ['Tawk.to', /embed\.tawk\.to/i], ['Tidio', /code\.tidio\.co/i], ['Crisp', /client\.crisp\.chat/i],
  ['Intercom', /widget\.intercom\.io/i], ['LiveChat', /cdn\.livechatinc\.com/i], ['Messenger chat', /fb-customerchat|customer_chat/i],
  ['WhatsApp chat', /wa\.me\/|api\.whatsapp\.com\/send/i], ['Zendesk', /static\.zdassets\.com/i], ['Drift', /js\.driftt\.com/i],
];

const SOCIAL = [
  ['Facebook', /facebook\.com\//i], ['LinkedIn', /linkedin\.com\//i], ['Instagram', /instagram\.com\//i],
  ['X / Twitter', /(twitter|x)\.com\//i], ['YouTube', /youtube\.com\//i], ['TikTok', /tiktok\.com\//i],
];

function visibleText($) {
  // Insert a space at every tag boundary so "678</p><button>Send" never becomes "678Send".
  const c = $('body').clone();
  c.find('script,style,noscript,template').remove();
  return (c.html() || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

function uniq(arr) { return [...new Set(arr)]; }

function cleanPhones(list) {
  return uniq(list.map((p) => p.trim()).filter((p) => p.replace(/\D/g, '').length >= 9 && p.replace(/\D/g, '').length <= 15));
}

function analyzeBusiness(pages) {
  const issues = [];
  const html = pages.filter((p) => p.html && p.statusCode === 200);
  const home = html[0];
  const base = home?.url || pages[0]?.url || null;
  if (!home) return { issues, report: null };

  const emails = new Set(); const phones = new Set(); const social = new Set(); const socialUrls = new Set(); const trackers = new Set(); const chat = new Set();
  const cookieLibsFound = new Set();
  let address = false; let contactForm = false; let mapEmbed = false; let telLink = false; let mailtoLink = false; let whatsapp = false;
  let contactPage = null; let servicePage = null; let pricingPage = null; let aboutPage = null; let privacyPage = null; let termsPage = null;
  let cookieNotice = false; let trust = null; let schemaAddress = false;
  const forms = []; const ctaByPage = []; let inquiryForm = false;

  const consider = (href, label, pageUrl) => {
    if (!href) return;
    const hay = `${href} ${label || ''}`;
    let path = href;
    try { path = new URL(href, pageUrl).pathname; } catch (e) { /* keep raw */ }
    const abs = (() => { try { return new URL(href, pageUrl).toString(); } catch (e) { return null; } })();
    if (!abs || /^(mailto|tel):/i.test(href)) return;
    if (!contactPage && (RX.contactPath.test(path) || /^\s*(contact|contact us|get in touch|যোগাযোগ)\s*$/i.test(label || ''))) contactPage = abs;
    if (!servicePage && (RX.servicePath.test(path) || /^\s*(services?|solutions?|products?|সেবা)\s*$/i.test(label || ''))) servicePage = abs;
    if (!pricingPage && (RX.pricingPath.test(path) || /^\s*(pricing|plans?|packages?|মূল্য)\s*$/i.test(label || ''))) pricingPage = abs;
    if (!aboutPage && (RX.aboutPath.test(path) || /^\s*(about( us)?|our story|আমাদের সম্পর্কে)\s*$/i.test(label || ''))) aboutPage = abs;
    if (!privacyPage && (RX.privacyPath.test(path) || /privacy|গোপনীয়তা/i.test(label || ''))) privacyPage = abs;
    if (!termsPage && (RX.termsPath.test(path) || /terms|শর্ত/i.test(label || ''))) termsPage = abs;
    void hay;
  };

  for (const page of html) {
    const $ = page.dom();
    const text = visibleText($);
    const raw = page.html;

    // Contact details
    (text.match(RX.email) || []).forEach((e) => { if (!/\.(png|jpe?g|gif|svg|webp)$/i.test(e)) emails.add(e.toLowerCase()); });
    $('a[href^="mailto:"]').each((_, el) => { mailtoLink = true; const e = ($(el).attr('href') || '').replace(/^mailto:/i, '').split('?')[0].trim(); if (e) emails.add(e.toLowerCase()); });
    $('a[href^="tel:"]').each((_, el) => { telLink = true; const t = ($(el).attr('href') || '').replace(/^tel:/i, '').trim(); if (t) phones.add(t); });
    cleanPhones(text.match(RX.phone) || []).forEach((p) => phones.add(p));
    $('a[href*="wa.me"], a[href*="api.whatsapp.com"], a[href^="whatsapp:"]').each(() => { whatsapp = true; });
    if ($('address').length > 0) address = true;
    if (/"streetAddress"|"PostalAddress"/i.test(raw) || $('[itemprop="streetAddress"], [itemtype*="PostalAddress"]').length) { address = true; schemaAddress = true; }
    if (!address && (/\b(address|ঠিকানা)\s*[:：–-]/i.test(text) || /\b\d{1,5},?\s+[A-Za-z0-9 .]{2,40}\s(road|street|st|avenue|ave|lane|sector|block)\b/i.test(text) || /\b(road|house|sector|block|floor|flat)\s*(no\.?|#)?\s*[-:]?\s*\d+/i.test(text))) address = true;
    if ($('iframe[src*="google.com/maps"], iframe[src*="maps.google"], iframe[src*="openstreetmap"]').length) mapEmbed = true;

    // Links / pages
    $('a[href]').each((_, el) => {
      const href = $(el).attr('href');
      const label = $(el).text().replace(/\s+/g, ' ').trim();
      consider(href, label, page.baseUrl);
      SOCIAL.forEach(([name, rx]) => { if (rx.test(href)) { social.add(name); if (/^https?:\/\//i.test(href) && socialUrls.size < 8) socialUrls.add(href.split('?')[0]); } });
    });
    // the page itself may be one of these pages
    consider(page.url, '', page.url);

    // Forms
    $('form').each((_, el) => {
      const f = $(el);
      const inputs = f.find('input, textarea, select').filter((_, i) => !['hidden', 'submit', 'button', 'checkbox', 'radio', 'search'].includes(($(i).attr('type') || '').toLowerCase()));
      const hasEmail = f.find('input[type="email"], input[name*="email" i], input[placeholder*="email" i]').length > 0;
      const hasMessage = f.find('textarea').length > 0;
      const isSearch = f.find('input[type="search"]').length > 0 || /search/i.test(f.attr('role') || f.attr('class') || f.attr('id') || '');
      const isLogin = f.find('input[type="password"]').length > 0;
      if (isSearch || isLogin) return;
      const hasSubmit = f.find('button, input[type="submit"]').length > 0;
      forms.push({ page: page.url, fields: inputs.length, hasEmail, hasMessage, hasSubmit });
      if (hasEmail || hasMessage) { contactForm = true; inquiryForm = true; }
    });

    // CTAs (buttons / button-like links / action links)
    let ctaCount = 0;
    $('a, button, input[type="submit"]').each((_, el) => {
      const e = $(el);
      const label = (e.text() || e.attr('value') || e.attr('aria-label') || '').replace(/\s+/g, ' ').trim();
      if (!label || label.length > 60) return;
      const cls = `${e.attr('class') || ''} ${e.attr('role') || ''}`;
      const buttonLike = el.tagName === 'button' || el.tagName === 'input' || /btn|button|cta|action/i.test(cls);
      if (RX.cta.test(label) && (buttonLike || /contact|quote|book|buy|order|call|start|trial|demo|যোগাযোগ/i.test(e.attr('href') || label))) ctaCount += 1;
    });
    ctaByPage.push({ url: page.url, count: ctaCount });

    // Trust signals
    if (!trust) {
      const m = text.match(RX.trust);
      if (m) trust = m[0];
      else if ($('[class*="testimonial" i], [class*="review" i], [class*="client-logo" i], [class*="partners" i], blockquote').length) trust = 'testimonial/review section markup';
    }

    // Cookie notice / trackers / chat (scan raw HTML incl. script srcs and inline code)
    const lower = raw.toLowerCase();
    COOKIE_LIBS.forEach((lib) => { if (lower.includes(lib)) cookieLibsFound.add(lib); });
    if (RX.cookieWords.test(text) || $('[id*="cookie" i], [class*="cookie" i]').length) cookieNotice = true;
    TRACKERS.forEach(([name, rx]) => { if (rx.test(raw)) trackers.add(name); });
    CHAT_WIDGETS.forEach(([name, rx]) => { if (rx.test(raw)) chat.add(name); });
  }
  if (cookieLibsFound.size) cookieNotice = true;
  void schemaAddress;

  const homeCtas = ctaByPage[0]?.count || 0;
  const totalCtas = ctaByPage.reduce((s, c) => s + c.count, 0);
  const contactPaths = [emails.size > 0, phones.size > 0, contactForm, whatsapp || chat.size > 0, address].filter(Boolean).length;
  const trackerList = [...trackers];

  const report = {
    contact: {
      emails: [...emails].slice(0, 5), phones: [...phones].slice(0, 5), address, contactPage, contactForm, mapEmbed,
      whatsapp, clickToCall: telLink, clickToEmail: mailtoLink, social: [...social], socialUrls: [...socialUrls],
    },
    business: { servicePage, pricingPage, aboutPage, trustSignal: trust, ctaOnHomepage: homeCtas, ctaTotal: totalCtas },
    conversion: { ctaOnHomepage: homeCtas, ctaTotal: totalCtas, forms, inquiryForm, contactPaths, chatWidgets: [...chat] },
    privacy: { privacyPolicyUrl: privacyPage, termsUrl: termsPage, cookieNotice, cookieLibraries: [...cookieLibsFound], trackers: trackerList },
    checklist: [],
    notes: [
      'Business checks are keyword and structure heuristics. They may miss content that is only shown as images or loaded by JavaScript.',
      'Real conversion rate needs your analytics data — this audit only checks that conversion paths exist.',
      'The privacy check is not a legal compliance certification.',
    ],
  };

  const check = (key, label, found, evidence) => report.checklist.push({ key, label, found: !!found, evidence: evidence || null });
  check('contactPage', 'Contact page', contactPage, contactPage);
  check('email', 'Email address', emails.size, [...emails][0]);
  check('phone', 'Phone number', phones.size, [...phones][0]);
  check('address', 'Physical address', address, null);
  check('contactForm', 'Contact / inquiry form', contactForm, null);
  check('servicePage', 'Service / product pages', servicePage, servicePage);
  check('pricing', 'Pricing information', pricingPage, pricingPage);
  check('about', 'About page', aboutPage, aboutPage);
  check('cta', 'Call-to-action buttons', homeCtas > 0, `${homeCtas} on homepage`);
  check('trust', 'Trust signals (reviews, clients, awards…)', trust, trust);
  check('privacy', 'Privacy policy', privacyPage, privacyPage);
  check('terms', 'Terms page', termsPage, termsPage);
  check('cookie', 'Cookie notice', cookieNotice, cookieLibsFound.size ? [...cookieLibsFound].join(', ') : null);

  const add = (title, severity, location, evidence, explanation, affectedUrl = base) =>
    issues.push(makeIssue({ category: 'Business', title, severity, affectedUrl, location, evidence, explanation }));

  // ---- Contact information
  if (!contactPage && emails.size === 0 && phones.size === 0 && !contactForm) {
    add('No Contact Information Found', 'high', 'Entire site',
      `No contact page, email, phone number or contact form was found across ${html.length} scanned page(s).`,
      'Visitors who cannot find a way to reach you will leave. This is the most common reason a business website fails to produce enquiries.');
  } else {
    if (!contactPage) add('No Contact Page Found', 'medium', 'Navigation', 'No link or page that looks like a Contact page was found.', 'A dedicated, easy-to-find contact page is the first place visitors look.');
    if (emails.size === 0) add('No Email Address Found', 'medium', 'Page content', 'No email address (text or mailto: link) was found.', 'An email address gives visitors a low-effort way to contact you and signals a real business.');
    if (phones.size === 0) add('No Phone Number Found', 'medium', 'Page content', 'No phone number (text or tel: link) was found.', 'Many customers, especially on mobile, prefer to call. A phone number also builds trust.');
    if (!contactForm) add('No Contact Form Found', 'medium', 'Forms', 'No form with an email or message field was found.', 'A form lets visitors reach you without leaving the site or opening an email app.');
    if (!address) add('No Physical Address Found', 'low', 'Page content', 'No business address was detected.', 'A visible address increases trust and helps local search.');
  }
  if (phones.size > 0 && !telLink) {
    add('Phone Number Is Not Click-to-Call', 'low', 'Page content', `Phone number "${[...phones][0]}" is shown as plain text without a tel: link.`, 'On mobile, a tel: link lets visitors call with a single tap.');
  }

  // ---- Business readiness
  if (!servicePage) add('No Service or Product Page Found', 'medium', 'Navigation', 'No page that looks like a services/products page was found.', 'Visitors need a clear page that explains what you offer.');
  if (!pricingPage) add('No Pricing Information Found', 'low', 'Navigation', 'No pricing/packages page or link was found.', 'Even a "starting from" price or a "request a quote" explanation helps visitors decide whether to contact you.');
  if (!aboutPage) add('No About Page Found', 'low', 'Navigation', 'No About page or link was found.', 'An About page tells visitors who is behind the business, which builds trust.');
  if (!trust) add('No Trust Signals Found', 'medium', 'Page content', 'No testimonials, reviews, client logos, case studies, awards or similar proof were detected.', 'Social proof is one of the strongest factors in whether a visitor decides to trust and contact a business.');

  // ---- Conversion readiness
  if (totalCtas === 0) {
    add('No Call-to-Action Buttons Found', 'high', 'Homepage', 'No button or link with action wording (e.g. Contact us, Get a quote, Book now) was detected.', 'Without a clear next step, visitors do not know what to do and leave.');
  } else if (homeCtas === 0) {
    add('Homepage Has No Call-to-Action', 'medium', 'Homepage', `CTAs exist elsewhere (${totalCtas} found) but none on the homepage.`, 'Most visitors land on the homepage. It should always offer a clear next step.');
  }
  if (!inquiryForm && !(emails.size && phones.size)) {
    add('No Inquiry Form or Direct Enquiry Path', 'medium', 'Forms', 'No enquiry form was found and fewer than two other contact methods are visible.', 'Visitors should have an easy way to ask a question or request a quote.');
  }
  if (contactPaths <= 1 && (emails.size || phones.size || contactForm)) {
    add('Only One Way to Contact You', 'low', 'Contact options', `Only ${contactPaths} contact path detected.`, 'Offering several options (form, phone, email, chat/WhatsApp) fits more visitors\' preferences.');
  }
  const heavy = forms.filter((f) => f.fields > 7);
  if (heavy.length) add('Long Inquiry Form', 'low', 'Forms', `A form on ${heavy[0].page} has ${heavy[0].fields} fields.`, 'Long forms reduce completion rates; ask only for what you need to follow up.', heavy[0].page);
  const noSubmit = forms.filter((f) => !f.hasSubmit && (f.hasEmail || f.hasMessage));
  if (noSubmit.length) add('Form Without a Submit Button', 'medium', 'Forms', `A form on ${noSubmit[0].page} has no submit button or submit input.`, 'A form that cannot be submitted (or relies on JavaScript only) may silently lose enquiries.', noSubmit[0].page);

  // ---- Privacy & cookies (not a legal certification)
  if (!privacyPage) {
    add('Privacy Policy Not Found', 'high', 'Footer / navigation', 'No link to a privacy policy page was found.',
      'If you collect any data (forms, analytics, cookies) a privacy policy is expected by visitors, ad platforms and in many jurisdictions. This is not legal advice.');
  }
  if (!termsPage) add('Terms Page Not Found', 'low', 'Footer / navigation', 'No terms & conditions link was found.', 'Terms set expectations for how your site or services may be used.');
  if (trackerList.length > 0 && !cookieNotice) {
    add('Tracking Scripts Without a Visible Cookie Notice', 'medium', 'Page scripts',
      `Detected: ${trackerList.join(', ')}. No cookie notice or consent tool was detected.`,
      'Many jurisdictions (e.g. EU/UK) require consent before non-essential tracking. Whether this applies to you depends on your audience — confirm with a legal professional. This tool does not certify compliance.');
  }

  return { issues, report };
}

module.exports = { analyzeBusiness };
