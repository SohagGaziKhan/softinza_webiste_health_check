import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useT } from '../lib/i18n';
import { LangToggle } from '../components/Panels';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8010';
const box = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '16px 18px', marginBottom: '14px' };
const input = { padding: '9px 11px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-primary)', fontSize: '13.5px', borderRadius: '8px' };
const btn = { padding: '9px 16px', background: 'var(--accent-black)', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' };
const muted = { color: 'var(--text-muted)', fontSize: '12px' };
const mono = { fontFamily: 'var(--font-data)', fontSize: '12px', wordBreak: 'break-all' };
const scoreColor = (s) => (s >= 90 ? 'var(--accent-green)' : s >= 70 ? 'var(--accent-amber)' : 'var(--accent-red)');

function Card({ label, value }) {
  return <div style={{ ...box, flex: '1 1 150px', marginBottom: 0 }}><div style={muted}>{label}</div><div style={{ fontFamily: 'var(--font-data)', fontSize: '26px', fontWeight: 600 }}>{value ?? '—'}</div></div>;
}

export default function Admin() {
  const { lang } = useT();
  const bn = lang === 'bn';
  const [token, setToken] = useState(''); const [sum, setSum] = useState(null); const [leads, setLeads] = useState([]); const [err, setErr] = useState(null); const [loading, setLoading] = useState(false);
  useEffect(() => { try { const t = sessionStorage.getItem('softinza_admin_token'); if (t) { setToken(t); load(t); } } catch (e) { /* ignore */ } }, []); // eslint-disable-line

  async function load(tk = token) {
    setLoading(true); setErr(null);
    try {
      const h = { 'x-stats-token': tk };
      const a = await fetch(`${API_BASE}/api/admin/summary`, { headers: h }); const aj = await a.json();
      if (!a.ok) throw new Error(aj.error || `Error ${a.status}`);
      const b = await fetch(`${API_BASE}/api/admin/leads`, { headers: h }).then((x) => x.json());
      setSum(aj); setLeads(b.leads || []);
      try { sessionStorage.setItem('softinza_admin_token', tk); } catch (e) { /* ignore */ }
    } catch (e) { setErr(e.message); setSum(null); } finally { setLoading(false); }
  }
  function csv() {
    const esc = (v) => { const t = String(v ?? ''); const safe = /^[=+\-@]/.test(t) ? `'${t}` : t; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
    const rows = [['date', 'email', 'name', 'phone', 'website', 'score', 'source'], ...leads.map((l) => [l.createdAt, l.email, l.name, l.phone, l.target, l.overallScore, l.source])];
    const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'leads.csv'; a.click();
  }
  const max = sum ? Math.max(1, ...sum.last7days.map((d) => d.scans)) : 1;

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '28px 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
        <h1 style={{ margin: 0, fontSize: '22px' }}>{bn ? 'অ্যাডমিন ড্যাশবোর্ড' : 'Admin dashboard'}</h1>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}><LangToggle /><Link href="/" style={{ color: 'var(--accent-blue)', fontSize: '13px' }}>← {bn ? 'টুলে ফিরুন' : 'Back to tool'}</Link></div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); load(); }} style={{ ...box, display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input style={{ ...input, flex: '1 1 260px' }} type="password" placeholder="STATS_TOKEN" value={token} onChange={(e) => setToken(e.target.value)} />
        <button style={btn} disabled={loading}>{loading ? '…' : bn ? 'দেখুন' : 'Open'}</button>
        <span style={muted}>{bn ? 'backend/.env-এর STATS_TOKEN-এর মান দিন।' : 'Use the STATS_TOKEN value from backend/.env.'}</span>
      </form>
      {err && <div style={{ ...box, borderColor: 'var(--accent-red)', color: 'var(--accent-red)', fontSize: '13.5px' }}>{err}</div>}
      {sum && (<>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <Card label={bn ? 'মোট পরীক্ষা' : 'Total scans'} value={sum.totals.scans} />
          <Card label={bn ? 'গড় স্কোর' : 'Average score'} value={sum.averageScore} />
          <Card label="Leads" value={sum.totals.leads} />
          <Card label={bn ? 'চালু নজরদারি' : 'Active monitors'} value={`${sum.totals.confirmedMonitors}/${sum.totals.monitors}`} />
          <Card label={bn ? 'সংরক্ষণ' : 'Storage'} value={sum.backend === 'mongodb' ? 'MongoDB' : 'Files'} />
        </div>
        <div style={box}>
          <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '10px' }}>{bn ? 'গত ৭ দিনের পরীক্ষা' : 'Scans in the last 7 days'}</div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', height: '110px' }}>
            {sum.last7days.map((d) => <div key={d.date} style={{ flex: 1, textAlign: 'center' }}><div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{d.scans}</div><div style={{ height: `${Math.max(3, (d.scans / max) * 80)}px`, background: 'var(--accent-blue)', borderRadius: '4px 4px 0 0' }} /><div style={{ ...muted, fontSize: '10px' }}>{d.date.slice(5)}</div></div>)}
          </div>
          <div style={{ ...muted, marginTop: '8px' }}>{sum.note}</div>
        </div>
        <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
          <div style={{ ...box, flex: '1 1 300px' }}><div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '8px' }}>{bn ? 'ক্যাটাগরির গড় স্কোর' : 'Average score by category'}</div>
            {Object.entries(sum.categoryAverages).map(([c, v]) => <div key={c} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}><span>{c}</span><b style={{ color: scoreColor(v) }}>{v}</b></div>)}</div>
          <div style={{ ...box, flex: '1 1 300px' }}><div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '8px' }}>{bn ? 'সবচেয়ে বেশি পরীক্ষা হওয়া সাইট' : 'Most scanned sites'}</div>
            {sum.topSites.map((s) => <div key={s.host} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}><span style={mono}>{s.host}</span><span>{s.scans}×</span></div>)}</div>
        </div>
        <div style={box}><div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '8px' }}>{bn ? 'সবচেয়ে কম স্কোরের সাইট (সাহায্যের সম্ভাব্য গ্রাহক)' : 'Lowest-scoring sites (possible customers)'}</div>
          {sum.lowestScoring.map((s, i) => <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}><span style={mono}>{s.target}</span><b style={{ color: scoreColor(s.overallScore) }}>{s.overallScore}</b></div>)}</div>
        <div style={box}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}><div style={{ fontWeight: 700, fontSize: '14px' }}>Leads ({leads.length})</div>{leads.length > 0 && <button style={{ ...btn, background: 'transparent', color: 'var(--text-secondary)', border: '1px solid var(--border)' }} onClick={csv}>⬇ CSV</button>}</div>
          {leads.length === 0 && <div style={muted}>{bn ? 'এখনো কোনো lead নেই। backend/.env-এ LEAD_GATE=true দিলে রিপোর্ট নামানোর আগে ইমেইল চাইবে।' : 'No leads yet. Set LEAD_GATE=true in backend/.env to ask for an email before report downloads.'}</div>}
          <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', fontSize: '12.5px', borderCollapse: 'collapse' }}><tbody>{leads.slice(0, 50).map((l) => <tr key={l.id} style={{ borderTop: '1px solid var(--border)' }}><td style={{ padding: '5px 8px 5px 0' }}>{String(l.createdAt).slice(0, 10)}</td><td>{l.email}</td><td>{l.name}</td><td>{l.phone}</td><td style={mono}>{l.target}</td><td><b>{l.overallScore ?? '—'}</b></td></tr>)}</tbody></table></div>
          <div style={{ ...muted, marginTop: '8px' }}>{bn ? 'এগুলো ব্যক্তিগত তথ্য। গোপন রাখুন, আর কেউ চাইলে মুছে দিন।' : 'This is personal data. Keep it private and delete it on request.'}</div>
        </div>
      </>)}
    </div>
  );
}
