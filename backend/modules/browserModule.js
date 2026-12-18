/**
 * Deep browser check (optional, uses a headless Chromium via Playwright).
 *
 * Desktop load  -> JavaScript errors, failed network requests, blocked mixed content.
 * Mobile load   -> real horizontal overflow, small tap targets, tiny text.
 * Both          -> sampled colour-contrast measurement (skips elements on
 *                  background images/gradients, so it is a sample, not a
 *                  full WCAG audit).
 *
 * Requirements on the server:  npm i playwright   and   npx playwright install chromium
 * If Playwright is not installed the scan continues without this module.
 *
 * Safety: every request the page makes is checked against the same
 * private-network guard as the rest of the tool, so a scanned page cannot use
 * the browser to reach internal addresses.
 */
const fs = require('fs');
const path = require('path');
const { makeIssue } = require('../engine/issueSchema');
const { isPublicHost } = require('../engine/http');

let active = 0;
const MAX_CONCURRENT = parseInt(process.env.BROWSER_MAX_CONCURRENT || '3', 10);

/** axe-core (free accessibility engine) is optional: npm i axe-core. Without it the built-in accessibility checks still run. */
function loadAxeSource() {
  if (process.env.AXE_SOURCE_PATH) {
    try { return fs.readFileSync(process.env.AXE_SOURCE_PATH, 'utf8'); } catch (e) { /* fall through to the installed package */ }
  }
  try { return fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch (e) { return null; }
}
// Rules our own static checks already cover (avoids counting the same problem twice)
const AXE_SKIP = new Set(['image-alt', 'label', 'heading-order', 'link-name', 'button-name', 'html-has-lang', 'duplicate-id', 'duplicate-id-active', 'duplicate-id-aria', 'color-contrast', 'document-title', 'meta-viewport']);
const AXE_SEVERITY = { critical: 'high', serious: 'medium', moderate: 'low', minor: 'low' };

function loadPlaywright() {
  for (const name of ['playwright', 'playwright-core']) {
    try { return require(name); } catch (e) { /* try next */ }
  }
  return null;
}

// Runs inside the page. Must be self-contained.
function inPageMetrics(expectedWidth) {
  // On an emulated phone, Chrome widens innerWidth when content overflows, so compare
  // against the device width we asked for instead.
  const vw = expectedWidth || window.innerWidth;
  const doc = document.documentElement;
  const sw = Math.max(doc.scrollWidth, document.body ? document.body.scrollWidth : 0);
  const sel = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
  const visible = (el, r, cs) => r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity || '1') > 0;
  const clippedByAncestor = (el) => {
    let p = el.parentElement;
    while (p && p !== document.body && p !== document.documentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
      p = p.parentElement;
    }
    return false;
  };

  const overflowEls = [];
  if (sw > vw + 2) {
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      if (!visible(el, r, cs) || cs.position === 'fixed') continue;
      if (r.right > vw + 2 && !clippedByAncestor(el)) { overflowEls.push(`${sel(el)} (${Math.round(r.width)}px wide)`); if (overflowEls.length >= 5) break; }
    }
  }

  const tapSelector = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [onclick]';
  const small = []; let tapChecked = 0;
  for (const el of document.querySelectorAll(tapSelector)) {
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (!visible(el, r, cs)) continue;
    if (el.tagName === 'A' && cs.display === 'inline') continue; // inline text links are exempt
    tapChecked += 1;
    if (r.width < 44 || r.height < 44) small.push(`${sel(el)} ${Math.round(r.width)}×${Math.round(r.height)}px`);
  }

  const tiny = []; let textChecked = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode()) && textChecked < 1500) {
    const t = n.nodeValue.trim();
    if (t.length < 4 || !n.parentElement) continue;
    const el = n.parentElement;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (!visible(el, r, cs)) continue;
    textChecked += 1;
    const fs = parseFloat(cs.fontSize);
    if (fs < 12) tiny.push(`"${t.slice(0, 30)}" ${fs}px`);
  }

  // axe-core catches this when available, but keep a small built-in check so
  // the result remains useful when axe is unavailable or a site uses a custom
  // accessibility rule set.
  const ariaHiddenFocusable = [];
  for (const el of document.querySelectorAll('[aria-hidden="true"]')) {
    const selector = 'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';
    if (el.matches(selector) || el.querySelector(selector)) ariaHiddenFocusable.push(sel(el));
    if (ariaHiddenFocusable.length >= 10) break;
  }

  // colour contrast sample
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined || Number.isNaN(p[3]) ? 1 : p[3] }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  const bgOf = (el) => {
    const layers = []; let e = el;
    while (e && e.nodeType === 1) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
      e = e.parentElement;
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base);
    return base;
  };
  const failures = []; let sampled = 0; const seen = new Set();
  const w2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let m;
  while ((m = w2.nextNode()) && sampled < 400) {
    const t = m.nodeValue.trim();
    if (t.length < 3 || !m.parentElement) continue;
    const el = m.parentElement;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (!visible(el, r, cs)) continue;
    const fg = parse(cs.color); const bg = bgOf(el);
    if (!fg || !bg) continue;
    const fgB = fg.a < 1 ? blend(fg, bg) : fg;
    const key = `${cs.color}|${JSON.stringify(bg)}|${cs.fontSize}`;
    if (seen.has(key)) continue;
    seen.add(key); sampled += 1;
    const L1 = lum(fgB); const L2 = lum(bg);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const fs = parseFloat(cs.fontSize); const bold = parseInt(cs.fontWeight, 10) >= 700;
    const large = fs >= 24 || (fs >= 18.66 && bold);
    if (ratio < (large ? 3 : 4.5)) failures.push({ text: t.slice(0, 40), ratio: Math.round(ratio * 100) / 100, fg: cs.color, bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`, size: fs });
  }

  return {
    viewport: vw, scrollWidth: sw, overflowEls,
    tap: { checked: tapChecked, small: small.length, examples: small.slice(0, 5) },
    text: { checked: textChecked, tiny: tiny.length, examples: tiny.slice(0, 5) },
    ariaHiddenFocusable,
    contrast: { sampled, failing: failures.length, examples: failures.slice(0, 5) },
  };
}

// Runs inside the page: which frameworks / libraries are actually running.
function detectGlobals() {
  const out = []; const w = window;
  const add = (name, version, evidence) => out.push({ name, version: version || null, evidence });
  const root = document.getElementById('root') || document.getElementById('app') || document.getElementById('__next') || document.body.firstElementChild;
  if (w.React && w.React.version) add('React', w.React.version, 'window.React');
  else if (root && Object.keys(root).some((k) => k.startsWith('__reactContainer') || k === '_reactRootContainer')) add('React', null, `React root container on #${root.id || 'root'}`);
  else if (document.querySelector('[data-reactroot]')) add('React', null, 'data-reactroot attribute');
  if (w.__VUE__ || (root && root.__vue_app__) || document.querySelector('[data-v-app]')) add('Vue', (w.Vue && w.Vue.version) || null, 'Vue app root');
  const ng = document.querySelector('[ng-version]'); if (ng) add('Angular', ng.getAttribute('ng-version'), 'ng-version attribute');
  if (w.angular && w.angular.version) add('AngularJS', w.angular.version.full, 'window.angular');
  if (w.__NEXT_DATA__) add('Next.js', (w.next && w.next.version) || null, 'window.__NEXT_DATA__');
  if (w.__NUXT__ || w.$nuxt) add('Nuxt', null, 'window.__NUXT__');
  if (w.___gatsby) add('Gatsby', null, 'window.___gatsby');
  if (w.__remixContext) add('Remix', null, 'window.__remixContext');
  if (document.querySelector('astro-island')) add('Astro', null, 'astro-island element');
  if (w.jQuery && w.jQuery.fn && w.jQuery.fn.jquery) add('jQuery', w.jQuery.fn.jquery, 'window.jQuery');
  if (w.bootstrap && w.bootstrap.Tooltip && w.bootstrap.Tooltip.VERSION) add('Bootstrap', w.bootstrap.Tooltip.VERSION, 'window.bootstrap');
  if (w.Shopify) add('Shopify', null, 'window.Shopify');
  if (w.wp && (w.wp.element || w.wp.hooks)) add('WordPress', null, 'window.wp');
  if (w.Webflow) add('Webflow', null, 'window.Webflow');
  if (w.dataLayer || w.gtag) add('Google Tag / Analytics', null, 'window.dataLayer');
  if (w.fbq) add('Meta Pixel', null, 'window.fbq');
  if (w.Stripe) add('Stripe.js', null, 'window.Stripe');
  return out;
}

/**
 * Headless-browser renderer used by the crawler for JavaScript-built sites
 * (React, Vue, Angular ...). Returns { render(url), close() } or { error }.
 * The caller MUST call close().
 */
async function createRenderer({ timeoutMs = 20000 } = {}) {
  const pw = loadPlaywright();
  if (!pw) return { error: 'Playwright is not installed on the server (npm i playwright && npx playwright install chromium).' };
  if (active >= MAX_CONCURRENT) return { error: 'The browser is busy with other scans. Try again shortly.' };
  active += 1;
  let browser;
  try {
    browser = await pw.chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  } catch (e) {
    active -= 1;
    const m = String(e.message).split('\n')[0];
    return { error: /Executable doesn't exist/i.test(m) ? 'Chromium is not installed. Run: npx playwright install chromium' : m };
  }
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await guardContext(context);
  let closed = false;
  return {
    async render(url) {
      const page = await context.newPage();
      try {
        const resp = await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
        try { await page.waitForLoadState('networkidle', { timeout: 6000 }); } catch (e) { /* some sites never go idle */ }
        await page.waitForTimeout(500);
        const headers = resp ? resp.headers() : {};
        return {
          html: await page.content(), status: resp ? resp.status() : 0, headers,
          contentType: headers['content-type'] || 'text/html', finalUrl: page.url(),
          globals: await page.evaluate(detectGlobals).catch(() => []),
        };
      } finally { await page.close().catch(() => {}); }
    },
    async close() { if (closed) return; closed = true; await browser.close().catch(() => {}); active -= 1; },
  };
}

async function guardContext(context) {
  await context.route('**/*', async (route) => {
    let u;
    try { u = new URL(route.request().url()); } catch (e) { return route.abort('blockedbyclient'); }
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(u.protocol)) return route.continue();
    if (!(await isPublicHost(u.hostname))) return route.abort('blockedbyclient');
    return route.continue();
  });
}

async function analyzeBrowser(urls, { maxPages = 3, timeoutMs = 70000, screenshotDir = null } = {}) {
  const empty = { issues: { Technical: [], Mobile: [], Accessibility: [] }, report: { ran: false, pages: [] }, notice: null };
  const pw = loadPlaywright();
  if (!pw) return { ...empty, notice: 'Deep browser check skipped: Playwright is not installed on the server (npm i playwright && npx playwright install chromium).' };
  if (active >= MAX_CONCURRENT) return { ...empty, notice: 'Deep browser check skipped: the browser is busy with another scan. Try again shortly.' };

  active += 1;
  let browser;
  const axeSrc = loadAxeSource();
  const out = { issues: { Technical: [], Mobile: [], Accessibility: [] }, report: { ran: true, engine: 'chromium', pages: [], axe: { available: !!axeSrc }, screenshots: {} }, notice: null };
  if (screenshotDir) fs.mkdirSync(screenshotDir, { recursive: true });
  const deadline = Date.now() + timeoutMs;
  try {
    browser = await pw.chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    for (const url of urls.slice(0, maxPages)) {
      if (Date.now() > deadline) { out.notice = 'Deep browser check stopped early (time limit).'; break; }
      const entry = { url, jsErrors: [], consoleErrors: [], failedRequests: [], mixedContent: [], mobile: null };

      // ---- desktop
      const dctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await guardContext(dctx);
      const dpage = await dctx.newPage();
      dpage.on('pageerror', (e) => entry.jsErrors.push(String(e.message || e).slice(0, 240)));
      dpage.on('console', (m) => {
        const text = m.text();
        if (/mixed content/i.test(text)) entry.mixedContent.push(text.slice(0, 240));
        else if (m.type() === 'error' && !/Failed to load resource/i.test(text)) entry.consoleErrors.push(text.slice(0, 240));
      });
      dpage.on('requestfailed', (r) => {
        const err = r.failure()?.errorText || '';
        if (/ERR_ABORTED|BLOCKED_BY_CLIENT/i.test(err)) return;
        entry.failedRequests.push({ url: r.url(), error: err, type: r.resourceType() });
      });
      dpage.on('response', (r) => { if (r.status() >= 400) entry.failedRequests.push({ url: r.url(), status: r.status(), type: r.request().resourceType() }); });
      let origin = null;
      try { origin = new URL(url).hostname.replace(/^www\./, ''); } catch (e) { /* ignore */ }
      try {
        await dpage.goto(url, { waitUntil: 'load', timeout: 20000 });
        await dpage.waitForTimeout(1200);
        entry.desktop = await dpage.evaluate(inPageMetrics, 1366);
        entry.globals = await dpage.evaluate(detectGlobals).catch(() => []);
        entry.cookies = await dctx.cookies().catch(() => []);
        if (screenshotDir && out.report.pages.length === 0) {
          await dpage.screenshot({ path: path.join(screenshotDir, 'desktop.jpg'), type: 'jpeg', quality: 55 }).then(() => { out.report.screenshots.desktop = true; }).catch(() => {});
        }
        if (axeSrc) {
          try {
            await dpage.addScriptTag({ content: axeSrc });
            entry.axe = await dpage.evaluate(async () => {
              const r = await window.axe.run(document, { resultTypes: ['violations'] });
              return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, nodes: v.nodes.length, target: v.nodes[0] && v.nodes[0].target && v.nodes[0].target.join(' '), html: v.nodes[0] && (v.nodes[0].html || '').slice(0, 140) }));
            });
          } catch (e) { entry.axeError = String(e.message).slice(0, 120); }
        }
      } catch (e) { entry.loadError = e.message.slice(0, 200); }
      await dctx.close();

      // ---- mobile
      const mctx = await browser.newContext({
        viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
      });
      await guardContext(mctx);
      const mpage = await mctx.newPage();
      try {
        await mpage.goto(url, { waitUntil: 'load', timeout: 20000 });
        await mpage.waitForTimeout(1000);
        entry.mobile = await mpage.evaluate(inPageMetrics, 375);
        if (screenshotDir && out.report.pages.length === 0) {
          await mpage.screenshot({ path: path.join(screenshotDir, 'mobile.jpg'), type: 'jpeg', quality: 55 }).then(() => { out.report.screenshots.mobile = true; }).catch(() => {});
        }
      } catch (e) { entry.mobileError = e.message.slice(0, 200); }
      await mctx.close();
      out.report.pages.push(entry);

      const add = (cat, title, severity, evidence, explanation, location = 'Rendered page') =>
        out.issues[cat].push(makeIssue({ category: cat, title, severity, affectedUrl: url, location, evidence, explanation }));

      // ---- issues: axe-core findings (rules not already covered by our own checks)
      for (const v of (entry.axe || []).filter((x) => !AXE_SKIP.has(x.id))) {
        add('Accessibility', `Accessibility: ${v.help}`, AXE_SEVERITY[v.impact] || 'low', `${v.nodes} element(s) affected. Example: ${v.target || ''} — ${v.html || ''}`, `Found by the axe-core accessibility engine (rule "${v.id}", impact ${v.impact}). Details: ${v.helpUrl}`, 'axe-core');
      }
      // ---- issues: JS errors / network
      if (entry.jsErrors.length) {
        add('Technical', 'JavaScript Errors on Page Load', 'high', `${entry.jsErrors.length} uncaught error(s): ${entry.jsErrors.slice(0, 2).join(' | ')}`, 'Uncaught JavaScript errors can break menus, forms, sliders or tracking and are invisible to visitors until something stops working.', 'Browser console');
      } else if (entry.consoleErrors.length) {
        add('Technical', 'JavaScript Console Errors', 'medium', `${entry.consoleErrors.length} console error(s): ${entry.consoleErrors.slice(0, 2).join(' | ')}`, 'Console errors point to code or resources that are not working as intended.', 'Browser console');
      }
      if (entry.mixedContent.length) add('Technical', 'Mixed Content Blocked by Browser', 'high', entry.mixedContent[0], 'The browser blocked insecure (HTTP) resources on a secure page, so parts of the page may be missing.', 'Browser console');
      if (entry.failedRequests.length) {
        const crit = entry.failedRequests.filter((f) => ['stylesheet', 'script', 'document', 'font', 'image'].includes(f.type) && (() => { try { return new URL(f.url).hostname.replace(/^www\./, '') === origin; } catch (e) { return false; } })());
        const list = entry.failedRequests.slice(0, 3).map((f) => `${f.status || f.error} ${f.url}`).join(' | ');
        add('Technical', 'Failed Network Requests', crit.length ? 'high' : 'medium', `${entry.failedRequests.length} request(s) failed: ${list}`, 'Missing files or blocked requests cause broken layouts, missing images or features that do not load.', 'Network');
      }
      if (entry.desktop?.ariaHiddenFocusable?.length) {
        add('Accessibility', 'Accessibility: ARIA hidden element must not be focusable', 'high', `${entry.desktop.ariaHiddenFocusable.length} aria-hidden element(s) contain focusable content: ${entry.desktop.ariaHiddenFocusable.slice(0, 3).join(', ')}.`, 'Focusable content inside aria-hidden elements can be reached by keyboard users while being hidden from assistive technology.', 'Rendered DOM');
      }
      // ---- issues: mobile
      const mob = entry.mobile;
      if (mob) {
        if (mob.scrollWidth > mob.viewport + 2) {
          add('Mobile', 'Horizontal Scrolling on Mobile', 'high', `Page is ${mob.scrollWidth}px wide on a ${mob.viewport}px screen${mob.overflowEls.length ? `; wider elements: ${mob.overflowEls.slice(0, 3).join(', ')}` : ''}.`, 'Visitors have to scroll sideways, a clear sign the layout does not fit small screens. Mobile visitors are often the majority.', 'Mobile layout (375px)');
        }
        if (mob.tap.small >= 3) add('Mobile', 'Small Tap Targets', 'medium', `${mob.tap.small} of ${mob.tap.checked} buttons/links are smaller than 44×44px, e.g. ${mob.tap.examples.slice(0, 2).join(', ')}.`, 'Tiny buttons are hard to tap accurately and frustrate mobile visitors.', 'Mobile layout (375px)');
        if (mob.text.tiny >= 5) add('Mobile', 'Tiny Text on Mobile', 'medium', `${mob.text.tiny} text element(s) below 12px, e.g. ${mob.text.examples.slice(0, 2).join(', ')}.`, 'Text under 12px is difficult to read on a phone without zooming.', 'Mobile layout (375px)');
      }
      // ---- issues: contrast (use the desktop sample; fall back to mobile)
      const c = entry.desktop?.contrast || mob?.contrast;
      if (c && c.failing > 0) {
        const ex = c.examples[0];
        add('Accessibility', 'Low Color Contrast', c.failing >= 5 ? 'medium' : 'low', `${c.failing} of ${c.sampled} sampled text styles fail WCAG contrast (e.g. "${ex.text}" ${ex.ratio}:1, ${ex.fg} on ${ex.bg}).`, 'Low-contrast text is hard to read for many people, especially in sunlight or with low vision. This is a sample: text on images/gradients is skipped.', 'Rendered styles');
      }
    }
  } catch (e) {
    out.notice = `Deep browser check could not run: ${String(e.message).split('\n')[0]}`;
    out.report.ran = false;
  } finally {
    if (browser) await browser.close().catch(() => {});
    active -= 1;
  }
  return out;
}

/** Runs fn(browser) with a managed browser slot. Returns fn's result, or { error } when no browser is available. */
async function withBrowser(fn) {
  const pw = loadPlaywright();
  if (!pw) return { error: 'Playwright is not installed on the server (npm i playwright && npx playwright install chromium).' };
  if (active >= MAX_CONCURRENT) return { error: 'The browser is busy with other scans. Try again shortly.' };
  active += 1;
  let browser;
  try {
    browser = await pw.chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    return await fn(browser);
  } catch (e) {
    const m = String(e.message).split('\n')[0];
    return { error: /Executable doesn't exist/i.test(m) ? 'Chromium is not installed. Run: npx playwright install chromium' : m };
  } finally {
    if (browser) await browser.close().catch(() => {});
    active -= 1;
  }
}

module.exports = { analyzeBrowser, createRenderer, detectGlobals, withBrowser, guardContext };
