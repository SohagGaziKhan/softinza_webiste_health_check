import { useState, useEffect } from 'react';
import { Badge } from './SoftinzaLayout';
import { useT } from '../lib/i18n';

export const box = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '16px 18px', marginBottom: '14px' };
export const inputStyle = { padding: '9px 11px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-primary)', fontSize: '13.5px', borderRadius: '8px' };
export const buttonStyle = { padding: '9px 16px', background: 'var(--accent-black)', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' };
export const ghostButton = { ...buttonStyle, background: 'transparent', color: 'var(--text-secondary)', border: '1px solid var(--border)' };
const muted = { color: 'var(--text-muted)', fontSize: '12px' };
const mono = { fontFamily: 'var(--font-data)', fontSize: '12px', wordBreak: 'break-all' };
const SEV_COLOR = { critical: 'var(--accent-red)', high: '#F97316', medium: 'var(--accent-amber)', low: 'var(--text-muted)' };
const kb = (b) => (b == null ? '—' : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

function KV({ rows }) {
  const { t } = useT();
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px 18px' }}>
      {rows.map(([k, v]) => (
        <div key={k}><div style={muted}>{t(k)}</div><div style={{ fontSize: '13px', color: 'var(--text-secondary)', wordBreak: 'break-word' }}>{v ?? '—'}</div></div>
      ))}
    </div>
  );
}
const Title = ({ children }) => { const { t } = useT(); return <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '10px' }}>{typeof children === 'string' ? t(children) : children}</div>; };
const yn = (b) => (b ? '✓ Found' : '✗ Not found');

export function ReliabilityBanner({ data }) {
  const rel = data.reliability;
  if (!rel || rel.level !== 'low') return null;
  return (
    <div style={{ ...box, borderColor: 'var(--accent-amber)', background: 'rgba(245,158,11,0.08)' }}>
      <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '6px', color: 'var(--accent-amber)' }}>⚠ These results may not be reliable</div>
      {rel.reasons.map((r, i) => <div key={i} style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: '4px' }}>{r}</div>)}
    </div>
  );
}

export function TechCard({ data, detailed = false }) {
  const t = data.reports?.technology;
  if (!t) return null;
  const groups = {};
  t.technologies.forEach((x) => { (groups[x.category] = groups[x.category] || []).push(x); });
  const conf = { high: 'var(--accent-green)', medium: 'var(--accent-amber)', low: 'var(--text-muted)' };
  return (
    <div style={box}>
      <Title>Built with</Title>
      <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '10px' }}>{t.summary}</div>
      {data.renderMode === 'rendered' && <div style={{ ...muted, marginBottom: '8px' }}>This site builds its pages with JavaScript, so the scan opened it in a real browser.</div>}
      {Object.entries(groups).map(([cat, items]) => (
        <div key={cat} style={{ marginBottom: '8px' }}>
          <div style={muted}>{cat}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
            {items.map((x) => (
              <span key={x.name} title={x.evidence.join(' · ')} style={{ padding: '3px 10px', borderRadius: '12px', border: `1px solid ${conf[x.confidence]}`, fontSize: '12.5px', color: 'var(--text-primary)' }}>
                {x.name}{x.version ? ` ${x.version}` : ''} <span style={{ color: conf[x.confidence], fontSize: '11px' }}>· {x.confidence}</span>
              </span>
            ))}
          </div>
          {detailed && items.map((x) => <div key={x.name + 'e'} style={{ ...mono, color: 'var(--text-muted)', marginLeft: '4px' }}>{x.name}: {x.evidence.join(' · ')}</div>)}
        </div>
      ))}
      <div style={{ ...muted, marginTop: '8px' }}>{t.note}</div>
    </div>
  );
}

export function ScoreBreakdown({ data }) {
  const cats = Object.entries(data.scoreBreakdown || {});
  return (
    <div style={box}>
      <Title>Why each score is what it is</Title>
      <div style={{ ...muted, marginBottom: '10px' }}>{data.scoreDisclaimer}</div>
      {cats.map(([cat, b]) => (
        <div key={cat} style={{ marginBottom: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
            <b>{cat}: {b.score}/100</b>
            {b.potentialScoreIfCriticalAndHighFixed != null && b.potentialScoreIfCriticalAndHighFixed > b.score && <span style={muted}>Fix critical + high issues → about {b.potentialScoreIfCriticalAndHighFixed}</span>}
          </div>
          <div style={muted}>{b.source}</div>
          {b.reasons.map((r) => <div key={r.title} style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>−{r.pointsLost} pts · {r.title} ({r.count}×, {r.severity})</div>)}
        </div>
      ))}
      <div style={{ fontSize: '13px' }}>Overall now <b>{data.overallScore}</b> → about <b>{data.overallPotential}</b> after fixing every critical and high issue.</div>
    </div>
  );
}

export function FixPlanTab({ data }) {
  const key = `softinza_fixplan_${data.scanId}`;
  const [done, setDone] = useState({});
  useEffect(() => { try { setDone(JSON.parse(localStorage.getItem(key) || '{}')); } catch (e) { /* ignore */ } }, [key]);
  const toggle = (id) => { const n = { ...done, [id]: !done[id] }; setDone(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch (e) { /* ignore */ } };
  return (
    <div>
      <div style={{ ...muted, marginBottom: '12px' }}>Work top to bottom. Ticks are saved in this browser only. Effort: quick = minutes, moderate = hours, involved = needs a developer.</div>
      {data.fixPlan.map((g) => (
        <div key={g.priority} style={{ marginBottom: '18px' }}>
          <div style={{ fontWeight: 700, fontSize: '12px', letterSpacing: '0.04em', color: SEV_COLOR[g.severity], marginBottom: '8px' }}>{g.priority.toUpperCase()} ({g.items.length})</div>
          {g.items.map((it) => (
            <div key={it.id} style={{ ...box, borderLeft: `3px solid ${SEV_COLOR[it.severity]}`, opacity: done[it.id] ? 0.55 : 1, padding: '12px 16px', marginBottom: '8px' }}>
              <label style={{ display: 'flex', gap: '10px', cursor: 'pointer', alignItems: 'flex-start' }}>
                <input type="checkbox" checked={!!done[it.id]} onChange={() => toggle(it.id)} style={{ marginTop: '3px' }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: '13.5px', textDecoration: done[it.id] ? 'line-through' : 'none' }}>{it.title} <span style={muted}>· {it.category} · {it.count} found · {it.effort}</span></div>
                  <ol style={{ margin: '8px 0 6px', paddingLeft: '18px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>{it.howToFix.map((s, i) => <li key={i}>{s}</li>)}</ol>
                  {it.affectedUrls.length > 0 && <div style={{ ...mono, color: 'var(--text-muted)' }}>{it.affectedUrls.slice(0, 3).join('  ·  ')}{it.count > 3 ? `  +${it.count - 3} more` : ''}</div>}
                </div>
              </label>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function PreviewTab({ data }) {
  const [mode, setMode] = useState('desktop');
  const { t } = useT();
  return (
    <div>
      <div style={{ ...muted, marginBottom: '10px' }}>This is an estimate of how a Google result could look. Google may rewrite titles and snippets, so the real result can differ.</div>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
        {['desktop', 'mobile'].map((m) => <button key={m} onClick={() => setMode(m)} style={mode === m ? buttonStyle : ghostButton}>{m}</button>)}
      </div>
      {data.searchPreview[0] && data.searchPreview[0].social && (() => {
        const so = data.searchPreview[0].social; const host = (() => { try { return new URL(data.searchPreview[0].url).hostname.toUpperCase(); } catch (e) { return ''; } })();
        const card = (title, desc, img, site, width) => (
          <div style={{ width, maxWidth: '100%', background: '#fff', border: '1px solid #dadde1', borderRadius: '8px', overflow: 'hidden', color: '#1c1e21' }}>
            {img ? <img alt="" src={img} style={{ width: '100%', aspectRatio: '1.91 / 1', objectFit: 'cover', display: 'block', background: '#eee' }} /> : <div style={{ aspectRatio: '1.91 / 1', background: '#eee', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', color: '#777' }}>No image (og:image missing)</div>}
            <div style={{ padding: '10px 12px', background: '#f2f3f5' }}><div style={{ fontSize: '11.5px', color: '#606770' }}>{site}</div><div style={{ fontWeight: 600, fontSize: '15px', margin: '2px 0' }}>{title || '(no og:title)'}</div><div style={{ fontSize: '13px', color: '#606770' }}>{(desc || '(no og:description)').slice(0, 110)}</div></div>
          </div>
        );
        return (
          <div style={{ marginBottom: '18px' }}>
            <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '8px' }}>{t('Social previews')}</div>
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
              <div><div style={muted}>{t('Facebook / LinkedIn')}</div>{card(so.title, so.description, so.image, so.siteName || host, '420px')}</div>
              <div><div style={muted}>{t('X (Twitter)')}</div>{card(so.twitterTitle || so.title, so.description, so.twitterImage || so.image, host.toLowerCase(), '420px')}<div style={{ ...muted, marginTop: '4px' }}>twitter:card = {so.twitterCard || 'not set'}</div></div>
            </div>
            <div style={{ ...muted, marginTop: '6px' }}>Built from the page's own tags. Each network may show it a little differently; Facebook's Sharing Debugger shows the real result.</div>
          </div>
        );
      })()}
      {data.searchPreview.map((p) => {
        const v = p[mode];
        return (
          <div key={p.url} style={{ ...box, background: '#fff', maxWidth: mode === 'mobile' ? '380px' : '660px' }}>
            <div style={{ fontSize: '12px', color: '#202124', wordBreak: 'break-all' }}>{p.displayUrl}</div>
            <div style={{ fontSize: '19px', color: '#1a0dab', lineHeight: 1.3, margin: '2px 0' }}>{v.title}</div>
            <div style={{ fontSize: '13.5px', color: '#4d5156', lineHeight: 1.5 }}>{v.description}</div>
            <div style={{ fontSize: '11.5px', color: '#777', marginTop: '6px' }}>
              {p.titleMissing && 'No <title> tag. '}{v.titleTruncated && 'Title likely cut off. '}{p.descriptionIsGenerated && 'No meta description — Google will write its own snippet. '}{!p.descriptionIsGenerated && v.descriptionTruncated && 'Description likely cut off. '}({p.titleChars} title chars, {p.descriptionChars} description chars)
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function BusinessTab({ data }) {
  const { t } = useT();
  const b = data.reports.business;
  if (!b) return <div style={muted}>Business checks did not run.</div>;
  return (
    <div>
      <div style={box}>
        <Title>Business readiness checklist</Title>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '8px' }}>
          {b.checklist.map((c) => (
            <div key={c.key} style={{ fontSize: '13px', color: c.found ? 'var(--accent-green)' : 'var(--accent-red)' }}>
              {c.found ? '✓' : '✗'} <span style={{ color: 'var(--text-secondary)' }}>{t(c.label)}</span>
              {c.found && c.evidence && <div style={{ ...mono, color: 'var(--text-muted)', marginLeft: '16px' }}>{String(c.evidence).slice(0, 70)}</div>}
            </div>
          ))}
        </div>
      </div>
      <div style={box}>
        <Title>Contact information</Title>
        <KV rows={[['Emails', b.contact.emails.join(', ') || null], ['Phones', b.contact.phones.join(', ') || null], ['Address', yn(b.contact.address)], ['Contact page', b.contact.contactPage], ['Contact form', yn(b.contact.contactForm)], ['Map embed', yn(b.contact.mapEmbed)], ['WhatsApp', yn(b.contact.whatsapp)], ['Click-to-call link', yn(b.contact.clickToCall)], ['Social profiles', b.contact.social.join(', ') || null]]} />
      </div>
      <div style={box}>
        <Title>Conversion readiness</Title>
        <KV rows={[['CTAs on homepage', b.conversion.ctaOnHomepage], ['CTAs across scanned pages', b.conversion.ctaTotal], ['Inquiry form', yn(b.conversion.inquiryForm)], ['Contact paths', b.conversion.contactPaths], ['Chat widgets', b.conversion.chatWidgets.join(', ') || null]]} />
      </div>
      <div style={box}>
        <Title>Privacy &amp; cookies</Title>
        <KV rows={[['Privacy policy', b.privacy.privacyPolicyUrl || yn(false)], ['Terms page', b.privacy.termsUrl || yn(false)], ['Cookie notice', yn(b.privacy.cookieNotice)], ['Tracking scripts found', b.privacy.trackers.join(', ') || 'None detected']]} />
      </div>
      <div style={muted}>{b.notes.map((n) => <div key={n}>• {n}</div>)}</div>
    </div>
  );
}

export function DetailsTab({ data, api }) {
  const r = data.reports; const perf = data.performance;
  return (
    <div>
      {data.coverage && <div style={box}><Title>Audit coverage</Title><KV rows={[['Coverage completed', `${data.coverage.percent}%`], ['Pages discovered', data.coverage.pagesDiscovered], ['Pages scanned', data.coverage.pagesScanned], ['Crawl complete', data.coverage.crawlComplete ? 'Yes' : 'No'], ['Tests completed', `${data.coverage.completedTests}/${data.coverage.totalTests}`]]} /><div style={{ ...muted, marginTop: '8px' }}>{data.coverage.note}</div></div>}
      {perf && (
        <div style={box}>
          <Title>{perf.source === 'local' ? 'Speed (local lab test: Chromium, mobile, throttled)' : 'Speed (Google PageSpeed Insights, mobile, homepage)'}</Title>
          <KV rows={[['LCP', perf.metrics.LCP != null ? `${Math.round(perf.metrics.LCP)} ms` : null], ['FCP', perf.metrics.FCP != null ? `${Math.round(perf.metrics.FCP)} ms` : null], ['CLS', perf.metrics.CLS != null ? perf.metrics.CLS.toFixed(3) : null], ['TBT', perf.metrics.TBT != null ? `${Math.round(perf.metrics.TBT)} ms` : null], ['Page size', kb(perf.pageSizeBytes)], ['Requests', perf.requestCount]]} />
          {perf.source === 'local' && <div style={{ ...muted, marginBottom: '8px' }}>{perf.method}. Results depend on the power of the server that ran the scan — use them to compare before/after, and use Google PageSpeed (add PAGESPEED_API_KEY) as the reference.</div>}
          {perf.fieldData && <div style={{ marginTop: '10px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>Real-user Core Web Vitals: {['LCP', 'CLS', 'INP'].filter((k) => perf.fieldData[k]).map((k) => `${k} ${perf.fieldData[k].value} (${perf.fieldData[k].category})`).join(' · ')}</div>}
          {perf.heaviestResources?.length > 0 && <div style={{ marginTop: '10px' }}><div style={muted}>Heaviest resources</div>{perf.heaviestResources.slice(0, 5).map((x) => <div key={x.url} style={mono}>{kb(x.sizeBytes)} · {x.durationMs ?? '—'} ms · {x.url}</div>)}</div>}
        </div>
      )}
      <TechCard data={data} detailed />
      {r.ssl && <div style={box}><Title>SSL certificate</Title>{r.ssl.available ? <KV rows={[['Issuer', r.ssl.issuer], ['Valid until', r.ssl.validTo?.slice(0, 10)], ['Days left', r.ssl.daysLeft], ['Trusted', r.ssl.trusted ? 'Yes' : `No (${r.ssl.authError})`], ['TLS', r.ssl.protocol]]} /> : <div style={muted}>{r.ssl.note}</div>}</div>}
      {r.dns && <div style={box}><Title>Domain &amp; DNS</Title>{r.dns.available ? <KV rows={[['A records', r.dns.a.join(', ')], ['Nameservers', r.dns.nameservers.join(', ')], ['Mail servers', r.dns.mx.join(', ') || 'None'], ['SPF / DMARC', `${r.dns.spf ? 'SPF ✓' : 'SPF ✗'} · ${r.dns.dmarc ? 'DMARC ✓' : 'DMARC ✗'}`], ['Domain expiry', r.dns.expiry?.available ? `${r.dns.expiry.expiresAt.slice(0, 10)} (${r.dns.expiry.daysLeft} days)` : r.dns.expiry?.note]]} /> : <div style={muted}>{r.dns.note}</div>}</div>}
      {r.server && <div style={box}><Title>Server &amp; availability</Title><KV rows={[['Status', r.server.availability.statusCode], ['Response time (median)', r.server.availability.responseTimeMs != null ? `${r.server.availability.responseTimeMs} ms` : null], ['HTTP → HTTPS', r.server.httpsRedirect ? `${r.server.httpsRedirect.status}` : 'n/a'], ['HTML compression', r.server.compression?.html?.encoding || 'none'], ['404 test page', r.server.errorPage?.status ? `HTTP ${r.server.errorPage.status}${r.server.errorPage.custom ? ' (custom page)' : ''}` : null]]} /><div style={{ ...muted, marginTop: '8px' }}>{r.server.availability.note} {r.server.errorPage?.note}</div></div>}
      {r.indexability && <div style={box}><Title>Indexability &amp; sitemap</Title><KV rows={[['robots.txt', yn(r.indexability.robots.found)], ['Sitemap', r.indexability.sitemap.found ? `${r.indexability.sitemap.urlCount} URLs` : yn(false)], ['Crawled pages not in sitemap', r.indexability.crawlComparison.notInSitemap], ['Orphan sitemap URLs', r.indexability.crawlComparison.comparedFully ? r.indexability.crawlComparison.orphanCount : 'not checked (crawl hit page limit)']]} /></div>}
      {r.schema && <div style={box}><Title>Structured data</Title><KV rows={[['Pages with structured data', r.schema.pagesWithStructuredData], ['JSON-LD blocks', `${r.schema.jsonLdBlocks} (${r.schema.invalidBlocks} invalid)`], ['Types', Object.entries(r.schema.types).map(([k, v]) => `${k}×${v}`).join(', ') || null]]} /></div>}
      {r.images && <div style={box}><Title>Images</Title><KV rows={[['Image tags', r.images.totalImageTags], ['Sizes checked', r.images.sizesChecked], ['Legacy formats (JPG/PNG/GIF)', r.images.legacyFormatCount], ['Missing width/height', r.images.missingDimensions]]} />{r.images.largest.map((x) => <div key={x.url} style={mono}>{kb(x.bytes)} · {x.url}</div>)}</div>}
      {r.resources && <div style={box}><Title>Fonts &amp; resources (homepage)</Title><KV rows={[['Font families', r.resources.fontFamilies.join(', ') || null], ['Scripts / stylesheets', `${r.resources.scripts} / ${r.resources.stylesheets}`], ['Render-blocking scripts', r.resources.renderBlockingScripts], ['Third-party hosts', r.resources.thirdPartyHosts.length]]} /></div>}
      {r.multilingual && <div style={box}><Title>Languages</Title><KV rows={[['Detected', r.multilingual.languagesDetected.join(', ') || null], ['Pages with hreflang', r.multilingual.hreflangPages], ['Charset', r.multilingual.charset]]} /></div>}
      {r.browser && <div style={box}><Title>Deep browser check</Title>{r.browser.pages.map((p) => <div key={p.url} style={{ marginBottom: '8px' }}><div style={mono}>{p.url}</div><div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>JS errors {p.jsErrors.length} · console errors {p.consoleErrors.length} · failed requests {p.failedRequests.length}{p.mobile ? ` · mobile width ${p.mobile.scrollWidth}px (screen ${p.mobile.viewport}px)` : ''}</div></div>)}</div>}
      <ExtraDetails data={data} api={api} />
      <div style={box}>
        <Title>Pages scanned (table)</Title>
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}><thead><tr style={{ textAlign: 'left', color: 'var(--text-muted)' }}><th>URL</th><th>Status</th><th>Time</th><th>Size</th><th>Issues</th></tr></thead>
          <tbody>{data.pages.map((p) => <tr key={p.url} style={{ borderTop: '1px solid var(--border)' }}><td style={{ ...mono, padding: '5px 8px 5px 0' }}>{p.url}</td><td>{p.status ?? 'ERR'}</td><td>{p.responseTimeMs ?? '—'} ms</td><td>{kb(p.sizeBytes)}</td><td>{p.issueCount}</td></tr>)}</tbody></table></div>
      </div>
    </div>
  );
}

export function useConfig(api) {
  const [c, setC] = useState({ leadGate: false, emailEnabled: false, telegramEnabled: false, maxBulkUrls: 10 });
  useEffect(() => { fetch(`${api}/api/config`).then((r) => r.json()).then(setC).catch(() => {}); }, [api]);
  return c;
}

export function LangToggle() {
  const { lang, setLang } = useT();
  return (
    <div style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }} title="Language / ভাষা">
      {[['en', 'EN'], ['bn', 'বাংলা']].map(([k, l]) => <button key={k} onClick={() => setLang(k)} style={{ padding: '6px 12px', border: 'none', cursor: 'pointer', fontSize: '12.5px', background: lang === k ? 'var(--accent-blue)' : 'transparent', color: lang === k ? '#fff' : 'var(--text-secondary)' }}>{l}</button>)}
    </div>
  );
}

function LeadGate({ api, data, onDone }) {
  const { t } = useT();
  const [f, setF] = useState({ email: '', name: '', phone: '', consent: false }); const [msg, setMsg] = useState(null);
  async function submit(e) {
    e.preventDefault(); setMsg('…');
    const r = await fetch(`${api}/api/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, scanId: data.scanId, source: 'report' }) }).then((x) => x.json()).catch(() => ({ error: 'Network error' }));
    if (r.ok) { try { localStorage.setItem('softinza_lead_ok', '1'); } catch (er) { /* ignore */ } onDone(); } else setMsg(r.error);
  }
  return (
    <form onSubmit={submit} style={{ ...box }}>
      <Title>Enter your email to download the report</Title>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
        <input style={{ ...inputStyle, flex: '1 1 200px' }} type="email" required placeholder={t('Your email')} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input style={{ ...inputStyle, flex: '1 1 160px' }} placeholder={t('Your name (optional)')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input style={{ ...inputStyle, flex: '1 1 140px' }} placeholder={t('Phone (optional)')} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      </div>
      <label style={{ fontSize: '12.5px', color: 'var(--text-secondary)', display: 'flex', gap: '8px', alignItems: 'center' }}><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} required /> {t('I agree to be contacted about my report and website.')}</label>
      <div style={{ marginTop: '10px', display: 'flex', gap: '10px', alignItems: 'center' }}><button style={buttonStyle}>{t('Unlock downloads')}</button>{msg && <span style={{ ...muted, color: 'var(--accent-red)' }}>{msg}</span>}</div>
    </form>
  );
}

function ShareBox({ api, data }) {
  const { t } = useT();
  const [days, setDays] = useState(7); const [link, setLink] = useState(null); const [err, setErr] = useState(null); const [copied, setCopied] = useState(false);
  async function make() {
    setErr(null);
    const r = await fetch(`${api}/api/share`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scanId: data.scanId, days }) }).then((x) => x.json()).catch(() => ({ error: 'Network error' }));
    if (r.ok) setLink(r); else setErr(r.error);
  }
  return (
    <div style={{ ...box, display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
      <span style={{ fontSize: '13px', fontWeight: 600 }}>{t('Share link (expires)')}</span>
      <select style={inputStyle} value={days} onChange={(e) => setDays(Number(e.target.value))}>{[1, 7, 30].map((d) => <option key={d} value={d}>{d} {t('days')}</option>)}</select>
      <button style={ghostButton} onClick={make}>{t('Create share link')}</button>
      {link && <><input readOnly value={link.url} style={{ ...inputStyle, flex: '1 1 260px', fontFamily: 'var(--font-data)', fontSize: '12px' }} onFocus={(e) => e.target.select()} /><button style={ghostButton} onClick={() => { navigator.clipboard?.writeText(link.url); setCopied(true); }}>{copied ? t('Copied') : t('Copy')}</button></>}
      {err && <span style={{ ...muted, color: 'var(--accent-red)' }}>{err}</span>}
    </div>
  );
}

export function ReportButtons({ api, data, compareTo }) {
  const { t } = useT(); const cfg = useConfig(api);
  const [unlocked, setUnlocked] = useState(false);
  useEffect(() => { try { setUnlocked(localStorage.getItem('softinza_lead_ok') === '1'); } catch (e) { /* ignore */ } }, []);
  if (cfg.leadGate && !unlocked) return <LeadGate api={api} data={data} onDone={() => setUnlocked(true)} />;
  const q = compareTo ? `?compareTo=${compareTo}` : '';
  const a = (ext, label) => <a key={ext} href={`${api}/api/report/${data.scanId}.${ext}${q}`} target="_blank" rel="noopener noreferrer" style={{ ...ghostButton, textDecoration: 'none', display: 'inline-block' }}>{label}</a>;
  return <div style={{ marginBottom: '8px' }}><div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>{a('pdf', `⬇ ${t('PDF report')}`)}{a('html', t('Developer report (HTML)'))}{a('md', t('Markdown (for tickets)'))}{a('json', t('JSON report'))}</div><ShareBox api={api} data={data} /></div>;
}

export function EmailBox({ api, data }) {
  const { t } = useT();
  const [email, setEmail] = useState(''); const [msg, setMsg] = useState(null);
  async function send(e) {
    e.preventDefault(); setMsg('Sending…');
    const r = await fetch(`${api}/api/email-report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scanId: data.scanId, email }) }).then((x) => x.json()).catch(() => ({ error: 'Network error' }));
    setMsg(r.ok ? 'Report sent. Check your inbox.' : r.error);
  }
  return (
    <form onSubmit={send} style={{ ...box, display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
      <span style={{ fontSize: '13px', fontWeight: 600 }}>{t('Email me this report')}</span>
      <input style={{ ...inputStyle, flex: '1 1 220px' }} type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button style={buttonStyle}>{t('Send')}</button>{msg && <span style={muted}>{msg}</span>}
    </form>
  );
}

export function MonitorPanel({ api, target }) {
  const [f, setF] = useState({ email: '', type: 'uptime', intervalMin: 15, rescanDays: 14, telegramChatId: '', slackWebhook: '' }); const { t } = useT(); const [msg, setMsg] = useState(null);
  async function submit(e) {
    e.preventDefault(); setMsg('Sending confirmation email…');
    const r = await fetch(`${api}/api/monitors`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, url: target }) }).then((x) => x.json()).catch(() => ({ error: 'Network error' }));
    setMsg(r.ok ? r.message : r.error);
  }
  return (
    <div style={box}>
      <Title>Monitoring &amp; reminders for {target}</Title>
      <form onSubmit={submit} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input style={{ ...inputStyle, flex: '1 1 220px' }} type="email" required placeholder="you@example.com" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <select style={inputStyle} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="uptime">{t('Down + SSL expiry alerts')}</option><option value="rescan">{t('Re-scan reminder')}</option></select>
        {f.type === 'uptime' ? <select style={inputStyle} value={f.intervalMin} onChange={(e) => setF({ ...f, intervalMin: e.target.value })}>{[5, 15, 30, 60].map((n) => <option key={n} value={n}>every {n} min</option>)}</select>
          : <select style={inputStyle} value={f.rescanDays} onChange={(e) => setF({ ...f, rescanDays: e.target.value })}>{[7, 14, 30, 90].map((n) => <option key={n} value={n}>every {n} days</option>)}</select>}
        <input style={{ ...inputStyle, flex: '1 1 180px' }} placeholder={t('Telegram chat id (optional)')} value={f.telegramChatId} onChange={(e) => setF({ ...f, telegramChatId: e.target.value.trim() })} />
        <input style={{ ...inputStyle, flex: '1 1 240px' }} placeholder={t('Slack webhook (optional)')} value={f.slackWebhook} onChange={(e) => setF({ ...f, slackWebhook: e.target.value.trim() })} />
        <button style={buttonStyle}>{t('Start')}</button>
      </form>
      {msg && <div style={{ ...muted, marginTop: '8px' }}>{msg}</div>}
      <div style={{ ...muted, marginTop: '8px' }}>You must confirm by email. Alerts are sent only when something needs attention (site down after 2 failed checks, recovery, SSL expiring at 30/14/7/3/1 days). Checks run from this server, so they can pause if it is offline.</div>
    </div>
  );
}

export function HistoryPanel({ api, visitorId, data }) {
  const [scans, setScans] = useState(null); const [pick, setPick] = useState([]); const [cmp, setCmp] = useState(null);
  useEffect(() => { fetch(`${api}/api/scans?visitorId=${encodeURIComponent(visitorId || '')}&target=${encodeURIComponent(data.target)}`).then((r) => r.json()).then((j) => setScans(j.scans || [])).catch(() => setScans([])); }, [api, visitorId, data.target, data.scanId]);
  const toggle = (id) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-2)));
  async function compare() { const r = await fetch(`${api}/api/compare?a=${pick[0]}&b=${pick[1]}`).then((x) => x.json()); setCmp(r); }
  if (!scans) return <div style={muted}>Loading history…</div>;
  return (
    <div>
      <div style={{ ...muted, marginBottom: '10px' }}>Scans of this website made from this browser. Tick two to compare.</div>
      {scans.length > 1 && scans.length > 0 && (
        <div style={{ ...box, padding: '10px 14px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>Score over time</div>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-end', height: '60px' }}>{[...scans].reverse().map((s) => <div key={s.id} title={`${s.scannedAt.slice(0, 16)}: ${s.overallScore}`} style={{ width: '22px', height: `${Math.max(4, s.overallScore * 0.6)}px`, background: 'var(--accent-blue)', borderRadius: '3px 3px 0 0' }} />)}</div>
        </div>
      )}
      {scans.map((s) => (
        <label key={s.id} style={{ ...box, display: 'flex', gap: '10px', alignItems: 'center', padding: '10px 14px', marginBottom: '6px', cursor: 'pointer' }}>
          <input type="checkbox" checked={pick.includes(s.id)} onChange={() => toggle(s.id)} />
          <span style={{ fontSize: '13px' }}>{new Date(s.scannedAt).toLocaleString()} — score <b>{s.overallScore}</b> · {s.issueCount} issues{s.id === data.scanId ? ' (this scan)' : ''}</span>
        </label>
      ))}
      <button disabled={pick.length !== 2} onClick={compare} style={{ ...buttonStyle, opacity: pick.length === 2 ? 1 : 0.5 }}>Compare selected</button>
      {cmp && !cmp.error && (
        <div style={{ ...box, marginTop: '14px' }}>
          <Title>Score {cmp.older.overallScore} → {cmp.newer.overallScore} ({cmp.overallChange >= 0 ? '+' : ''}{cmp.overallChange})</Title>
          <div style={{ fontSize: '13px', marginBottom: '8px' }}>Fixed: <b style={{ color: 'var(--accent-green)' }}>{cmp.counts.fixed}</b> · New: <b style={{ color: 'var(--accent-red)' }}>{cmp.counts.new}</b> · Still open: <b>{cmp.counts.remaining}</b></div>
          {cmp.categories.map((c) => <div key={c.category} style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>{c.category}: {c.before ?? '—'} → {c.after ?? '—'} {c.change != null && c.change !== 0 ? `(${c.change > 0 ? '+' : ''}${c.change})` : ''}</div>)}
          {cmp.fixed.length > 0 && <div style={{ marginTop: '8px' }}><div style={muted}>Fixed</div>{cmp.fixed.slice(0, 8).map((i) => <div key={i.id} style={{ fontSize: '12.5px' }}>✓ {i.title}</div>)}</div>}
          <a href={`${api}/api/report/${pick.length === 2 ? (cmp.newer.scanId) : ''}.pdf?compareTo=${cmp.older.scanId}`} target="_blank" rel="noopener noreferrer" style={{ ...ghostButton, textDecoration: 'none', display: 'inline-block', marginTop: '10px' }}>⬇ PDF with before/after</a>
        </div>
      )}
      {cmp?.error && <div style={{ color: 'var(--accent-red)', fontSize: '13px' }}>{cmp.error}</div>}
    </div>
  );
}

export function CompetitorPanel({ api, target, visitorId }) {
  const [comp, setComp] = useState(''); const [loading, setLoading] = useState(false); const [res, setRes] = useState(null);
  async function run(e) {
    e.preventDefault(); setLoading(true); setRes(null);
    const r = await fetch(`${api}/api/compare-sites`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: target, competitorUrl: comp.trim(), visitorId }) }).then((x) => x.json()).catch(() => ({ error: 'Network error' }));
    setRes(r); setLoading(false);
  }
  const rows = res?.yours ? [
    ['Overall score', (m) => m.overallScore], ...Object.keys(res.yours.categoryScores).map((c) => [c, (m) => m.categoryScores[c] ?? '—']),
    ['Server response', (m) => (m.responseTimeMs != null ? `${m.responseTimeMs} ms` : '—')], ['LCP', (m) => (m.lcpMs != null ? `${Math.round(m.lcpMs)} ms` : '—')], ['Page size', (m) => kb(m.pageSizeBytes)], ['SSL days left', (m) => m.sslDaysLeft ?? '—'],
    ['Structured data', (m) => (m.hasSchema ? '✓' : '✗')], ['Sitemap', (m) => (m.hasSitemap ? '✓' : '✗')], ['Privacy policy', (m) => (m.privacyPolicy ? '✓' : '✗')], ['Contact form', (m) => (m.contactForm ? '✓' : '✗')], ['Total issues', (m) => m.issues],
  ] : [];
  return (
    <div>
      <form onSubmit={run} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <input style={{ ...inputStyle, flex: '1 1 300px' }} placeholder="https://competitor.com" value={comp} onChange={(e) => setComp(e.target.value)} required />
        <button style={buttonStyle} disabled={loading}>{loading ? 'Comparing…' : `Compare with ${target.replace(/^https?:\/\//, '').slice(0, 30)}`}</button>
      </form>
      {res?.error && <div style={{ color: 'var(--accent-red)', fontSize: '13px' }}>{res.error}</div>}
      {res?.yours && (
        <div style={box}>
          <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
            <thead><tr style={{ textAlign: 'left', color: 'var(--text-muted)' }}><th></th><th>Your site</th><th>Competitor</th></tr></thead>
            <tbody>{rows.map(([label, f]) => <tr key={label} style={{ borderTop: '1px solid var(--border)' }}><td style={{ padding: '6px 0', color: 'var(--text-secondary)' }}>{label}</td><td>{f(res.yours)}</td><td>{f(res.competitor)}</td></tr>)}</tbody>
          </table>
          <div style={{ ...muted, marginTop: '10px' }}>{res.note}</div>
        </div>
      )}
    </div>
  );
}
export { Badge };


const FIX_INFO = {
  'sitemap.xml': { en: 'List of your pages for search engines. Upload to your site root so it opens at /sitemap.xml.', bn: 'সার্চ ইঞ্জিনের জন্য আপনার পেজের তালিকা। সাইটের মূল ফোল্ডারে রাখুন, যাতে /sitemap.xml ঠিকানায় খোলে।' },
  'robots.txt': { en: 'Tells search engines what to crawl and where your sitemap is. Upload to your site root.', bn: 'সার্চ ইঞ্জিনকে বলে কী পড়বে আর sitemap কোথায়। সাইটের মূল ফোল্ডারে রাখুন।' },
  'schema.json': { en: 'Structured data (Organization / LocalBusiness). Fill in the TODO parts. Already included in the head snippet below.', bn: 'Structured data (Organization / LocalBusiness)। TODO লেখা জায়গাগুলো পূরণ করুন। নিচের head snippet-এও এটা আছে।' },
  'head-snippet.html': { en: 'Title, description, canonical, Open Graph, Twitter and JSON-LD to paste into <head> (for React/Vue sites: into index.html).', bn: 'Title, description, canonical, Open Graph, Twitter ও JSON-LD, যা <head>-এ বসাবেন (React/Vue সাইটে index.html-এ)।' },
  'meta-suggestions.md': { en: 'Suggested titles and descriptions for pages that lack good ones. Edit before use.', bn: 'যে পেজে ভালো title/description নেই সেগুলোর প্রস্তাব। ব্যবহারের আগে নিজে ঠিক করে নিন।' },
};
export function FixFilesTab({ data, api }) {
  const { t, lang } = useT(); const files = data.fixFiles || {}; const [open, setOpen] = useState(null); const [copied, setCopied] = useState(null);
  const names = Object.keys(FIX_INFO).filter((n) => files[n] !== undefined);
  if (!names.length) return <div style={muted}>No fix files could be generated for this scan.</div>;
  return (
    <div>
      <div style={{ ...muted, marginBottom: '12px' }}>{lang === 'bn' ? 'এগুলো শুধু এই পরীক্ষা থেকে বানানো শুরুর খসড়া। সাইটে বসানোর আগে নিজে পড়ে TODO অংশ পূরণ করুন।' : 'These are starting points generated only from this scan. Read them, fill in the TODO parts, then add them to your site.'}</div>
      {names.map((n) => (
        <div key={n} style={box}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div><b style={{ fontFamily: 'var(--font-data)' }}>{n}</b><div style={muted}>{FIX_INFO[n][lang === 'bn' ? 'bn' : 'en']}</div></div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button style={ghostButton} onClick={() => setOpen(open === n ? null : n)}>{open === n ? '–' : '👁'}</button>
              <button style={ghostButton} onClick={() => { navigator.clipboard?.writeText(files[n]); setCopied(n); }}>{copied === n ? t('Copied') : t('Copy')}</button>
              <a style={{ ...ghostButton, textDecoration: 'none' }} href={`${api}/api/fixes/${data.scanId}/${n}?download=1`}>⬇ {t('Download')}</a>
            </div>
          </div>
          {open === n && <pre style={{ marginTop: '10px', padding: '10px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'auto', maxHeight: '320px', fontSize: '12px', fontFamily: 'var(--font-data)', whiteSpace: 'pre-wrap' }}>{files[n]}</pre>}
        </div>
      ))}
    </div>
  );
}

export function BulkPanel({ api, visitorId }) {
  const { t } = useT(); const cfg = useConfig(api);
  const [text, setText] = useState(''); const [pages, setPages] = useState(3); const [job, setJob] = useState(null); const [err, setErr] = useState(null);
  async function start(e) {
    e.preventDefault(); setErr(null); setJob(null);
    const urls = text.split(/\n+/).map((x) => x.trim()).filter(Boolean);
    const r = await fetch(`${api}/api/bulk`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls, maxPages: pages, visitorId }) }).then((x) => x.json()).catch(() => ({ error: 'Network error' }));
    if (!r.ok) return setErr(r.error);
    setJob({ id: r.jobId, done: false, rows: urls.map((u) => ({ url: u, status: 'queued' })) });
  }
  useEffect(() => {
    if (!job || job.done) return undefined;
    const iv = setInterval(async () => { const j = await fetch(`${api}/api/bulk/${job.id}`).then((x) => x.json()).catch(() => null); if (j && j.rows) setJob(j); }, 2000);
    return () => clearInterval(iv);
  }, [job, api]);
  return (
    <div>
      <form onSubmit={start} style={box}>
        <Title>Websites (one per line)</Title>
        <textarea style={{ ...inputStyle, width: '100%', minHeight: '110px', fontFamily: 'var(--font-data)' }} placeholder={'https://site-one.com\nhttps://site-two.com'} value={text} onChange={(e) => setText(e.target.value)} required />
        <div style={{ display: 'flex', gap: '10px', marginTop: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select style={inputStyle} value={pages} onChange={(e) => setPages(Number(e.target.value))}>{[1, 3, 5].map((n) => <option key={n} value={n}>{n} pages / site</option>)}</select>
          <button style={buttonStyle}>{t('Start bulk scan')}</button><span style={muted}>max {cfg.maxBulkUrls}</span>
          {err && <span style={{ ...muted, color: 'var(--accent-red)' }}>{err}</span>}
        </div>
      </form>
      {job && (
        <div style={box}>
          <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
            <thead><tr style={{ textAlign: 'left', color: 'var(--text-muted)' }}><th>URL</th><th>Status</th><th>Score</th><th>Critical/High</th><th>Top issue</th></tr></thead>
            <tbody>{job.rows.map((r) => <tr key={r.url} style={{ borderTop: '1px solid var(--border)' }}><td style={{ ...mono, padding: '5px 8px 5px 0' }}>{r.url}</td><td>{r.status}{r.error ? ` — ${r.error}` : ''}</td><td><b>{r.overallScore ?? '—'}</b></td><td>{r.counts ? `${r.counts.critical}/${r.counts.high}` : '—'}</td><td>{r.topIssue || '—'}{r.reliability === 'low' ? ' ⚠' : ''}</td></tr>)}</tbody>
          </table></div>
          {job.done && <a href={`${api}/api/bulk/${job.id}.csv`} style={{ ...ghostButton, textDecoration: 'none', display: 'inline-block', marginTop: '10px' }}>⬇ {t('Download CSV')}</a>}
          {!job.done && <div style={{ ...muted, marginTop: '8px' }}>…</div>}
        </div>
      )}
    </div>
  );
}

function ExtraDetails({ data, api }) {
  const r = data.reports || {}; const sc = r.screenshots; const ck = r.cookies; const ma = r.metaAssets; const ct = r.content; const ls = r.linkStructure;
  return (
    <>
      {sc && (sc.desktop || sc.mobile) && (
        <div style={box}><Title>Screenshots</Title>
          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            {sc.desktop && <img alt="desktop screenshot" src={`${api}${sc.desktop}`} style={{ maxWidth: '100%', width: '560px', border: '1px solid var(--border)', borderRadius: '8px' }} />}
            {sc.mobile && <img alt="mobile screenshot" src={`${api}${sc.mobile}`} style={{ maxWidth: '100%', width: '200px', border: '1px solid var(--border)', borderRadius: '8px' }} />}
          </div>
          <div style={{ ...muted, marginTop: '8px' }}>What the scanner's browser saw (kept for a limited time).</div></div>
      )}
      {ck && ck.cookies.length > 0 && (
        <div style={box}><Title>Cookies</Title>
          <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}>
            <thead><tr style={{ textAlign: 'left', color: 'var(--text-muted)' }}><th>Name</th><th>Type</th><th>Secure</th><th>HttpOnly</th><th>SameSite</th><th>Domain</th></tr></thead>
            <tbody>{ck.cookies.map((c) => <tr key={c.name + c.domain} style={{ borderTop: '1px solid var(--border)' }}><td style={mono}>{c.name}</td><td>{c.category}</td><td>{c.secure ? '✓' : '✗'}</td><td>{c.httpOnly ? '✓' : '✗'}</td><td>{c.sameSite || '—'}</td><td style={mono}>{c.domain}</td></tr>)}</tbody>
          </table></div>
          {!ck.browserChecked && <div style={{ ...muted, marginTop: '8px' }}>Only cookies set by the server's headers. Turn on “Deep browser check” to also see cookies set by scripts.</div>}</div>
      )}
      {ma && (
        <div style={box}><Title>Open Graph image, favicon & more</Title>
          <KV rows={[['og:image', ma.ogImage ? `${ma.ogImage.status ?? 'error'} · ${ma.ogImage.width ? `${ma.ogImage.width}×${ma.ogImage.height}px` : ma.ogImage.type || ''}` : yn(false)], ['Favicon', yn(ma.favicon?.found)], ['Apple touch icon', yn(ma.appleTouchIcon)], ['Web app manifest', ma.manifest ? (ma.manifest.valid ? 'valid' : 'problem') : '—'], ['security.txt', yn(ma.securityTxt)]]} /></div>
      )}
      {ct && ct.pages.length > 0 && (
        <div style={box}><Title>Content</Title>
          {[...ct.pages].sort((a, b) => a.words - b.words).slice(0, 8).map((p) => <div key={p.url} style={mono}>{p.words} words · {p.url}</div>)}
          <div style={{ ...muted, marginTop: '6px' }}>Shortest pages first. A rough guide, not a quality verdict.</div></div>
      )}
      {ls && (
        <div style={box}><Title>Internal links</Title>
          <KV rows={[['Deepest page (clicks from home)', ls.maxDepth]]} />
          <div style={{ marginTop: '8px' }}><div style={muted}>Most linked-to pages</div>{ls.mostLinked.map((p) => <div key={p.url} style={mono}>{p.inbound} links in · {p.url}</div>)}</div>
          <div style={{ marginTop: '8px' }}><div style={muted}>Least linked-to pages</div>{ls.leastLinked.map((p) => <div key={p.url} style={mono}>{p.inbound} links in · {p.url}</div>)}</div>
          {ls.note && <div style={{ ...muted, marginTop: '6px' }}>{ls.note}</div>}</div>
      )}
    </>
  );
}
