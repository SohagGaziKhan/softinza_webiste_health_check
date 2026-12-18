function SoftinzaMark() {
  return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="var(--accent-blue)" />
      <path d="M7 12.5L10.5 16L17 8" stroke="#0B0E14" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const NAV_ITEMS = [
  { label: 'Dashboard', key: 'dashboard' },
  { label: 'Website Health', key: 'health' },
  { label: 'Settings', key: 'settings' },
];

export default function SoftinzaLayout({ active = 'health', enabledKeys, navItems, onNavigate, title, subtitle, statusText, githubUrl, developerName = 'SohagGaziKhan', children }) {
  const enabled = enabledKeys || [active];
  const items = navItems || NAV_ITEMS;
  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg)' }}>
      <aside style={{ width: '252px', flexShrink: 0, borderRight: '1px solid var(--border)', padding: '20px 16px', display: 'flex', flexDirection: 'column', position: 'sticky', top: 0, height: '100vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '0 8px', marginBottom: '28px' }}>
          <SoftinzaMark />
          <div>
            <div style={{ fontWeight: 800, fontSize: '15px', letterSpacing: '-0.01em' }}>Softinza</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Free SEO Tools</div>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {items.map((item) => {
            const isActive = item.key === active;
            const isEnabled = enabled.includes(item.key);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => isEnabled && onNavigate?.(item.key)}
                aria-current={isActive ? 'page' : undefined}
                style={{
                  width: '100%',
                  padding: '9px 10px',
                  borderRadius: '6px',
                  fontSize: '13.5px',
                  fontWeight: isActive ? 600 : 500,
                  color: isActive ? '#fff' : isEnabled ? 'var(--text-secondary)' : 'var(--text-muted)',
                  background: isActive ? 'var(--accent-black)' : 'transparent',
                  border: 'none',
                  cursor: isEnabled ? 'pointer' : 'default',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  textAlign: 'left',
                }}
              >
                <span>{item.label}</span>
                {item.badge && <span style={{ fontSize: '10px', color: isActive ? '#dbeafe' : 'var(--text-muted)' }}>{item.badge}</span>}
                {!isEnabled && !item.badge && <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>scan first</span>}
              </button>
            );
          })}
        </nav>

        <div style={{ marginTop: 'auto', padding: '10px', fontSize: '11px', color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: '16px', lineHeight: 1.6 }}>
          <div>Free tools by <strong>SoftInZa</strong></div>
          <div>Design &amp; development by <strong>{developerName}</strong></div>
          {githubUrl && <a href={githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-blue)', textDecoration: 'none' }}>GitHub ↗</a>}
        </div>
      </aside>

      <main style={{ flex: 1, minWidth: 0, padding: '28px 36px 60px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '28px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '24px', fontWeight: 700, margin: 0 }}>{title}</h1>
            {subtitle && <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: '6px 0 0', maxWidth: '520px' }}>{subtitle}</p>}
          </div>
          {statusText && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px',
              background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '20px',
              fontSize: '12.5px', color: 'var(--text-secondary)',
            }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--accent-green)' }} />
              {statusText}
            </div>
          )}
        </div>
        {children}
      </main>
    </div>
  );
}

export function StatCard({ label, value, color }) {
  return (
    <div style={{ flex: '1 1 140px', padding: '16px 18px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px' }}>
      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-data)', fontSize: '26px', fontWeight: 600, color: color || 'var(--text-primary)' }}>{value}</div>
    </div>
  );
}

export function Badge({ children, color }) {
  return (
    <span style={{
      display: 'inline-block', padding: '2px 9px', borderRadius: '20px', fontSize: '11.5px',
      fontWeight: 600, color, background: `${color}22`, fontFamily: 'var(--font-data)',
    }}>
      {children}
    </span>
  );
}
