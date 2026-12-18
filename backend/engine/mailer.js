/**
 * Email sending. Pick ONE provider via environment variables:
 *   RESEND_API_KEY (+ MAIL_FROM)            -> Resend HTTP API (no extra package)
 *   SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS (+ MAIL_FROM) -> SMTP via nodemailer
 *   MAIL_DEV_LOG=true                       -> print to console (development)
 * With none set, sending fails with EMAIL_NOT_CONFIGURED.
 */
const axios = require('axios');
const outbox = []; // dev/testing

async function sendMail({ to, subject, html, text }) {
  const from = process.env.MAIL_FROM || 'SoftInza Health Checker <no-reply@localhost>';
  if (process.env.RESEND_API_KEY) {
    const r = await axios.post(process.env.RESEND_API_URL || 'https://api.resend.com/emails', { from, to: [to], subject, html, text }, { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, timeout: 15000, validateStatus: () => true });
    if (r.status >= 300) throw new Error(`Email provider error (HTTP ${r.status})`);
    return { provider: 'resend' };
  }
  if (process.env.SMTP_HOST) {
    let nodemailer; try { nodemailer = require('nodemailer'); } catch (e) { throw new Error('nodemailer is not installed (npm i nodemailer)'); }
    const t = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: parseInt(process.env.SMTP_PORT || '587', 10), secure: process.env.SMTP_SECURE === 'true', auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
    await t.sendMail({ from, to, subject, html, text });
    return { provider: 'smtp' };
  }
  if (process.env.MAIL_DEV_LOG === 'true') {
    outbox.push({ to, subject, html, text });
    console.log(`[mail:dev] to=${to} subject=${subject}`);
    // show the links inside the email so confirm / unsubscribe links can be opened while testing without an email provider
    [...new Set(String(html || text || '').match(/https?:\/\/[^"'<\s)]+/g) || [])].forEach((l) => console.log(`[mail:dev]   link: ${l}`));
    return { provider: 'dev-log' };
  }
  const e = new Error('Email is not configured on this server.'); e.code = 'EMAIL_NOT_CONFIGURED'; throw e;
}
module.exports = { sendMail, outbox };
