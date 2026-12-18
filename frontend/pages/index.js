import { useState, useEffect } from 'react';
import SoftinzaLayout, { StatCard, Badge } from '../components/SoftinzaLayout';
import { useT } from '../lib/i18n';
import { LangToggle, FixFilesTab, BulkPanel, ReliabilityBanner, TechCard, ScoreBreakdown, FixPlanTab, PreviewTab, BusinessTab, DetailsTab, ReportButtons, EmailBox, MonitorPanel, HistoryPanel, CompetitorPanel } from '../components/Panels';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8010';
// Where the "Need help?" button points. Set to your real contact page.
const CTA_URL = process.env.NEXT_PUBLIC_SOFTINZA_CTA_URL || 'https://softinza.com/contact';
const GITHUB_URL = process.env.NEXT_PUBLIC_GITHUB_URL || 'https://github.com/sohaggazikhan';

const SEVERITY_META = {
  critical: { label: 'Critical', color: 'var(--accent-red)' },
  high: { label: 'High priority', color: 'var(--accent-red)' },
  medium: { label: 'Medium', color: 'var(--accent-amber)' },
  low: { label: 'Low', color: 'var(--accent-orange)' },
};
const SEVERITY_META_BN = { critical: 'জরুরি', high: 'উচ্চ', medium: 'মাঝারি', low: 'কম' };
const CATEGORIES = ['Performance', 'SEO', 'Mobile', 'Security', 'Accessibility', 'Technical', 'Resources', 'Business', 'Content', 'Social'];
const TABS = [['overview', 'Overview'], ['issues', 'Issues'], ['fix', 'Fix plan'], ['fixfiles', 'Fix files'], ['preview', 'Google preview'], ['business', 'Business & contact'], ['details', 'Technical details'], ['history', 'History'], ['competitor', 'Compare sites'], ['bulk', 'Bulk scan'], ['monitor', 'Monitor & email']];
const SIDEBAR_ITEMS = [
  { key: 'overview', label: 'Dashboard' },
  { key: 'new-scan', label: 'New website scan', badge: 'Start' },
  { key: 'seo', label: 'SEO' },
  { key: 'mobile', label: 'Mobile & Responsive' },
  { key: 'security', label: 'Security' },
  { key: 'accessibility', label: 'Accessibility' },
  { key: 'technical', label: 'Technical' },
  { key: 'reports', label: 'Report' },
  { key: 'preview', label: 'Search & Social preview' },
  { key: 'business', label: 'Business readiness' },
  { key: 'history', label: 'Scan history' },
  { key: 'competitor', label: 'Compare websites' },
  { key: 'bulk', label: 'Bulk scanner' },
  { key: 'monitor', label: 'Monitoring & email' },
];

function scoreColor(score) {
  if (score === null || score === undefined) return 'var(--text-muted)';
  if (score >= 90) return 'var(--accent-blue)';
  if (score >= 70) return 'var(--accent-amber)';
  return 'var(--accent-red)';
}

// Anonymous, random, per-browser ID. Not tied to a person; used only to
// count unique/returning visitors.
function getVisitorId() {
  try {
    let id = window.localStorage.getItem('softinza_visitor_id');
    if (!id) {
      id = (window.crypto?.randomUUID?.() || String(Math.random()).slice(2)) + '';
      window.localStorage.setItem('softinza_visitor_id', id);
    }
    return id;
  } catch (e) {
    return null;
  }
}

function sendEvent(type, meta = {}) {
  fetch(`${API_BASE}/api/event`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, visitorId: getVisitorId(), meta }),
  }).catch(() => {});
}

function ScoreRing({ score }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score ?? 0));
  return (
    <svg width="140" height="140" viewBox="0 0 140 140">
      <circle cx="70" cy="70" r={r} fill="none" stroke="var(--border)" strokeWidth="10" />
      <circle
        cx="70" cy="70" r={r} fill="none" stroke={scoreColor(score)} strokeWidth="10"
        strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (pct / 100) * c}
        transform="rotate(-90 70 70)"
      />
      <text x="70" y="68" textAnchor="middle" fill="var(--text-primary)" fontSize="34" fontWeight="700" fontFamily="var(--font-data)">
        {score ?? '—'}
      </text>
      <text x="70" y="90" textAnchor="middle" fill="var(--text-muted)" fontSize="12">/ 100</text>
    </svg>
  );
}

function DashboardCharts({ data, cat2 }) {
  const categories = Object.entries(data.categoryScores || {});
  const total = Object.values(data.severityCounts || {}).reduce((sum, n) => sum + n, 0);
  const severity = [
    ['critical', 'Critical', 'var(--accent-red)'],
    ['high', 'High', 'var(--accent-red)'],
    ['medium', 'Medium', 'var(--accent-amber)'],
    ['low', 'Low', 'var(--accent-orange)'],
  ];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1.4fr) minmax(220px, .8fr)', gap: '14px', marginBottom: '20px' }}>
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '18px 20px' }}>
        <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '14px' }}>Category health</div>
        <div style={{ display: 'grid', gap: '11px' }}>
          {categories.map(([name, score]) => (
            <div key={name} style={{ display: 'grid', gridTemplateColumns: '105px 1fr 38px', alignItems: 'center', gap: '9px', fontSize: '12px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>{cat2(name)}</span>
              <div style={{ height: '8px', background: '#E5E7EB', borderRadius: '99px', overflow: 'hidden' }}><div style={{ width: `${Math.max(0, Math.min(100, score))}%`, height: '100%', background: score >= 90 ? 'var(--accent-blue)' : score >= 70 ? 'var(--accent-amber)' : 'var(--accent-red)', borderRadius: '99px' }} /></div>
              <strong style={{ textAlign: 'right', fontFamily: 'var(--font-data)' }}>{score}</strong>
            </div>
          ))}
        </div>
      </div>
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '18px 20px' }}>
        <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '10px' }}>Issue severity</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <svg width="104" height="104" viewBox="0 0 104 104" aria-label="Issue severity chart">
            <circle cx="52" cy="52" r="38" fill="none" stroke="#E5E7EB" strokeWidth="12" />
            {(() => { let offset = 0; const circumference = 2 * Math.PI * 38; return severity.map(([key, , color]) => { const value = data.severityCounts?.[key] || 0; const dash = total ? (value / total) * circumference : 0; const node = <circle key={key} cx="52" cy="52" r="38" fill="none" stroke={color} strokeWidth="12" strokeDasharray={`${dash} ${circumference - dash}`} strokeDashoffset={-offset} transform="rotate(-90 52 52)" />; offset += dash; return node; }); })()}
            <text x="52" y="50" textAnchor="middle" fontSize="20" fontWeight="700" fill="var(--text-primary)">{total}</text><text x="52" y="66" textAnchor="middle" fontSize="9" fill="var(--text-muted)">issues</text>
          </svg>
          <div style={{ display: 'grid', gap: '7px', fontSize: '12px' }}>{severity.map(([key, label, color]) => <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '7px' }}><span style={{ width: '8px', height: '8px', borderRadius: '50%', background: color }} /> <span>{label}</span><strong style={{ marginLeft: 'auto', fontFamily: 'var(--font-data)' }}>{data.severityCounts?.[key] || 0}</strong></div>)}</div>
        </div>
      </div>
    </div>
  );
}

function IssueCard({ issue }) {
  const { t, cat, sev, effort, title, steps } = useT();
  const meta = SEVERITY_META[issue.severity] || SEVERITY_META.low;
  const isBroken = issue.title === 'Broken Link';
  const pageUrl = issue.affectedUrl || issue.sourcePage;
  const location = issue.location || issue.brokenUrl;
  const [copied, setCopied] = useState(false);
  async function copyLocation() {
    const value = [pageUrl, location].filter(Boolean).join(' — ');
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1400); } catch (e) { /* clipboard is optional */ }
  }
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderLeft: `3px solid ${meta.color}`, borderRadius: '8px', padding: '14px 16px', marginBottom: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginBottom: '8px' }}>
        <div style={{ fontWeight: 600, fontSize: '14px' }}>{title(issue.title)}</div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <Badge color={meta.color}>{sev(issue.severity, meta.label)}</Badge>
          <Badge color="var(--accent-blue)">{cat(issue.category)}</Badge>
            {issue.confidence && <Badge color={issue.confidence === 'high' ? 'var(--accent-green)' : issue.confidence === 'medium' ? 'var(--accent-amber)' : 'var(--text-muted)'}>{issue.confidence} confidence</Badge>}
        </div>
      </div>

      {isBroken ? (
        <>
        <div style={rowStyle}>
          <Field label={t('Found on')} value={issue.sourcePage} mono />
          <Field label={t('Broken URL')} value={issue.brokenUrl} mono />
          <Field label={t('HTTP status')} value={issue.httpStatus} mono />
        </div>
        <EvidenceBlock issue={issue} t={t} />
        </>
      ) : (
        <>
          <div style={rowStyle}>
            <Field label={t('Affected page')} value={issue.affectedUrl} mono />
            <Field label={t('Location')} value={issue.location} />
            <Field label={t('Status')} value={issue.status || t('Detected')} />
            <Field label={t('Detection method')} value={issue.detectionMethod} />
          </div>
          <EvidenceBlock issue={issue} t={t} />
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '6px' }}>{issue.explanation}</div>
        </>
      )}
      {(pageUrl || location) && <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
        {pageUrl && <a href={pageUrl} target="_blank" rel="noreferrer" style={actionLink}>{t('Open page')}</a>}
        {pageUrl && <a href={`view-source:${pageUrl}`} target="_blank" rel="noreferrer" style={actionLink}>{t('View source')}</a>}
        <button type="button" onClick={copyLocation} style={copyButton}>{copied ? t('Copied') : t('Copy location')}</button>
      </div>}
      {issue.fixLocation && <div style={{ marginTop: '10px', padding: '9px 10px', borderRadius: '7px', background: 'var(--surface-2)', color: 'var(--text-secondary)', fontSize: '12.5px' }}><strong>{t('Where to fix')}:</strong> {issue.fixLocation}</div>}
      {issue.recommendation && (
        <details style={{ marginTop: '10px' }}>
          <summary style={{ cursor: 'pointer', fontSize: '12.5px', color: 'var(--accent-blue)' }}>{t('How to fix')} ({effort(issue.recommendation.effort)})</summary>
          <ol style={{ margin: '8px 0 6px', paddingLeft: '18px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>{steps(issue.title, issue.recommendation.howToFix).map((st, i) => <li key={i}>{st}</li>)}</ol>
          {issue.recommendation.howToVerify && (
            <div style={{ margin: '8px 0', padding: '8px 10px', border: '1px dashed var(--border)', borderRadius: '8px' }}>
              <div style={{ fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>{t('Check it yourself')}</div>
              <ol style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>{issue.recommendation.howToVerify.map((st, i) => <li key={i} style={{ wordBreak: 'break-word' }}>{st}</li>)}</ol>
              {issue.recommendation.verifyNote && <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '4px' }}>{issue.recommendation.verifyNote}</div>}
            </div>
          )}
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{t('Tell your developer:')} <i>{issue.recommendation.developerNote}</i></div>
        </details>
      )}
    </div>
  );
}

function EvidenceBlock({ issue, t }) {
  return <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '10px' }}>
    <span style={{ color: 'var(--text-muted)' }}>{t('Evidence: ')}</span>
    <span style={{ fontFamily: 'var(--font-data)', fontSize: '12px', wordBreak: 'break-word' }}>{issue.evidence || '—'}</span>
  </div>;
}

const actionLink = { color: 'var(--accent-blue)', fontSize: '12px', textDecoration: 'none', border: '1px solid var(--border)', borderRadius: '6px', padding: '5px 8px' };
const copyButton = { ...actionLink, background: 'transparent', cursor: 'pointer' };

function Field({ label, value, mono }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>{label}</div>
      <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', fontFamily: mono ? 'var(--font-data)' : 'inherit', wordBreak: 'break-all' }}>{value ?? '—'}</div>
    </div>
  );
}

const rowStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' };

export default function HealthChecker() {
  const { t, cat: cat2, sev, lang } = useT();
  const [crawlFrom, setCrawlFrom] = useState('links');
  const [urlList, setUrlList] = useState('');
  const [url, setUrl] = useState('');
  const [maxPages, setMaxPages] = useState(10);
  const [scanMode, setScanMode] = useState('beginner');
  const [loading, setLoading] = useState(false);
  const [scanProgress, setScanProgress] = useState(null);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [confidenceFilter, setConfidenceFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [tab, setTab] = useState('overview');
  const [includeBrowser, setIncludeBrowser] = useState(false);
  const [includePerformance, setIncludePerformance] = useState(true);

  useEffect(() => { sendEvent('page_view', { source: document.referrer || 'direct' }); }, []);

  async function runScan(e) {
    e.preventDefault();
    setLoading(true);
    setScanProgress({ stage: 'starting', detail: 'Starting scan' });
    setError(null);
    setData(null);
    setCategoryFilter('All');
    setSeverityFilter('All');
    setConfidenceFilter('All');
    setStatusFilter('All');
    setTab('overview');
    try {
      const resp = await fetch(`${API_BASE}/api/scan/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: url.trim(),
          scanMode,
          maxPages: scanMode === 'beginner' ? 10 : Number(maxPages) || 10,
          includeBrowser: scanMode === 'advanced' && includeBrowser,
          includePerformance: scanMode === 'beginner' ? true : includePerformance,
          crawlFrom: scanMode === 'beginner' ? 'links' : crawlFrom,
          urls: scanMode === 'advanced' && crawlFrom === 'list' ? urlList.split(/\n+/).map((x) => x.trim()).filter(Boolean) : [],
          visitorId: getVisitorId(),
          source: document.referrer || 'direct',
        }),
      });
      const started = await resp.json();
      if (!resp.ok) throw new Error(started.error || `Request failed (${resp.status})`);
      let job = null;
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        const statusResp = await fetch(`${API_BASE}${started.statusUrl}`);
        job = await statusResp.json();
        if (!statusResp.ok) throw new Error(job.error || `Status request failed (${statusResp.status})`);
        setScanProgress({ stage: job.stage, detail: job.detail || job.stage });
        if (job.status === 'completed') break;
        if (job.status === 'failed') throw new Error(job.error || 'Scan failed.');
      }
      const resultResp = await fetch(`${API_BASE}/api/scans/${job.scanId}`);
      const json = await resultResp.json();
      if (!resultResp.ok) throw new Error(json.error || `Result request failed (${resultResp.status})`);
      setData(json);
    } catch (err) {
      setError(err.message || 'Scan failed.');
    } finally {
      setLoading(false);
      setScanProgress(null);
    }
  }

  function pickCategory(cat) {
    setCategoryFilter(cat);
    if (cat !== 'All') sendEvent('category_view', { category: cat });
  }

  function navigateSection(key) {
    if (key === 'new-scan') {
      setTab('new-scan');
      setCategoryFilter('All');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.getElementById('new-scan-form')?.querySelector('input')?.focus();
      return;
    }
    const categoryKeys = { seo: 'SEO', mobile: 'Mobile', security: 'Security', accessibility: 'Accessibility', technical: 'Technical' };
    if (categoryKeys[key]) {
      setCategoryFilter(categoryKeys[key]);
      setTab('issues');
      sendEvent('sidebar_view', { tab: key, category: categoryKeys[key] });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (key === 'issues') setCategoryFilter('All');
    setTab(key);
    sendEvent('sidebar_view', { tab: key });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const visible = data
    ? data.issues.filter((i) =>
        (categoryFilter === 'All' || i.category === categoryFilter) &&
        (severityFilter === 'All' || i.severity === severityFilter) &&
        (confidenceFilter === 'All' || i.confidence === confidenceFilter) &&
        (statusFilter === 'All' || (i.status || 'fail') === statusFilter))
    : [];

  const grouped = ['critical', 'high', 'medium', 'low']
    .map((sev) => ({ sev, items: visible.filter((i) => i.severity === sev) }))
    .filter((g) => g.items.length > 0);
  const activeSidebar = tab === 'issues' && categoryFilter !== 'All'
    ? ({ SEO: 'seo', Mobile: 'mobile', Security: 'security', Accessibility: 'accessibility', Technical: 'technical' }[categoryFilter] || 'issues')
    : (data ? tab : 'new-scan');

  return (
    <SoftinzaLayout
      active={activeSidebar}
      enabledKeys={data ? SIDEBAR_ITEMS.map((item) => item.key) : ['new-scan']}
      navItems={SIDEBAR_ITEMS.map((item) => ({ ...item, label: t(item.label) }))}
      onNavigate={navigateSection}
      title={t('Website Health Checker')}
      subtitle={t("Find what's wrong, where it is, and how serious it is — across performance, SEO, mobile, security, accessibility and technical health.")}
      statusText={t('Free tool')}
      githubUrl={GITHUB_URL}
      developerName="SohagGaziKhan"
    >
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}><LangToggle /></div>
      {(!data || tab === 'new-scan') && <form id="new-scan-form" onSubmit={runScan} style={{ display: 'flex', gap: '10px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 100%', padding: '16px 18px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px' }}>
          <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '5px' }}>{t('Choose scan mode')}</div>
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: '12px' }}>{t('Beginner mode uses recommended settings. Advanced mode lets you control crawl and browser options.')}</div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {['beginner', 'advanced'].map((mode) => <button key={mode} type="button" onClick={() => setScanMode(mode)} style={chip(scanMode === mode)}>{mode === 'beginner' ? t('Beginner mode') : t('Advanced mode')}</button>)}
          </div>
        </div>
        <input
          style={{ ...inputStyle, flex: '1 1 320px' }}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://yourwebsite.com"
          required
        />
        {scanMode === 'beginner' ? (
          <div style={{ flex: '1 1 100%', padding: '10px 12px', color: 'var(--text-secondary)', background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: '8px', fontSize: '12.5px' }}>
            {t('Recommended settings: scan up to 10 pages, follow internal links, and use the available performance checks.')}
          </div>
        ) : (
          <>
            <select value={maxPages} onChange={(e) => setMaxPages(e.target.value)} style={{ ...inputStyle, width: '130px' }}>
              {[5, 10, 15, 25].map((n) => <option key={n} value={n}>{n} pages</option>)}
            </select>
            <select value={crawlFrom} onChange={(e) => setCrawlFrom(e.target.value)} style={{ ...inputStyle, width: '190px' }}>
              <option value="links">{t('Follow links')}</option><option value="sitemap">{t('Use my sitemap')}</option><option value="list">{t('My own list of pages')}</option>
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: 'var(--text-secondary)' }} title="Opens the pages in a real headless browser: finds JavaScript errors, real mobile overflow and contrast problems. Slower.">
              <input type="checkbox" checked={includeBrowser} onChange={(e) => setIncludeBrowser(e.target.checked)} /> {t('Deep browser check (slower)')}
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
              <input type="checkbox" checked={includePerformance} onChange={(e) => setIncludePerformance(e.target.checked)} /> {t('Performance checks')}
            </label>
            {crawlFrom === 'list' && <textarea value={urlList} onChange={(e) => setUrlList(e.target.value)} placeholder={`${t('One page address per line (same website only)')}\nhttps://yourwebsite.com/about`} style={{ ...inputStyle, flex: '1 1 100%', minHeight: '80px', fontFamily: 'var(--font-data)' }} />}
          </>
        )}
        <div style={{ flex: '1 1 100%', fontSize: '11.5px', color: 'var(--text-muted)' }}>{t('Review')}: {url || 'your website'} · {scanMode} · {scanMode === 'beginner' ? '10 pages · follow links · performance on' : `${maxPages} pages · ${crawlFrom} · browser ${includeBrowser ? 'on' : 'off'} · performance ${includePerformance ? 'on' : 'off'}`}</div>
        <button type="submit" disabled={loading} style={buttonStyle}>
          {loading ? t('Scanning…') : t('Run health check')}
        </button>
      </form>}

      {loading && tab === 'new-scan' && (
        <div style={{ padding: '16px', color: 'var(--text-secondary)', fontSize: '13.5px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '8px' }}>
          <strong>{scanProgress?.stage || 'starting'}</strong>: {scanProgress?.detail || t('Starting scan')}<br />
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{t('This can take up to a minute — performance testing is the slowest part.')}</span>
        </div>
      )}

      {error && (
        <div style={{ padding: '14px 16px', border: '1px solid var(--accent-red)', color: 'var(--accent-red)', borderRadius: '8px', fontSize: '13.5px', marginBottom: '20px' }}>
          {error}
        </div>
      )}

      {data && tab !== 'new-scan' && (
        <>
          {tab === 'overview' && <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '20px', alignItems: 'stretch' }}>
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '16px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>{t('Overall health score')}</div>
              <ScoreRing score={data.overallScore} />
            </div>
            <div style={{ flex: '1 1 420px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '12px' }}>
              {CATEGORIES.map((cat) => {
                const catName = (c) => (lang === 'bn' ? cat2(c) : c);
                const score = data.categoryScores[cat];
                const measured = score !== undefined;
                return (
                  <div
                    key={cat}
                    onClick={() => measured && pickCategory(cat)}
                    style={{
                      background: 'var(--surface)', border: `1px solid ${categoryFilter === cat ? 'var(--accent-blue)' : 'var(--border)'}`,
                      borderRadius: '10px', padding: '14px 16px', cursor: measured ? 'pointer' : 'default', opacity: measured ? 1 : 0.55,
                    }}
                  >
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>{catName(cat)}</div>
                    <div style={{ fontFamily: 'var(--font-data)', fontSize: '24px', fontWeight: 600, color: scoreColor(measured ? score : null) }}>
                      {measured ? score : 'N/A'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>}

          {tab === 'overview' && <ReliabilityBanner data={data} />}
          {tab === 'reports' && <ReportButtons api={API_BASE} data={data} />}
          {tab === 'overview' && (<>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '20px' }}>
            {['critical', 'high', 'medium', 'low'].map((sev) => (
              <StatCard key={sev} label={t(SEVERITY_META[sev].label)} value={data.severityCounts[sev]} color={SEVERITY_META[sev].color} />
            ))}
            <StatCard label={t('Pages scanned')} value={data.pagesScanned} />
          </div>

          <DashboardCharts data={data} cat2={cat2} />

          {data.notices?.length > 0 && (
            <div style={{ padding: '12px 16px', background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: '8px', fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '20px' }}>
              {data.notices.map((n, i) => <div key={i}>Note: {n.title} — {n.evidence}</div>)}
            </div>
          )}

          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '18px 20px', marginBottom: '24px' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px' }}>{t('Summary')}</div>
            <div style={{ fontSize: '14px', lineHeight: 1.6, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{data.aiSummary}</div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '10px' }}>
              Scores are calculated by SoftInza's fixed rules — they are not Google's official scores. {data.summarySource === 'ai' ? 'AI only writes the plain-language summary.' : 'The summary is rule-based.'}
              Scanned {new Date(data.scannedAt).toLocaleString()}.
            </div>
          </div>

          <TechCard data={data} />
          <ScoreBreakdown data={data} />
          </>)}
          {tab === 'issues' && (<>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap', marginBottom: '20px', paddingBottom: '14px', borderBottom: '1px solid var(--border)' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', letterSpacing: '-0.02em' }}>{t('Issues found')}</h2>
              <div style={{ marginTop: '5px', color: 'var(--text-secondary)', fontSize: '12.5px' }}>{visible.length} {t('issues shown')} · {categoryFilter === 'All' ? t('All categories') : cat2(categoryFilter)}</div>
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>{t('Choose a category from the sidebar')}</div>
          </div>

          {grouped.length === 0 && (
            <div style={{ padding: '18px', color: 'var(--accent-blue)', background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '9px', fontSize: '13.5px' }}>✓ No problems found in this section.</div>
          )}

          {grouped.map(({ sev, items }) => (
            <div key={sev} style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '0.04em', color: SEVERITY_META[sev].color, marginBottom: '10px' }}>
                {(lang === 'bn' ? SEVERITY_META_BN[sev] : SEVERITY_META[sev].label).toUpperCase()} ({items.length})
              </div>
              {items.map((issue) => <IssueCard key={issue.id} issue={issue} />)}
            </div>
          ))}

          </>)}
          {tab === 'fix' && <FixPlanTab data={data} />}
          {tab === 'fixfiles' && <FixFilesTab data={data} api={API_BASE} />}
          {tab === 'reports' && <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Choose a report format above to open or download the complete scan report.</div>}
          {tab === 'bulk' && <BulkPanel api={API_BASE} visitorId={getVisitorId()} />}
          {tab === 'preview' && <PreviewTab data={data} />}
          {tab === 'business' && <BusinessTab data={data} />}
          {tab === 'details' && <DetailsTab data={data} api={API_BASE} />}
          {tab === 'history' && <HistoryPanel api={API_BASE} visitorId={getVisitorId()} data={data} />}
          {tab === 'competitor' && <CompetitorPanel api={API_BASE} target={data.target} visitorId={getVisitorId()} />}
          {tab === 'monitor' && (<><EmailBox api={API_BASE} data={data} /><MonitorPanel api={API_BASE} target={data.target} /></>)}
          {tab === 'overview' && <div style={{ marginTop: '28px', padding: '22px 24px', background: 'var(--surface)', border: '1px solid var(--accent-blue)', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '16px' }}>{t('Need help improving your website?')}</div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>Let Softinza handle your website improvements.</div>
            </div>
            <a
              href={CTA_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => sendEvent('cta_click', { category: categoryFilter })}
              style={{ ...buttonStyle, textDecoration: 'none', display: 'inline-block' }}
            >
              {t('Talk to Softinza')}
            </a>
          </div>}
        </>
      )}
    </SoftinzaLayout>
  );
}

const inputStyle = {
  padding: '10px 12px', background: 'var(--bg)', border: '1px solid var(--border)',
  color: 'var(--text-primary)', fontSize: '14px', borderRadius: '8px',
};
const buttonStyle = {
  padding: '11px 18px', background: 'var(--accent-black)', color: '#fff', border: 'none',
  borderRadius: '8px', fontWeight: 600, fontSize: '13.5px', cursor: 'pointer',
};
const chip = (active) => ({
  padding: '5px 12px', fontSize: '12.5px', borderRadius: '20px', cursor: 'pointer',
  background: active ? 'var(--accent-blue)' : 'transparent',
  color: active ? '#fff' : 'var(--text-secondary)',
  border: `1px solid ${active ? 'var(--accent-blue)' : 'var(--border)'}`,
});
