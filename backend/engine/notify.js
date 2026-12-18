/**
 * Extra alert channels (free): Telegram bot and Slack incoming webhook.
 *  - TELEGRAM_BOT_TOKEN in .env, then a chat id (your own, or a group's). The person must have pressed Start on the bot first.
 *  - Slack webhooks must be https://hooks.slack.com/services/... (validated, so a webhook field can never be used to call other servers).
 *  - OWNER_* variables send a copy of important events (new lead, ...) to YOU.
 */
const axios = require('axios');
const { sendMail } = require('./mailer');

const tgBase = () => (process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/$/, '');
const isSlackWebhook = (u) => /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]{10,}$/.test(String(u || ''));
const isTelegramChatId = (c) => /^-?\d{5,20}$/.test(String(c || ''));

async function sendTelegram(chatId, text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set');
  if (!isTelegramChatId(chatId)) throw new Error('Invalid Telegram chat id');
  const r = await axios.post(`${tgBase()}/bot${token}/sendMessage`, { chat_id: String(chatId), text: String(text).slice(0, 3900), disable_web_page_preview: true }, { timeout: 10000, validateStatus: () => true });
  if (r.status >= 300) throw new Error(`Telegram error (HTTP ${r.status})`);
}

async function sendSlack(url, text, { skipValidation = false } = {}) {
  if (!skipValidation && !isSlackWebhook(url)) throw new Error('Invalid Slack webhook URL');
  const r = await axios.post(url, { text: String(text).slice(0, 3900) }, { timeout: 10000, validateStatus: () => true });
  if (r.status >= 300) throw new Error(`Slack error (HTTP ${r.status})`);
}

/** Sends to the site owner on every channel that is configured. Never throws. */
async function notifyOwner(subject, text) {
  const done = [];
  const tryIt = async (name, fn) => { try { await fn(); done.push(name); } catch (e) { console.log(`[notify] ${name} failed: ${e.message}`); } };
  if (process.env.OWNER_TELEGRAM_CHAT_ID) await tryIt('telegram', () => sendTelegram(process.env.OWNER_TELEGRAM_CHAT_ID, `${subject}\n\n${text}`));
  if (process.env.OWNER_SLACK_WEBHOOK) await tryIt('slack', () => sendSlack(process.env.OWNER_SLACK_WEBHOOK, `*${subject}*\n${text}`, { skipValidation: true }));
  if (process.env.OWNER_EMAIL) await tryIt('email', () => sendMail({ to: process.env.OWNER_EMAIL, subject, text, html: `<pre style="font-family:system-ui">${String(text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</pre>` }));
  return done;
}

module.exports = { sendTelegram, sendSlack, notifyOwner, isSlackWebhook, isTelegramChatId };
