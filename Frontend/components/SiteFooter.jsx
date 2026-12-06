import StatusPill from './StatusPill';
import TransitionLink from './TransitionLink';

export default function SiteFooter({ institution, personName, personEducation }) {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ color: 'var(--fg)', fontWeight: 500 }}>
            Demo institution (fictional) — {institution}
          </span>
          <span>
            Built by {personName} · {personEducation}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <TransitionLink href="/kit" className="nav-link" style={{ padding: '4px 8px' }}>
            UI Kit
          </TransitionLink>
          <StatusPill />
        </div>
      </div>
    </footer>
  );
}
