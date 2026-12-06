'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import TransitionLink from './TransitionLink';

const NAV_ITEMS = [
  { href: '/', label: 'Overview' },
  { href: '/ask', label: 'Ask' },
  { href: '/track', label: 'Track' },
  { href: '/knowledge', label: 'Knowledge' },
  { href: '/staff', label: 'Staff' },
  { href: '/kit', label: 'Kit' },
];

export default function SiteNav({ projectName }) {
  const pathname = usePathname();
  const navRef = useRef(null);
  const progressRef = useRef(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, opacity: 0 });
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isActive = (href) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  useEffect(() => {
    const updateIndicator = () => {
      const container = navRef.current;
      if (!container) return;
      const activeEl = container.querySelector('[data-active="true"]');
      if (!activeEl) {
        setIndicator((s) => ({ ...s, opacity: 0 }));
        return;
      }
      setIndicator({
        left: activeEl.offsetLeft,
        width: activeEl.offsetWidth,
        opacity: 1,
      });
    };
    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => {
      if (!progressRef.current) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progressRef.current.style.transform = `scaleX(${ratio})`;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  return (
    <header className="site-header">
      <div className="container nav-inner">
        <TransitionLink href="/" className="brand-link" data-cursor="Home">
          <span className="brand-mark" aria-hidden="true">GIT</span>
          <span>{projectName}</span>
        </TransitionLink>

        <nav ref={navRef} className="nav-links" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <TransitionLink
                key={item.href}
                href={item.href}
                className="nav-link"
                data-active={active ? 'true' : 'false'}
                data-cursor={item.label}
              >
                {item.label}
              </TransitionLink>
            );
          })}
          <span
            className="nav-indicator"
            aria-hidden="true"
            style={{
              transform: `translateX(${indicator.left}px)`,
              width: indicator.width,
              opacity: indicator.opacity,
            }}
          />
        </nav>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-expanded={drawerOpen}
          aria-controls="mobile-nav-drawer"
          onClick={() => setDrawerOpen(true)}
        >
          Menu
        </button>
      </div>

      <div ref={progressRef} className="nav-progress" aria-hidden="true" />

      {drawerOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <div
            id="mobile-nav-drawer"
            className="drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            data-fx="gesture.drawer"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
                NAVIGATION
              </span>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 36, padding: '6px 12px' }}
                onClick={() => setDrawerOpen(false)}
              >
                Close
              </button>
            </div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: 6 }} aria-label="Mobile links">
              {NAV_ITEMS.map((item) => (
                <TransitionLink
                  key={item.href}
                  href={item.href}
                  className="nav-link"
                  data-active={isActive(item.href) ? 'true' : 'false'}
                  onClick={() => setDrawerOpen(false)}
                >
                  {item.label}
                </TransitionLink>
              ))}
            </nav>
          </div>
        </>
      )}
    </header>
  );
}
