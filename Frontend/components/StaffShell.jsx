'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useViewTransitionNavigate } from 'jks-engine/react';
import TransitionLink from './TransitionLink';
import StatusPill from './StatusPill';

const StaffCtx = createContext({
  search: '',
  setSearch: () => {},
  reviewerName: '',
  setReviewerName: () => {},
  queueCount: 0,
  setQueueCount: () => {},
});

export const useStaffContext = () => useContext(StaffCtx);

const REVIEWER_KEY = 'hd_staff_reviewer';

export default function StaffShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const go = useViewTransitionNavigate((h) => router.push(h));

  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const [reviewerName, setReviewerNameState] = useState('');
  const [queueCount, setQueueCount] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const searchInputRef = useRef(null);
  const gPressedAtRef = useRef(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REVIEWER_KEY);
      if (saved) setReviewerNameState(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setReviewerName = (val) => {
    setReviewerNameState(val);
    try {
      localStorage.setItem(REVIEWER_KEY, val);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (pathname === '/staff/login') return;
    const onKey = (e) => {
      const tag = e.target?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable;

      if (e.key === '?' && !isInput) {
        e.preventDefault();
        setHelpOpen((o) => !o);
        return;
      }
      if (e.key === 'Escape' && helpOpen) {
        setHelpOpen(false);
        return;
      }
      if (e.key === '/' && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (isInput) return;

      const now = Date.now();
      if (e.key.toLowerCase() === 'g') {
        gPressedAtRef.current = now;
        return;
      }
      if (now - gPressedAtRef.current < 900) {
        const k = e.key.toLowerCase();
        if (k === 'q') {
          gPressedAtRef.current = 0;
          go('/staff');
        } else if (k === 't') {
          gPressedAtRef.current = 0;
          go('/staff/tickets');
        } else if (k === 'i') {
          gPressedAtRef.current = 0;
          go('/staff/insights');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pathname, helpOpen, go]);

  if (pathname === '/staff/login') {
    return <>{children}</>;
  }

  const navItems = [
    { href: '/staff', label: 'Queue', short: 'Q', badge: queueCount },
    { href: '/staff/tickets', label: 'Tickets', short: 'T' },
    { href: '/staff/insights', label: 'Insights', short: 'I' },
    { href: '/knowledge', label: 'Library', short: 'L' },
  ];

  const signOut = async () => {
    await fetch('/api/staff/logout', { method: 'POST' });
    go('/staff/login');
  };

  return (
    <StaffCtx.Provider value={{ search, setSearch, reviewerName, setReviewerName, queueCount, setQueueCount }}>
      <div style={{ display: 'flex', minHeight: 'calc(100vh - 65px)' }}>
        <aside
          aria-label="Staff navigation"
          style={{
            width: collapsed ? 64 : 220,
            flexShrink: 0,
            borderRight: '1px solid var(--hairline)',
            background: 'var(--surface-1)',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            transition: 'width 200ms var(--ease-expo)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: collapsed ? 'center' : 'space-between', alignItems: 'center', marginBottom: 8 }}>
            {!collapsed && <span className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>STAFF CONSOLE</span>}
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 32, padding: '4px 8px', fontSize: 12 }}
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? '»' : '«'}
            </button>
          </div>

          {navItems.map((item) => {
            const active = item.href === '/staff' ? pathname === '/staff' : pathname.startsWith(item.href);
            return (
              <TransitionLink
                key={item.href}
                href={item.href}
                className="nav-link"
                data-active={active ? 'true' : 'false'}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: collapsed ? 'center' : 'space-between',
                  padding: '9px 10px',
                  background: active ? 'var(--surface-3)' : 'transparent',
                }}
              >
                <span>{collapsed ? item.short : item.label}</span>
                {!collapsed && typeof item.badge === 'number' && (
                  <span className="chip chip-info" style={{ padding: '1px 7px', fontSize: 11 }}>
                    {item.badge}
                  </span>
                )}
              </TransitionLink>
            );
          })}

          <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 36, fontSize: 12, padding: '6px 10px' }}
              onClick={() => setHelpOpen(true)}
            >
              {collapsed ? '?' : 'Shortcuts (?)'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: 36, fontSize: 12, padding: '6px 10px' }}
              onClick={signOut}
            >
              {collapsed ? 'Out' : 'Sign out'}
            </button>
          </div>
        </aside>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              borderBottom: '1px solid var(--hairline)',
              padding: '12px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              background: 'rgba(13, 17, 26, 0.7)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 260px', maxWidth: 420 }}>
              <input
                ref={searchInputRef}
                type="search"
                className="input"
                style={{ minHeight: 38, padding: '6px 12px' }}
                placeholder="Search tickets (press /)"
                aria-label="Search tickets"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label htmlFor="staff-reviewer-top" className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>
                REVIEWER
              </label>
              <input
                id="staff-reviewer-top"
                className="input"
                style={{ width: 170, minHeight: 36, padding: '6px 10px', fontSize: 13 }}
                placeholder="Your name"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
              />
              <StatusPill />
            </div>
          </div>

          <div style={{ flex: 1, padding: 24 }}>{children}</div>
        </div>
      </div>

      {helpOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setHelpOpen(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Keyboard shortcuts"
            className="card card-lg"
            style={{
              position: 'fixed',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              zIndex: 95,
              width: 'min(440px, 92vw)',
              background: 'var(--surface-1)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ fontSize: 17, fontWeight: 500, margin: 0 }}>Keyboard shortcuts</h2>
              <button type="button" className="btn btn-ghost" style={{ minHeight: 32, padding: '4px 10px' }} onClick={() => setHelpOpen(false)}>
                Close
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, fontSize: 13 }}>
              <span>Move down / up in queue</span><span className="kbd-chip">J / K</span>
              <span>Open selected ticket</span><span className="kbd-chip">Enter</span>
              <span>Approve / Edit & approve / Reject</span><span className="kbd-chip">A / E / R</span>
              <span>Focus search</span><span className="kbd-chip">/</span>
              <span>Go to Queue / Tickets / Insights</span><span className="kbd-chip">g then q / t / i</span>
              <span>Toggle this sheet</span><span className="kbd-chip">?</span>
            </div>
          </div>
        </>
      )}
    </StaffCtx.Provider>
  );
}
