/** Developer handover report: Markdown, printable HTML (full Unicode) and PDF. */
const fs = require('fs');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SEV = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
const DISCLAIMER = "Scores are SoftInza's own rule-based scores, not Google's. Findings are automated signals from a limited crawl, not a full audit, legal review or penetration test.";
const u = (i) => i.affectedUrl || i.sourcePage || '';

function sidebarSections(r, cmp) {
  const issues = (category) => r.issues.filter((i) => i.category === category).length;
  return [
    ['Dashboard', { overallScore: r.overallScore, categoryScores: r.categoryScores, severityCounts: r.severityCounts, summary: r.aiSummary }],
    ['New website scan', { scanConfiguration: r.scanConfiguration, coverage: r.coverage }],
    ['SEO audit', { issueCount: issues('SEO'), schema: r.reports?.schema, content: r.reports?.content, multilingual: r.reports?.multilingual, indexability: r.reports?.indexability }],
    ['Mobile & Responsive', { issueCount: issues('Mobile'), browser: r.reports?.browser?.pages || null }],
    ['Security', { issueCount: issues('Security'), ssl: r.reports?.ssl, cookies: r.reports?.cookies, server: r.reports?.server }],
    ['Accessibility', { issueCount: issues('Accessibility'), browser: r.reports?.browser?.pages || null }],
    ['Technical', { issueCount: issues('Technical'), dns: r.reports?.dns, server: r.reports?.server, rendering: r.reports?.rendering, technology: r.reports?.technology }],
    ['Report', { formats: ['PDF', 'HTML', 'Markdown', 'JSON'], issueCount: r.issues.length }],
    ['Search & Social preview', { previews: r.searchPreview, assets: r.reports?.metaAssets }],
    ['Business readiness', { issueCount: issues('Business'), business: r.reports?.business }],
    ['Scan history', { scanId: r.scanId, scannedAt: r.scannedAt, note: 'This scan is saved to history when persistence is enabled.' }],
    ['Compare websites', cmp ? { comparison: cmp } : { status: 'not_requested', note: 'Run a comparison from the Compare websites tab to add before/after results.' }],
    ['Bulk scanner', { status: 'not_requested', note: 'Bulk scans create a separate CSV/report for the selected websites.' }],
    ['Monitoring & email', { status: 'not_requested', note: 'Monitoring schedules and notification delivery are managed separately from this scan report.' }],
  ];
}

const jsonBlock = (value) => JSON.stringify(value, null, 2);

function toMarkdown(r, cmp) {
  const L = [];
  L.push(`# Website Health Report — ${r.target}`, '', `Scanned: ${r.scannedAt}  `, `Pages scanned: ${r.pagesScanned}  `, `Overall score: **${r.overallScore}/100**`, '', `> ${DISCLAIMER}`, '');
  if (r.coverage) {
    L.push('## Scan coverage', '', `- Coverage completed: **${r.coverage.percent}%**`, `- Pages discovered/scanned: ${r.coverage.pagesDiscovered}/${r.coverage.pagesScanned}`, `- Crawl complete: ${r.coverage.crawlComplete ? 'yes' : 'no'}`, `- Tests completed: ${r.coverage.completedTests}/${r.coverage.totalTests}`, '', '| Test | Status |', '|---|---|', ...r.coverage.tests.map((t) => `| ${t.label} | ${t.status} |`), '');
  }
  L.push('## Sidebar sections', '', 'This report includes the same scan context shown across the sidebar tabs.', '');
  sidebarSections(r, cmp).forEach(([name, data]) => L.push(`### ${name}`, '', '```json', jsonBlock(data), '```', ''));
  L.push('## Scores', '', '| Category | Score |', '|---|---|');
  Object.entries(r.categoryScores).forEach(([c, s]) => L.push(`| ${c} | ${s} |`));
  L.push('', `Critical: ${r.severityCounts.critical} · High: ${r.severityCounts.high} · Medium: ${r.severityCounts.medium} · Low: ${r.severityCounts.low}`, '');
  if (cmp) L.push('## Before / after', '', `Score ${cmp.older.overallScore} → ${cmp.newer.overallScore} (${cmp.overallChange >= 0 ? '+' : ''}${cmp.overallChange}). Fixed: ${cmp.counts.fixed}, new: ${cmp.counts.new}, still open: ${cmp.counts.remaining}.`, '');
  L.push('## Issues', '');
  r.issues.forEach((i, n) => {
    L.push(`### ${n + 1}. [${SEV[i.severity]}] ${i.title}`, `- **Category:** ${i.category}`, `- **Status:** ${i.status || 'fail'}`, `- **Confidence:** ${i.confidence || 'unknown'}`, `- **Detection method:** ${i.detectionMethod || 'rule_analysis'}`, `- **URL:** ${u(i)}`, i.location ? `- **Location:** ${i.location}` : null, `- **Where to fix:** ${i.fixLocation || 'Affected page or application code'}`, `- **Evidence:** ${i.evidence || ''}`, `- **Why it matters:** ${i.explanation || ''}`, '- **How to fix:**', ...(i.recommendation?.howToFix || []).map((s) => `  - [ ] ${s}`), '- **Check it yourself:**', ...(i.recommendation?.howToVerify || []).map((s) => `  - ${s}`), `- **Note for developer:** ${i.recommendation?.developerNote || ''}`, '');
  });
  return L.filter((x) => x !== null).join('\n');
}

function toJson(r, cmp = null) {
  const { visitorId, ...publicResult } = r || {};
  return JSON.stringify({
    ...publicResult,
    ...(cmp ? { comparison: cmp } : {}),
  }, null, 2);
}

/** Brand settings: name/colour can come from the request (agencies), the logo only from the server's BRAND_LOGO_PATH. */
function brandOf(query = {}) {
  const clean = (t, n) => String(t || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
  const color = /^#?[0-9a-fA-F]{6}$/.test(String(query.color || process.env.BRAND_COLOR || '')) ? String(query.color || process.env.BRAND_COLOR).replace('#', '') : null;
  return { name: clean(query.brand || process.env.BRAND_NAME, 40) || null, color, logoPath: process.env.BRAND_LOGO_PATH || null };
}
function logoDataUri(p) { try { const ext = /\.png$/i.test(p) ? 'png' : 'jpeg'; return `data:image/${ext};base64,${fs.readFileSync(p).toString('base64')}`; } catch (e) { return null; } }

function toHtml(r, cmp, brand = {}) {
  const rows = r.issues.map((i, n) => `<section class="issue sev-${i.severity}"><h3>${n + 1}. <span class="tag">${SEV[i.severity]}</span> ${esc(i.title)}</h3>
<table><tr><th>Category</th><td>${esc(i.category)}</td></tr><tr><th>URL</th><td>${esc(u(i))}</td></tr>${i.location ? `<tr><th>Location</th><td>${esc(i.location)}</td></tr>` : ''}<tr><th>Where to fix</th><td>${esc(i.fixLocation || 'Affected page or application code')}</td></tr>
<tr><th>Evidence</th><td>${esc(i.evidence)}</td></tr><tr><th>Why it matters</th><td>${esc(i.explanation)}</td></tr>
<tr><th>How to fix</th><td><ol>${(i.recommendation?.howToFix || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ol></td></tr>
<tr><th>Check it yourself</th><td><ol>${(i.recommendation?.howToVerify || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ol></td></tr>
<tr><th>Developer note</th><td>${esc(i.recommendation?.developerNote)}</td></tr></table></section>`).join('\n');
  const sectionRows = sidebarSections(r, cmp).map(([name, data]) => `<section><h3>${esc(name)}</h3><pre style="white-space:pre-wrap;background:#f8fafc;padding:10px;border:1px solid #e2e8f0;border-radius:6px">${esc(jsonBlock(data))}</pre></section>`).join('');
  const sectionNav = sidebarSections(r, cmp).map(([name]) => `<a href="#section-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}">${esc(name)}</a>`).join('');
  const scoreCards = Object.entries(r.categoryScores).map(([name, score]) => `<div class="score-card"><span>${esc(name)}</span><strong>${score}</strong><small>/ 100</small></div>`).join('');
  const sectionRowsWithIds = sidebarSections(r, cmp).map(([name, data]) => `<section id="section-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}" class="data-section"><h3>${esc(name)}</h3><pre>${esc(jsonBlock(data))}</pre></section>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Website Health Report — ${esc(r.target)}</title>
<style>:root{color-scheme:light}body{font:14px/1.6 system-ui,'Noto Sans Bengali',sans-serif;max-width:920px;margin:0 auto;padding:0 20px 48px;color:#111827;background:#fff}h1{font-size:30px;line-height:1.2;margin:8px 0}h2{font-size:21px;margin-top:30px;border-bottom:2px solid #e5e7eb;padding-bottom:8px}h3{font-size:16px}table{border-collapse:collapse;width:100%;background:#fff}th,td{border:1px solid #e2e8f0;padding:8px 10px;text-align:left;vertical-align:top;word-break:break-word}th{width:150px;background:#f8fafc}.cover{margin:0 -20px 20px;padding:34px 40px 28px;background:linear-gradient(135deg,#111827,#263b70);color:#fff;border-radius:0 0 18px 18px}.cover .note{color:#dbeafe}.hero-score{font-size:44px;font-weight:800;margin-top:16px}.toc{display:flex;gap:7px;flex-wrap:wrap;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px}.toc a{color:#1d4ed8;text-decoration:none;font-size:12px;padding:4px 7px}.score-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:16px 0}.score-card{border:1px solid #e2e8f0;border-radius:10px;padding:12px;background:#fff}.score-card span{display:block;color:#475569;font-size:12px}.score-card strong{font-size:24px;display:inline-block;margin-top:5px}.score-card small{color:#64748b}.data-section{margin:12px 0;padding:14px;border:1px solid #e2e8f0;border-radius:10px;break-inside:avoid}.data-section h3{margin:0 0 8px;color:#1d4ed8}.data-section pre{white-space:pre-wrap;background:#f8fafc;padding:12px;border-radius:7px;overflow:auto;font-size:11px;color:#334155}.issue{margin:16px 0;padding:16px;border:1px solid #e2e8f0;border-left:4px solid #64748b;border-radius:10px;break-inside:avoid}.tag{padding:2px 8px;border-radius:10px;color:#fff;font-size:12px}.sev-critical .tag,.sev-high .tag{background:#dc2626}.sev-medium .tag{background:#eab308}.sev-low .tag{background:#f59e0b}.note{color:#64748b;font-size:12px}@media print{.noprint,.toc{display:none}.cover{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body>
<p class="noprint"><button onclick="window.print()">Print / Save as PDF</button></p>
<header class="cover">${brand.logoPath && logoDataUri(brand.logoPath) ? `<img src="${logoDataUri(brand.logoPath)}" alt="" style="max-height:48px;float:right">` : ''}<div style="font-size:12px;opacity:.8">SOFTINZA WEBSITE HEALTH CHECKER</div><h1 style="${brand.color ? `color:#${brand.color}` : ''}">${esc(brand.name ? `${brand.name} — Website Health Report` : 'Website Health Report')}</h1><p><b>${esc(r.target)}</b><br>Scanned ${esc(r.scannedAt)} · ${r.pagesScanned} page(s)</p><div class="hero-score">${r.overallScore}<span style="font-size:16px;font-weight:500"> / 100 overall health</span></div><p class="note">${esc(DISCLAIMER)}</p></header>
<nav class="toc"><b style="font-size:12px;padding:4px 7px">Report sections:</b>${sectionNav}</nav>
<div class="score-grid">${scoreCards}</div>
${r.reliability && r.reliability.level === 'low' ? `<p style="background:#fff3cd;padding:8px 12px;border-radius:6px"><b>Warning — results may not be reliable:</b> ${esc(r.reliability.reasons.join(' '))}</p>` : ''}
${r.reports?.technology ? `<p><b>Technology:</b> ${esc(r.reports.technology.summary)}</p>` : ''}
${r.coverage ? `<h2>Scan coverage</h2><p>${r.coverage.percent}% completed · ${r.coverage.pagesDiscovered} discovered · ${r.coverage.pagesScanned} scanned · ${r.coverage.completedTests}/${r.coverage.totalTests} tests completed</p><table>${r.coverage.tests.map((t) => `<tr><th>${esc(t.label)}</th><td>${esc(t.status)}</td></tr>`).join('')}</table>` : ''}
<h2>Sidebar sections</h2><p>This report includes the same scan context shown across the sidebar tabs.</p>${sectionRowsWithIds}
<h2>Scores</h2><table>${Object.entries(r.categoryScores).map(([c, s]) => `<tr><th>${esc(c)}</th><td>${s}</td></tr>`).join('')}</table>
<p>Critical ${r.severityCounts.critical} · High ${r.severityCounts.high} · Medium ${r.severityCounts.medium} · Low ${r.severityCounts.low}</p>
${cmp ? `<h2>Before / after</h2><p>Score ${cmp.older.overallScore} → ${cmp.newer.overallScore} (${cmp.overallChange >= 0 ? '+' : ''}${cmp.overallChange}). Fixed ${cmp.counts.fixed}, new ${cmp.counts.new}, still open ${cmp.counts.remaining}.</p>` : ''}
<h2>Issues (${r.issues.length})</h2>${rows}</body></html>`;
}

async function toPdf(r, cmp, brand = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let replaced = 0;
  const safe = (s) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7E\xA0-\xFF]/g, () => { replaced += 1; return '?'; });
  const W = 595; const H = 842; const M = 44; const LH = 13;
  let page; let y;
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  const need = (h) => { if (y - h < M + 10) newPage(); };
  const wrap = (text, f, size, width) => {
    const out = []; let line = '';
    for (const word of safe(text).split(' ')) {
      let w = word;
      while (f.widthOfTextAtSize(w, size) > width) { let k = w.length; while (k > 1 && f.widthOfTextAtSize(w.slice(0, k), size) > width) k -= 1; if (line) { out.push(line); line = ''; } out.push(w.slice(0, k)); w = w.slice(k); }
      const t = line ? `${line} ${w}` : w;
      if (f.widthOfTextAtSize(t, size) > width) { out.push(line); line = w; } else line = t;
    }
    if (line) out.push(line);
    return out;
  };
  const para = (text, { f = font, size = 9.5, color = rgb(0.15, 0.15, 0.15), indent = 0, gap = 2 } = {}) => {
    for (const l of wrap(text, f, size, W - 2 * M - indent)) { need(LH); page.drawText(l, { x: M + indent, y: y - size, size, font: f, color }); y -= LH; }
    y -= gap;
  };
  const SEVC = { critical: rgb(0.75, 0.22, 0.17), high: rgb(0.9, 0.5, 0.13), medium: rgb(0.7, 0.55, 0.05), low: rgb(0.45, 0.5, 0.5) };

  newPage();
  const bc = brand.color ? [parseInt(brand.color.slice(0, 2), 16) / 255, parseInt(brand.color.slice(2, 4), 16) / 255, parseInt(brand.color.slice(4, 6), 16) / 255] : [0.1, 0.2, 0.45];
  page.drawRectangle({ x: 0, y: H - 70, width: W, height: 70, color: rgb(...bc) });
  page.drawText(safe(brand.name ? `${brand.name} - Website Health Report` : 'Website Health Report'), { x: M, y: H - 38, size: 20, font: bold, color: rgb(1, 1, 1) });
  page.drawText(safe(brand.name ? 'Website health audit' : 'SoftInza Website Health Checker'), { x: M, y: H - 56, size: 10, font, color: rgb(0.85, 0.88, 1) });
  if (brand.logoPath) {
    try {
      const bytes = fs.readFileSync(brand.logoPath);
      const img = /\.png$/i.test(brand.logoPath) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const hh = 44; const ww = Math.min((img.width * hh) / img.height, 140);
      page.drawImage(img, { x: W - M - ww, y: H - 60, width: ww, height: (img.height * ww) / img.width });
    } catch (e) { /* a bad logo file must never break the report */ }
  }
  y = H - 92;
  para(`Website: ${r.target}`, { f: bold, size: 11 });
  para(`Scan date: ${r.scannedAt.replace('T', ' ').slice(0, 19)} UTC    Pages scanned: ${r.pagesScanned}`);
  y -= 4; para(`Overall score: ${r.overallScore} / 100`, { f: bold, size: 16 });
  if (r.reliability && r.reliability.level === 'low') para(`WARNING - results may not be reliable: ${r.reliability.reasons.join(' ')}`, { size: 9, color: rgb(0.7, 0.3, 0.1) });
  if (r.reports?.technology) para(`Technology: ${r.reports.technology.summary}`, { size: 9 });
  para(DISCLAIMER, { size: 8.5, color: rgb(0.4, 0.4, 0.4) });
  if (r.coverage) {
    para(`Audit coverage: ${r.coverage.percent}% completed · ${r.coverage.pagesDiscovered} pages discovered · ${r.coverage.pagesScanned} pages scanned · ${r.coverage.completedTests}/${r.coverage.totalTests} tests completed`, { size: 8.5, color: rgb(0.35, 0.35, 0.35) });
    r.coverage.tests.forEach((t) => para(`${t.label}: ${t.status}`, { size: 8, indent: 8, gap: 0, color: rgb(0.4, 0.4, 0.4) }));
  }
  y -= 4;
  for (const [c, s] of Object.entries(r.categoryScores)) {
    need(16); page.drawText(c, { x: M, y: y - 9, size: 9.5, font }); page.drawRectangle({ x: M + 110, y: y - 9, width: 250, height: 8, color: rgb(0.9, 0.9, 0.9) });
    page.drawRectangle({ x: M + 110, y: y - 9, width: 2.5 * s, height: 8, color: s >= 90 ? rgb(0.2, 0.65, 0.35) : s >= 70 ? rgb(0.85, 0.65, 0.1) : rgb(0.8, 0.25, 0.2) });
    page.drawText(String(s), { x: M + 372, y: y - 9, size: 9.5, font: bold }); y -= 16;
  }
  y -= 6; para(`Critical ${r.severityCounts.critical}   High ${r.severityCounts.high}   Medium ${r.severityCounts.medium}   Low ${r.severityCounts.low}`, { f: bold });
  if (cmp) { y -= 4; para('Before / after', { f: bold, size: 12 }); para(`Score ${cmp.older.overallScore} -> ${cmp.newer.overallScore} (${cmp.overallChange >= 0 ? '+' : ''}${cmp.overallChange}).  Fixed: ${cmp.counts.fixed}   New: ${cmp.counts.new}   Still open: ${cmp.counts.remaining}`); }
  y -= 6; para('Summary', { f: bold, size: 12 }); para(r.aiSummary || '');

  y -= 6; para('Sidebar sections included', { f: bold, size: 12 });
  for (const [name, data] of sidebarSections(r, cmp)) {
    const status = data.status ? ` — ${data.status}` : ' — included';
    para(`${name}${status}`, { size: 8.5, indent: 8, gap: 0, color: rgb(0.3, 0.3, 0.3) });
  }

  y -= 6; para('Fix plan (by priority)', { f: bold, size: 12 });
  for (const g of r.fixPlan) {
    need(30); para(`${g.priority} priority`, { f: bold, size: 10.5, color: SEVC[g.severity] });
    for (const it of g.items) { para(`[ ] ${it.title}  (${it.count} found, ${it.effort} effort)`, { indent: 8, gap: 0 }); (it.howToFix || []).slice(0, 3).forEach((s) => para(`- ${s}`, { indent: 22, size: 8.5, gap: 0, color: rgb(0.35, 0.35, 0.35) })); y -= 3; }
  }
  newPage(); para('Issue details', { f: bold, size: 13 });
  r.issues.forEach((i, n) => {
    need(70); page.drawRectangle({ x: M, y: y - 14, width: 4, height: 14, color: SEVC[i.severity] });
    para(`${n + 1}. [${SEV[i.severity]}] ${i.title}`, { f: bold, size: 10, indent: 9, gap: 1 });
    para(`URL: ${u(i)}`, { size: 8.5, indent: 9, gap: 0 }); para(`Location: ${i.location || ''}  Where to fix: ${i.fixLocation || 'Affected page or application code'}`, { size: 8.5, indent: 9, gap: 0 }); para(`Evidence: ${i.evidence || ''}`, { size: 8.5, indent: 9, gap: 0 });
    para(`Fix: ${(i.recommendation?.howToFix || []).join(' ')}`, { size: 8.5, indent: 9, gap: 5, color: rgb(0.25, 0.25, 0.25) });
  });
  if (replaced) { need(30); para(`Note: ${replaced} non-Latin character(s) (e.g. Bangla) could not be shown in this PDF. Use the HTML report for full text.`, { size: 8.5, color: rgb(0.5, 0.2, 0.2) }); }
  const pages = doc.getPages();
  pages.forEach((p, i) => p.drawText(`Page ${i + 1} of ${pages.length}  -  ${safe(r.target).slice(0, 60)}`, { x: M, y: 22, size: 8, font, color: rgb(0.5, 0.5, 0.5) }));
  return Buffer.from(await doc.save());
}

module.exports = { toMarkdown, toHtml, toPdf, toJson, brandOf, DISCLAIMER };
