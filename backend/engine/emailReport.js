const { sendMail } = require('./mailer');
const { DISCLAIMER } = require('./reports');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function emailReport(result, to) {
  const app = (process.env.FRONTEND_URL || 'http://localhost:3010').replace(/\/$/, '');
  const api = (process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 8010}`).replace(/\/$/, '');
  const top = result.issues.filter((i) => ['critical', 'high'].includes(i.severity)).slice(0, 8);
  const html = `<div style="font-family:system-ui,sans-serif;max-width:640px">
<h2>Website Health Report</h2><p><b>${esc(result.target)}</b><br>Scanned ${esc(result.scannedAt.slice(0, 16).replace('T', ' '))} UTC</p>
<p style="font-size:30px;margin:6px 0"><b>${result.overallScore}</b>/100</p>
<p>${Object.entries(result.categoryScores).map(([c, s]) => `${esc(c)} ${s}`).join(' · ')}</p>
<p>Critical ${result.severityCounts.critical} · High ${result.severityCounts.high} · Medium ${result.severityCounts.medium} · Low ${result.severityCounts.low}</p>
${top.length ? `<h3>Fix these first</h3><ul>${top.map((i) => `<li><b>${esc(i.title)}</b> — ${esc(i.affectedUrl || i.sourcePage || '')}</li>`).join('')}</ul>` : '<p>No critical or high priority issues found.</p>'}
<p><a href="${api}/api/report/${result.scanId}.html">Open full developer report</a> · <a href="${api}/api/report/${result.scanId}.pdf">Download PDF</a> · <a href="${app}">Run a new scan</a></p>
<p style="font-size:12px;color:#777">${esc(DISCLAIMER)} You received this because this address was entered on the SoftInza Website Health Checker.</p></div>`;
  return sendMail({ to, subject: `Website health report: ${result.target} (${result.overallScore}/100)`, html, text: `Website health report for ${result.target}: ${result.overallScore}/100. Full report: ${api}/api/report/${result.scanId}.html` });
}
module.exports = { emailReport };
