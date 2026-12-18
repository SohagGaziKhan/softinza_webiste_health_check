/**
 * Technology detection: what the website appears to be built with.
 * Evidence = HTML, response headers, cookies, script/stylesheet URLs and (when a
 * browser ran) the JavaScript objects live in the page. Best effort only:
 * sites can hide or fake these signals, so every item carries a confidence level.
 */
const { makeIssue } = require('../engine/issueSchema');

const H = (h, k) => { const v = h?.[k]; return Array.isArray(v) ? v.join(', ') : v ? String(v) : ''; };
const verCmp = (a, b) => { const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number); for (let i = 0; i < 3; i += 1) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };

function detectTechnology(pages, { staticHome = null, browserGlobals = [], jsShell = false, rendered = false } = {}) {
  const home = pages.find((p) => p.html) || pages[0];
  const found = new Map(); // name -> {name, category, version, confidence, evidence[]}
  const add = (name, category, { version = null, confidence = 'medium', evidence }) => {
    const cur = found.get(name) || { name, category, version: null, confidence, evidence: [] };
    if (version && !cur.version) cur.version = version;
    if (evidence && !cur.evidence.includes(evidence)) cur.evidence.push(evidence);
    const rank = { low: 0, medium: 1, high: 2 };
    if (rank[confidence] > rank[cur.confidence]) cur.confidence = confidence;
    found.set(name, cur);
  };
  if (!home) return { issues: [], report: { technologies: [], renderingMode: 'unknown', summary: 'No page could be read.' } };

  const headers = { ...(home.headers || {}), ...(staticHome?.headers || {}) };
  const html = `${home.html || ''}\n${staticHome?.html || ''}`;
  const cookies = H(headers, 'set-cookie');
  const srcs = [...new Set(pages.slice(0, 3).flatMap((p) => (p.html ? p.dom()('script[src], link[href]').map((_, e) => p.dom()(e).attr('src') || p.dom()(e).attr('href')).get() : [])))];
  const allSrc = srcs.join('\n');

  // ---------- browser-confirmed (strongest)
  for (const g of browserGlobals) {
    const cat = ['jQuery', 'Bootstrap', 'Stripe.js'].includes(g.name) ? 'Library' : /Analytics|Pixel/.test(g.name) ? 'Analytics' : ['WordPress', 'Shopify', 'Webflow'].includes(g.name) ? 'CMS / Platform' : 'Frontend framework';
    add(g.name, cat, { version: g.version, confidence: 'high', evidence: `Running in the browser (${g.evidence})` });
  }

  // ---------- servers / hosting / CDN (headers)
  const server = H(headers, 'server'); const powered = H(headers, 'x-powered-by');
  if (/cloudflare/i.test(server) || headers['cf-ray']) add('Cloudflare', 'CDN / Hosting', { confidence: 'high', evidence: headers['cf-ray'] ? 'cf-ray header' : 'Server: cloudflare' });
  if (/vercel/i.test(server) || headers['x-vercel-id']) add('Vercel', 'CDN / Hosting', { confidence: 'high', evidence: headers['x-vercel-id'] ? 'x-vercel-id header' : 'Server: Vercel' });
  if (/netlify/i.test(server) || headers['x-nf-request-id']) add('Netlify', 'CDN / Hosting', { confidence: 'high', evidence: 'Netlify header' });
  if (headers['x-amz-cf-id'] || /cloudfront/i.test(H(headers, 'via'))) add('AWS CloudFront', 'CDN / Hosting', { confidence: 'high', evidence: 'CloudFront header' });
  if (/github\.com/i.test(server)) add('GitHub Pages', 'CDN / Hosting', { confidence: 'high', evidence: 'Server: GitHub.com' });
  if (headers['x-fastly-request-id'] || /fastly/i.test(H(headers, 'x-served-by') + H(headers, 'via'))) add('Fastly', 'CDN / Hosting', { confidence: 'medium', evidence: 'Fastly header' });
  if (/akamai/i.test(server) || headers['x-akamai-transformed']) add('Akamai', 'CDN / Hosting', { confidence: 'medium', evidence: 'Akamai header' });
  if (headers['x-render-origin-server']) add('Render', 'CDN / Hosting', { confidence: 'high', evidence: 'x-render-origin-server header' });
  if (/vegur/i.test(H(headers, 'via'))) add('Heroku', 'CDN / Hosting', { confidence: 'medium', evidence: 'Via: vegur' });
  if (/firebase/i.test(`${H(headers, 'x-firebase-hosting-version')}${H(headers, 'server')}`) || headers['x-firebase-hosting-version']) add('Firebase Hosting', 'CDN / Hosting', { confidence: 'medium', evidence: 'Firebase header' });
  const sm = server.match(/(nginx|apache|litespeed|openresty|microsoft-iis|caddy|gunicorn|uvicorn)\/?([\d.]+)?/i);
  if (sm) add(sm[1][0].toUpperCase() + sm[1].slice(1).toLowerCase(), 'Web server', { version: sm[2] || null, confidence: 'high', evidence: `Server: ${server}` });
  const pm = powered.match(/(PHP|Express|ASP\.NET|Next\.js|Phusion Passenger)\/?([\d.]+)?/i);
  if (pm) add(pm[1], /PHP|ASP/i.test(pm[1]) ? 'Language / runtime' : 'Backend framework', { version: pm[2] || null, confidence: 'high', evidence: `X-Powered-By: ${powered}` });
  if (headers['x-aspnet-version']) add('ASP.NET', 'Language / runtime', { version: headers['x-aspnet-version'], confidence: 'high', evidence: 'X-AspNet-Version header' });
  if (/laravel_session|XSRF-TOKEN/.test(cookies)) add('Laravel', 'Backend framework', { confidence: 'medium', evidence: 'Laravel session/XSRF cookie' });
  if (/PHPSESSID/.test(cookies)) add('PHP', 'Language / runtime', { confidence: 'medium', evidence: 'PHPSESSID cookie' });
  if (/csrftoken=/.test(cookies)) add('Django', 'Backend framework', { confidence: 'low', evidence: 'csrftoken cookie' });
  if (/_rails|_session_id/.test(cookies) && headers['x-runtime']) add('Ruby on Rails', 'Backend framework', { confidence: 'low', evidence: 'x-runtime header + session cookie' });
  if (/connect\.sid/.test(cookies)) add('Express (Node.js)', 'Backend framework', { confidence: 'low', evidence: 'connect.sid cookie' });

  // ---------- CMS / platforms (HTML)
  const gen = (html.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)["']/i) || [])[1] || (html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']generator["']/i) || [])[1] || H(headers, 'x-generator');
  if (gen) {
    const m = gen.match(/^([A-Za-z0-9 .+-]+?)\s*v?(\d+(?:\.\d+)+)?$/);
    add((m && m[1].trim()) || gen, 'CMS / Platform', { version: m && m[2], confidence: 'high', evidence: `Generator tag: ${gen}` });
  }
  if (/\/wp-content\/|\/wp-includes\//.test(html + allSrc)) add('WordPress', 'CMS / Platform', { confidence: 'high', evidence: 'wp-content / wp-includes paths' });
  if (/cdn\.shopify\.com/.test(html + allSrc)) add('Shopify', 'CMS / Platform', { confidence: 'high', evidence: 'cdn.shopify.com assets' });
  if (/static\.wixstatic\.com|wix-bi-session/.test(html + allSrc) || headers['x-wix-request-id']) add('Wix', 'CMS / Platform', { confidence: 'high', evidence: 'Wix assets/header' });
  if (/static1\.squarespace\.com/.test(html + allSrc)) add('Squarespace', 'CMS / Platform', { confidence: 'high', evidence: 'squarespace assets' });
  if (/data-wf-page|assets\.website-files\.com|webflow\.js/.test(html + allSrc)) add('Webflow', 'CMS / Platform', { confidence: 'high', evidence: 'Webflow attributes/assets' });
  if (/\/sites\/default\/files\//.test(html)) add('Drupal', 'CMS / Platform', { confidence: 'medium', evidence: '/sites/default/files paths' });
  if (/Mage\.Cookies|\/static\/version\d+\/frontend\//.test(html + allSrc)) add('Magento', 'CMS / Platform', { confidence: 'medium', evidence: 'Magento assets' });
  if (/content="Ghost/i.test(html)) add('Ghost', 'CMS / Platform', { confidence: 'high', evidence: 'Ghost generator' });
  if (/\/_next\/static\//.test(html + allSrc) || /__NEXT_DATA__/.test(html)) add('Next.js', 'Frontend framework', { confidence: 'high', evidence: '/_next/static assets or __NEXT_DATA__' });
  if (/\/_nuxt\//.test(html + allSrc) || /window\.__NUXT__/.test(html)) add('Nuxt', 'Frontend framework', { confidence: 'high', evidence: '/_nuxt assets or __NUXT__' });
  if (/___gatsby|gatsby-/.test(html)) add('Gatsby', 'Frontend framework', { confidence: 'medium', evidence: 'Gatsby markers' });
  if (/astro-island|content="Astro/i.test(html)) add('Astro', 'Frontend framework', { confidence: 'high', evidence: 'Astro markers' });
  if (/\/_app\/immutable\//.test(html + allSrc)) add('SvelteKit', 'Frontend framework', { confidence: 'high', evidence: '/_app/immutable assets' });
  if (/ng-version=["']([\d.]+)/.test(html)) add('Angular', 'Frontend framework', { version: RegExp.$1, confidence: 'high', evidence: 'ng-version attribute' });
  if (/data-v-[0-9a-f]{6,}|data-v-app/.test(html)) add('Vue', 'Frontend framework', { confidence: 'medium', evidence: 'data-v-* attributes' });
  if (/data-reactroot/.test(html)) add('React', 'Frontend framework', { confidence: 'medium', evidence: 'data-reactroot attribute' });
  if (/\/static\/js\/main\.[0-9a-f]+\.(chunk\.)?js/.test(allSrc)) add('Create React App', 'Build tool', { confidence: 'medium', evidence: '/static/js/main.[hash].js bundle' });
  if (/\/@vite\/client/.test(html)) add('Vite', 'Build tool', { confidence: 'high', evidence: '/@vite/client (development server)' });
  else if (/\/assets\/index-[\w-]{6,}\.js/.test(allSrc)) add('Vite', 'Build tool', { confidence: 'medium', evidence: '/assets/index-[hash].js module bundle (Vite-style output)' });
  if (/webpackJsonp|webpackChunk/.test(html)) add('Webpack', 'Build tool', { confidence: 'low', evidence: 'webpack runtime marker' });

  // ---------- libraries (versions from file names)
  const jq = allSrc.match(/jquery[-.\/@](\d+\.\d+\.\d+)(?:\.min)?(?:\.js)?/i);
  if (jq) add('jQuery', 'Library', { version: jq[1], confidence: 'high', evidence: `Script URL contains jQuery ${jq[1]}` });
  else if (/jquery(\.min)?\.js/i.test(allSrc)) add('jQuery', 'Library', { confidence: 'medium', evidence: 'jquery script file' });
  const bs = allSrc.match(/bootstrap[-.\/@](?:dist\/)?(\d+\.\d+\.\d+)/i);
  if (bs) add('Bootstrap', 'Library', { version: bs[1], confidence: 'high', evidence: `Asset URL contains Bootstrap ${bs[1]}` });
  else if (/bootstrap(\.min)?\.(css|js)/i.test(allSrc)) add('Bootstrap', 'Library', { confidence: 'medium', evidence: 'bootstrap file' });
  if (/cdn\.tailwindcss\.com/.test(allSrc) || /tailwindcss v\d/.test(html)) add('Tailwind CSS', 'Library', { confidence: 'high', evidence: 'Tailwind CDN or CSS banner' });
  else if (home.html) {
    const toks = (home.html.match(/class=["'][^"']+["']/g) || []).join(' ').split(/\s+/);
    const tw = toks.filter((t) => /^(flex|grid|items-center|justify-(between|center)|px-\d|py-\d|mt-\d|mb-\d|text-(xs|sm|base|lg|xl|\d?xl)|rounded(-\w+)?|bg-\w+(-\d+)?|gap-\d)$/.test(t)).length;
    if (tw >= 40) add('Tailwind CSS', 'Library', { confidence: 'medium', evidence: `${tw} Tailwind-style utility classes (heuristic)` });
  }
  if (/font-?awesome/i.test(allSrc)) add('Font Awesome', 'Library', { confidence: 'high', evidence: 'Font Awesome files' });
  if (/fonts\.googleapis\.com/.test(allSrc)) add('Google Fonts', 'Library', { confidence: 'high', evidence: 'fonts.googleapis.com' });
  if (/googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]+/.test(html + allSrc)) add('Google Tag Manager', 'Analytics', { confidence: 'high', evidence: 'GTM container' });
  if (/google-analytics\.com|googletagmanager\.com\/gtag/.test(html + allSrc)) add('Google Analytics', 'Analytics', { confidence: 'high', evidence: 'gtag / analytics.js' });
  if (/connect\.facebook\.net/.test(html + allSrc)) add('Meta Pixel', 'Analytics', { confidence: 'high', evidence: 'connect.facebook.net' });
  if (/static\.hotjar\.com/.test(html + allSrc)) add('Hotjar', 'Analytics', { confidence: 'high', evidence: 'Hotjar script' });
  if (/clarity\.ms/.test(html + allSrc)) add('Microsoft Clarity', 'Analytics', { confidence: 'high', evidence: 'clarity.ms' });

  // ---------- derived
  if (!found.has('React') && !found.has('Vue') && !found.has('Angular') && jsShell && found.has('Vite')) {
    add('JavaScript single-page app', 'Frontend framework', { confidence: 'medium', evidence: 'Empty page + module bundle (framework could not be identified without a browser)' });
  }
  const renderingMode = rendered || jsShell ? 'client-rendered (JavaScript builds the page in the browser)' : found.has('Next.js') || found.has('Nuxt') || found.has('Astro') || found.has('SvelteKit') ? 'server-rendered / pre-rendered' : 'server-rendered or static HTML';
  const rank = { high: 0, medium: 1, low: 2 };
  const technologies = [...found.values()].sort((a, b) => rank[a.confidence] - rank[b.confidence] || a.category.localeCompare(b.category));

  // ---------- issues: outdated / exposed
  const issues = [];
  const add2 = (title, severity, evidence, explanation) => issues.push(makeIssue({ category: 'Security', title, severity, affectedUrl: home.url, location: 'Technology', evidence, explanation }));
  const j = found.get('jQuery'); if (j?.version && verCmp(j.version, '3.5.0') < 0) add2('Outdated JavaScript Library (jQuery)', 'medium', `jQuery ${j.version} detected. Versions before 3.5.0 have known cross-site-scripting (XSS) vulnerabilities.`, 'Old library versions with published vulnerabilities are an easy target. Upgrade to a current release.');
  const b = found.get('Bootstrap'); if (b?.version && verCmp(b.version, '4.0.0') < 0) add2('Outdated CSS Framework (Bootstrap)', 'low', `Bootstrap ${b.version} detected. Bootstrap 3 and older no longer receive security fixes.`, 'Unsupported frameworks stop getting fixes. Plan an upgrade.');
  if (found.get('AngularJS')) add2('End-of-Life Framework (AngularJS)', 'medium', 'AngularJS (version 1.x) was detected. It reached end of life in December 2021.', 'AngularJS no longer receives security updates.');
  if (gen && /\d+\.\d+/.test(gen)) add2('Generator Tag Reveals Software Version', 'low', `Generator tag: "${gen}".`, 'Publishing the exact version helps attackers look for known exploits. Remove the generator tag.');

  const names = (cat) => technologies.filter((t) => t.category === cat).map((t) => (t.version ? `${t.name} ${t.version}` : t.name));
  const fe = names('Frontend framework'); const cms = names('CMS / Platform'); const host = names('CDN / Hosting'); const srv = names('Web server'); const be = [...names('Backend framework'), ...names('Language / runtime')]; const bt = names('Build tool'); const ui = names('Library').filter((x) => /Tailwind|Bootstrap/.test(x));
  const parts = [];
  if (cms.length) parts.push(`Platform: ${cms.join(', ')}`);
  if (fe.length) parts.push(`Frontend: ${[...fe, ...bt, ...ui].join(', ')}`); else if (bt.length || ui.length) parts.push(`Frontend: ${[...bt, ...ui].join(', ')}`);
  if (be.length || srv.length) parts.push(`Server: ${[...srv, ...be].join(', ')}`);
  if (host.length) parts.push(`Hosting/CDN: ${host.join(', ')}`);
  const summary = parts.length ? `${parts.join(' · ')} · Rendering: ${renderingMode}` : `Could not identify the technology from public signals · Rendering: ${renderingMode}`;

  return { issues, report: { technologies, renderingMode, summary, note: 'Detection uses public signals (HTML, headers, cookies, file names and, when a browser ran, live page objects). It is best-effort: a site can hide or fake these, and backend languages are often invisible.' } };
}

module.exports = { detectTechnology };
