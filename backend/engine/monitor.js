/**
 * Monitoring, alerts and re-scan reminders (file based, runs inside this server).
 *
 *  uptime  : checks the site every N minutes; emails when it is down (2 failed
 *            checks in a row) and when it recovers; SSL expiry reminders at
 *            30/14/7/3/1 days; slow-response alert.
 *  rescan  : emails a reminder to scan again every N days.
 *
 * Limits: the scheduler only runs while this Node process runs (a sleeping
 * free-tier host will miss checks), and email delivery depends on your mail
 * provider's limits. Every monitor needs email confirmation (double opt-in).
 */
const crypto = require('crypto');
const { store } = require('./store');
const { validateTargetUrl } = require('./safety');
const { fetchUrl } = require('./http');
const { sendMail } = require('./mailer');
const { sendTelegram, sendSlack, isSlackWebhook, isTelegramChatId } = require('./notify');
const { getCertificate } = require('../modules/sslModule');

const MIN_INTERVAL = () => parseInt(process.env.MONITOR_MIN_INTERVAL_MIN || '5', 10);
const MAX_PER_EMAIL = 3; const MAX_TOTAL = parseInt(process.env.MONITOR_MAX_TOTAL || '300', 10);
const API = () => (process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 8010}`).replace(/\/$/, '');
const APP = () => (process.env.FRONTEND_URL || 'http://localhost:3010').replace(/\/$/, '');
const SSL_STEPS = [30, 14, 7, 3, 1];

const load = () => store.monitors.all();
const save = (list) => store.monitors.saveAll(list);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const footer = (m) => `<hr><p style="font-size:12px;color:#777">You get this because someone asked for ${esc(m.type === 'rescan' ? 're-scan reminders' : 'monitoring alerts')} for ${esc(m.url)} with this address. <a href="${API()}/api/monitors/unsubscribe/${m.token}">Unsubscribe</a>.</p>`;
const plain = (html) => String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
/** Email + (optional) Telegram + Slack for one monitor. Channel failures never stop the email. */
async function alert(m, subject, body) {
  await mail(m, subject, body);
  if (m.telegramChatId) await sendTelegram(m.telegramChatId, `${subject}\n${plain(body)}`).catch((e) => console.log(`[monitor] telegram failed: ${e.message}`));
  if (m.slackWebhook) await sendSlack(m.slackWebhook, `*${subject}*\n${plain(body)}`).catch((e) => console.log(`[monitor] slack failed: ${e.message}`));
}
const mail = (m, subject, body) => sendMail({ to: m.email, subject, html: `<div style="font-family:system-ui,sans-serif">${body}${footer(m)}</div>`, text: `${subject}\n\n${body.replace(/<[^>]+>/g, '')}` });

async function createMonitor({ email, url, type = 'uptime', intervalMin = 15, rescanDays = 14, telegramChatId = '', slackWebhook = '' }) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email || '') || email.length > 120) return { error: 'Please enter a valid email address.' };
  const check = await validateTargetUrl(url || '');
  if (!check.ok) return { error: check.error };
  if (!['uptime', 'rescan'].includes(type)) return { error: 'Unknown monitor type.' };
  if (telegramChatId && !isTelegramChatId(telegramChatId)) return { error: 'Telegram chat id must be a number (message @userinfobot to find yours).' };
  if (slackWebhook && !isSlackWebhook(slackWebhook)) return { error: 'Slack webhook must look like https://hooks.slack.com/services/…' };
  const list = await load();
  if (list.length >= MAX_TOTAL) return { error: 'Monitoring is full right now. Please try again later.' };
  if (list.filter((m) => m.email === email.toLowerCase()).length >= MAX_PER_EMAIL) return { error: `Maximum ${MAX_PER_EMAIL} monitors per email address.` };
  const m = {
    id: crypto.randomUUID(), token: crypto.randomBytes(20).toString('hex'), confirmToken: crypto.randomBytes(20).toString('hex'),
    email: email.toLowerCase(), url: check.url, type, confirmed: false, telegramChatId: telegramChatId ? String(telegramChatId) : null, slackWebhook: slackWebhook || null, createdAt: new Date().toISOString(),
    intervalMin: Math.max(MIN_INTERVAL(), Math.min(parseInt(intervalMin, 10) || 15, 1440)),
    rescanDays: [7, 14, 30, 90].includes(parseInt(rescanDays, 10)) ? parseInt(rescanDays, 10) : 14,
    nextDueAt: null, state: 'unknown', failures: 0, slowStreak: 0, sslAlerted: [], lastCheckedAt: null, lastResponseMs: null, lastStatus: null, sslDaysLeft: null, lastSlowAlertAt: null,
  };
  list.push(m); await save(list);
  await mail(m, 'Confirm your SoftInza website monitoring',
    `<p>Please confirm that you want ${m.type === 'rescan' ? `a re-scan reminder every ${m.rescanDays} days` : `uptime and SSL monitoring (every ${m.intervalMin} min)`} for <b>${esc(m.url)}</b>.</p><p><a href="${API()}/api/monitors/confirm/${m.confirmToken}">Confirm</a></p><p>If you did not request this, ignore this email — nothing will be sent.</p>`);
  return { ok: true, id: m.id };
}

async function confirmMonitor(token) {
  const list = await load(); const m = list.find((x) => x.confirmToken === token);
  if (!m) return false;
  m.confirmed = true; m.confirmToken = null;
  m.nextDueAt = new Date(Date.now() + (m.type === 'rescan' ? m.rescanDays * 86400000 : 1000)).toISOString();
  await save(list); return m;
}
async function removeMonitor(token) { const list = await load(); const next = list.filter((x) => x.token !== token); if (next.length === list.length) return false; await save(next); return true; }

async function runUptime(m) {
  const r = await fetchUrl(m.url, { timeout: 15000, responseType: 'stream', decompress: false });
  if (r.ok && r.data?.destroy) r.data.destroy();
  const up = r.ok && r.status < 500; // 4xx still means the server answers
  m.lastCheckedAt = new Date().toISOString(); m.lastResponseMs = r.timeMs || null; m.lastStatus = r.ok ? r.status : r.error;
  if (!up) {
    m.failures += 1;
    if (m.failures >= 2 && m.state !== 'down') { m.state = 'down'; m.downSince = m.lastCheckedAt; await alert(m, `DOWN: ${m.url}`, `<p><b>${esc(m.url)}</b> is not responding properly.</p><p>Last result: ${esc(m.lastStatus)}</p><p>Detected at ${m.lastCheckedAt}.</p>`); }
  } else {
    if (m.state === 'down') await alert(m, `Recovered: ${m.url}`, `<p><b>${esc(m.url)}</b> is back online (HTTP ${m.lastStatus}, ${m.lastResponseMs} ms). It was down since ${m.downSince}.</p>`);
    m.state = 'up'; m.failures = 0; m.downSince = null;
    m.slowStreak = m.lastResponseMs > 3000 ? m.slowStreak + 1 : 0;
    if (m.slowStreak >= 3 && (!m.lastSlowAlertAt || Date.now() - Date.parse(m.lastSlowAlertAt) > 86400000)) { m.lastSlowAlertAt = m.lastCheckedAt; await alert(m, `Slow: ${m.url}`, `<p><b>${esc(m.url)}</b> answered slowly (${m.lastResponseMs} ms) in 3 checks in a row.</p>`); }
  }
  // SSL expiry reminders (checked at most every 6 hours)
  if (m.url.startsWith('https:') && (!m.sslCheckedAt || Date.now() - Date.parse(m.sslCheckedAt) > 6 * 3600000)) {
    m.sslCheckedAt = new Date().toISOString();
    const u = new URL(m.url); const c = await getCertificate(u.hostname, u.port ? parseInt(u.port, 10) : 443);
    if (c.ok && c.cert?.valid_to) {
      const days = Math.floor((Date.parse(c.cert.valid_to) - Date.now()) / 86400000); m.sslDaysLeft = days;
      if (days > 30) m.sslAlerted = [];
      const step = SSL_STEPS.filter((s) => days <= s).sort((a, b) => a - b)[0];
      if (step !== undefined && !m.sslAlerted.includes(step)) { m.sslAlerted.push(step); await alert(m, `SSL certificate ${days < 0 ? 'EXPIRED' : `expires in ${days} day(s)`}: ${u.hostname}`, `<p>The SSL certificate for <b>${esc(u.hostname)}</b> ${days < 0 ? 'has expired' : `expires in ${days} day(s)`} (${esc(c.cert.valid_to)}). Renew it to avoid browser security warnings.</p>`); }
    }
  }
  m.nextDueAt = new Date(Date.now() + m.intervalMin * 60000).toISOString();
}

let running = false;
async function tick(now = Date.now()) {
  if (running) return 0; running = true; let n = 0;
  try {
    const list = await load();
    for (const m of list) {
      if (!m.confirmed || !m.nextDueAt || Date.parse(m.nextDueAt) > now) continue;
      n += 1;
      try {
        if (m.type === 'rescan') { await alert(m, `Time to re-scan ${m.url}`, `<p>It has been ${m.rescanDays} days. Run a new health check for <b>${esc(m.url)}</b> and compare it with your last scan:</p><p><a href="${APP()}">Open the Website Health Checker</a></p>`); m.nextDueAt = new Date(now + m.rescanDays * 86400000).toISOString(); m.lastCheckedAt = new Date().toISOString(); }
        else await runUptime(m);
      } catch (e) { m.lastError = e.message; m.nextDueAt = new Date(now + 15 * 60000).toISOString(); }
    }
    if (n) await save(list);
  } finally { running = false; }
  return n;
}
function startScheduler() { const t = setInterval(() => tick().catch(() => {}), 60000); t.unref(); return t; }

module.exports = { createMonitor, confirmMonitor, removeMonitor, tick, startScheduler, load };
