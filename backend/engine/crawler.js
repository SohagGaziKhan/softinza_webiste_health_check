/**
 * Softinza Website Health Checker — Crawler
 * Crawls a site (same-domain, page-limited) and captures raw data
 * (HTML, response headers, status, timing, redirect chain) for every audit
 * module to consume. This module does NOT detect issues — it only
 * gathers facts. Issue detection lives in the per-category modules.
 */

const axios = require('axios');
const cheerio = require('cheerio');
const { URL } = require('url');
const { fetchUrl, probeUrl, mapLimit, USER_AGENT } = require('./http');

const ASSET_EXT = /\.(jpe?g|png|gif|webp|avif|svg|ico|bmp|pdf|zip|rar|7z|gz|mp4|mp3|webm|mov|avi|css|js|mjs|json|xml|txt|woff2?|ttf|otf|eot|docx?|xlsx?|pptx?|apk|exe|dmg)(\?.*)?$/i;
const stripWww = (h) => (h || '').toLowerCase().replace(/^www\./, '');

class RawPage {
  constructor(url) {
    this.url = url;
    this.finalUrl = url;
    this.statusCode = null;
    this.headers = {};
    this.html = null;
    this.redirectChain = [];
    this.contentType = null;
    this.error = null;
    this.responseTimeMs = null;
    this.sizeBytes = null;
    this.internalLinks = [];
    this.externalLinks = [];
    this._dom = null;
  }

  /** Parsed DOM, cached so many modules can share one parse. */
  dom() {
    if (!this.html) return null;
    if (!this._dom) this._dom = cheerio.load(this.html);
    return this._dom;
  }

  get baseUrl() { return this.finalUrl || this.url; }
}

class SiteCrawler {
  constructor(startUrl, { maxPages = 20, delayMs = 500, renderer = null, seedUrls = [], followLinks = true } = {}) {
    this.followLinks = followLinks; // false = only scan the URLs given (URL-list mode)
    this.renderer = renderer; // optional headless-browser renderer for JavaScript-built sites
    this.startUrl = startUrl.replace(/\/$/, '');
    const parsed = new URL(this.startUrl);
    this.domain = parsed.hostname;
    this.origin = parsed.origin;
    this.maxPages = maxPages;
    this.delayMs = delayMs;
    this.visited = new Set();
    this.queue = [this.startUrl, ...seedUrls.map((u) => u.replace(/\/$/, '')).filter((u) => u !== this.startUrl)];
    this.pages = [];
    this.exhausted = false; // true when the queue ran dry before the page limit
  }

  sameDomain(url) {
    try {
      return stripWww(new URL(url).hostname) === stripWww(this.domain);
    } catch (e) {
      return false;
    }
  }

  normalize(base, link) {
    if (!link || /^(mailto:|tel:|javascript:|#|data:|sms:|whatsapp:)/i.test(link.trim())) return null;
    try {
      const joined = new URL(link.trim(), base);
      if (!/^https?:$/.test(joined.protocol)) return null;
      joined.hash = '';
      return joined.toString();
    } catch (e) {
      return null;
    }
  }

  /** Stores the HTML on the page and extracts its internal/external links. */
  _ingest(page, html) {
    page.html = html;
    page.sizeBytes = Buffer.byteLength(html);
    const $ = page.dom();
    $('a[href]').each((_, el) => {
      const normalized = this.normalize(page.baseUrl, $(el).attr('href'));
      if (!normalized) return;
      if (this.sameDomain(normalized)) page.internalLinks.push(normalized);
      else page.externalLinks.push(normalized);
    });
    page.internalLinks = [...new Set(page.internalLinks)];
    page.externalLinks = [...new Set(page.externalLinks)];
  }

  /** Loads the page in a real browser and reads the HTML AFTER JavaScript has run. */
  async fetchRendered(url) {
    const page = new RawPage(url);
    const started = Date.now();
    try {
      const r = await this.renderer.render(url);
      page.responseTimeMs = Date.now() - started;
      page.statusCode = r.status;
      page.headers = r.headers || {};
      page.contentType = r.contentType || 'text/html';
      page.finalUrl = r.finalUrl || url;
      if (page.finalUrl !== url) page.redirectChain = [url, page.finalUrl];
      page.renderedBy = 'browser';
      page.globals = r.globals || [];
      if (r.status === 200 && r.html) this._ingest(page, r.html);
    } catch (e) {
      page.responseTimeMs = Date.now() - started;
      page.error = e.message.split('\n')[0];
    }
    return page;
  }

  async fetchPage(url) {
    if (this.renderer) return this.fetchRendered(url);
    const page = new RawPage(url);
    const started = Date.now();
    try {
      const resp = await axios.get(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
        timeout: 15000,
        maxRedirects: 10,
        maxContentLength: 5 * 1024 * 1024,
        validateStatus: () => true,
      });
      page.responseTimeMs = Date.now() - started;
      page.statusCode = resp.status;
      page.headers = resp.headers;
      page.contentType = resp.headers['content-type'] || '';
      const finalUrl = resp.request?.res?.responseUrl;
      if (finalUrl && finalUrl !== url) {
        page.finalUrl = finalUrl;
        page.redirectChain = [url, finalUrl];
      }

      if (page.statusCode === 200 && page.contentType.includes('text/html')) {
        this._ingest(page, typeof resp.data === 'string' ? resp.data : String(resp.data));
      }
    } catch (e) {
      page.responseTimeMs = Date.now() - started;
      page.error = e.message;
    }
    return page;
  }

  async crawl() {
    while (this.queue.length > 0 && this.visited.size < this.maxPages) {
      const url = this.queue.shift();
      if (this.visited.has(url)) continue;
      this.visited.add(url);

      const page = await this.fetchPage(url);
      this.pages.push(page);

      // If the site redirected us to its www/non-www twin, keep crawling there.
      if (this.pages.length === 1 && page.finalUrl) {
        try {
          const f = new URL(page.finalUrl);
          if (stripWww(f.hostname) === stripWww(this.domain)) { this.domain = f.hostname; this.origin = f.origin; }
        } catch (e) { /* ignore */ }
      }

      if (page.html && this.followLinks) {
        for (const link of page.internalLinks) {
          if (ASSET_EXT.test(new URL(link).pathname)) continue; // don't spend crawl budget on files
          if (!this.visited.has(link) && !this.queue.includes(link)) this.queue.push(link);
        }
      }
      if (this.queue.length > 0 && this.visited.size < this.maxPages) {
        await new Promise((r) => setTimeout(r, this.delayMs));
      }
    }
    this.exhausted = this.queue.filter((u) => !this.visited.has(u)).length === 0;
    return this.pages;
  }

  async _getText(path) {
    const r = await fetchUrl(`${this.origin}${path}`, { timeout: 8000, maxContentLength: 3 * 1024 * 1024, responseType: 'text' });
    return r;
  }

  async fetchRobotsTxt() {
    const r = await this._getText('/robots.txt');
    if (!r.ok || r.status !== 200) return null;
    const type = String(r.headers['content-type'] || '');
    const body = typeof r.data === 'string' ? r.data : '';
    // A "robots.txt" that is really an HTML page is a soft-404, not a real file.
    if (type.includes('html') || /^\s*<(!doctype|html)/i.test(body)) return null;
    return body;
  }

  /**
   * Returns the raw sitemap text (for backward compatibility) — or null.
   * Full parsing, including sitemap indexes, is done by loadSitemap().
   */
  async fetchSitemap() {
    const r = await this._getText('/sitemap.xml');
    if (!r.ok || r.status !== 200) return null;
    const body = typeof r.data === 'string' ? r.data : '';
    if (/^\s*<(!doctype html|html)/i.test(body)) return null;
    return body;
  }

  /**
   * Reads sitemap.xml (+ any `Sitemap:` lines in robots.txt), follows sitemap
   * indexes (max 5 child files) and returns the URL list.
   */
  async loadSitemap(robotsTxt, rawSitemap) {
    const out = { found: false, sources: [], urls: [], errors: [], truncated: false };
    const sources = new Set();
    if (rawSitemap) sources.add(`${this.origin}/sitemap.xml`);
    if (robotsTxt) {
      for (const m of robotsTxt.matchAll(/^\s*sitemap:\s*(\S+)/gim)) sources.add(m[1]);
    }
    if (sources.size === 0) return out;
    out.found = true;

    const seen = new Set();
    const MAX_FILES = 6;
    const MAX_URLS = 5000;
    const queue = [...sources];
    let files = 0;
    while (queue.length && files < MAX_FILES) {
      const src = queue.shift();
      if (seen.has(src)) continue;
      seen.add(src);
      files += 1;
      let text = null;
      if (src === `${this.origin}/sitemap.xml` && rawSitemap) text = rawSitemap;
      else {
        const r = await fetchUrl(src, { timeout: 10000, maxContentLength: 5 * 1024 * 1024, responseType: 'text' });
        if (!r.ok || r.status !== 200) { out.errors.push(`${src} could not be fetched (${r.ok ? 'HTTP ' + r.status : r.error})`); continue; }
        text = typeof r.data === 'string' ? r.data : '';
      }
      out.sources.push(src);
      const $ = cheerio.load(text, { xmlMode: true });
      const hasUrlset = $('urlset').length > 0;
      const hasIndex = $('sitemapindex').length > 0;
      if (!hasUrlset && !hasIndex) { out.errors.push(`${src} is not valid sitemap XML (no <urlset> or <sitemapindex>)`); continue; }
      if (hasIndex) $('sitemap > loc').each((_, el) => queue.push($(el).text().trim()));
      if (hasUrlset) {
        $('url > loc').each((_, el) => {
          if (out.urls.length < MAX_URLS) out.urls.push($(el).text().trim());
          else out.truncated = true;
        });
      }
    }
    out.urls = [...new Set(out.urls)];
    return out;
  }

  /**
   * Checks the status of URLs the crawler did not fetch itself (links beyond
   * the page limit, external links, sitemap samples). Returns Map(url -> {status, error}).
   */
  async checkLinks(urls, { limit = 40, concurrency = 6 } = {}) {
    const unique = [...new Set(urls)].slice(0, limit);
    const results = await mapLimit(unique, concurrency, async (u) => {
      const r = await probeUrl(u, { timeout: 8000 });
      return { url: u, status: r.ok ? r.status : null, error: r.ok ? null : r.error, finalUrl: r.finalUrl, blocked: !!r.blocked };
    });
    return new Map(results.map((r) => [r.url, r]));
  }
}

module.exports = { SiteCrawler, RawPage, ASSET_EXT, stripWww };
