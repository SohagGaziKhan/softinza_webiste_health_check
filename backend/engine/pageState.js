/**
 * Page-state helpers:
 *  - looksLikeJsShell: the server sends an almost empty page and JavaScript builds the real content.
 *  - detectBotWall:   the site answered the scanner with a block, consent or login page instead of the real page.
 * Both make a score unreliable, so the scan reports them instead of pretending.
 */
const { stripWww } = require('./crawler');

function textOf(page) {
  const $ = page.dom();
  const c = $('body').clone();
  c.find('script,style,noscript,template').remove();
  return (c.html() || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function looksLikeJsShell(page) {
  if (!page || !page.html) return false;
  const $ = page.dom();
  const text = textOf(page);
  const hasRoot = $('#root, #app, #__next, #__nuxt, app-root, #svelte').length > 0;
  return text.length < 150 && $('script[src]').length > 0 && (hasRoot || $('body').children().length <= 3);
}

const WALL_TITLE = /just a moment|attention required|access denied|are you a (robot|human)|captcha|verify you are human|security check|request blocked|pardon our interruption|before you continue|unusual traffic|log ?in|sign ?in|forbidden/i;
const WALL_HOST = /(^|\.)(consent|accounts|login|signin|auth|sso)\./i;

function detectBotWall(page, startUrl) {
  const reasons = [];
  if (!page) return { blocked: false, reasons };
  const h = page.headers || {};
  const server = String(h.server || '').toLowerCase();
  const guard = /cloudflare|akamai|sucuri|incapsula|datadome|perimeterx/.test(`${server} ${Object.keys(h).join(' ')}`);
  if ([401, 403, 429, 503].includes(page.statusCode)) reasons.push(`The site answered with HTTP ${page.statusCode}${guard ? ' (a bot-protection service is in front of it)' : ''}.`);
  try {
    const a = new URL(page.finalUrl || page.url); const b = new URL(startUrl);
    if (stripWww(a.hostname) !== stripWww(b.hostname) && WALL_HOST.test(a.hostname)) reasons.push(`The scanner was redirected to ${a.hostname}, which looks like a consent or login page.`);
  } catch (e) { /* ignore */ }
  if (page.html) {
    const title = (page.dom()('title').first().text() || '').trim();
    if (WALL_TITLE.test(title) && page.internalLinks.length <= 6) reasons.push(`The page title is "${title.slice(0, 70)}", which looks like a login, consent or bot-check page.`);
  }
  return { blocked: reasons.length > 0, reasons };
}

module.exports = { looksLikeJsShell, detectBotWall, textOf };
