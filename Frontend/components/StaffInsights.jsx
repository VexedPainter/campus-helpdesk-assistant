'use client';
import { useEffect, useRef, useState } from 'react';

function formatHumanSeconds(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '—';
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem ? `${m}m ${rem}s` : `${m}m`;
}

function statusBarColor(key) {
  if (key === 'APPROVED' || key === 'EMAIL_VERIFIED') return 'var(--ok-fg)';
  if (key === 'AWAITING_APPROVAL') return 'var(--warn-fg)';
  if (key === 'REJECTED' || key === 'FAILED') return 'var(--danger-fg)';
  return 'var(--info-fg)';
}

function BarChart({ title, dataMap, isStatus = false, hue = 'var(--accent)' }) {
  const entries = Object.entries(dataMap || {});
  const max = Math.max(1, ...entries.map(([, v]) => Number(v) || 0));
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (list) => {
        if (list.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={ref} className="card card-lg" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2 style={{ fontSize: 16, fontWeight: 500, margin: 0 }}>{title}</h2>
      {entries.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--fg-muted)' }}>No data recorded yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {entries.map(([label, val]) => {
            const count = Number(val) || 0;
            const pct = (count / max) * 100;
            const fill = isStatus ? statusBarColor(label) : hue;
            return (
              <div
                key={label}
                tabIndex={0}
                title={`${label}: ${count}`}
                style={{ display: 'flex', flexDirection: 'column', gap: 5 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span className="mono">{label}</span>
                  <span className="mono tabular" style={{ color: 'var(--fg-muted)' }}>{count}</span>
                </div>
                <div style={{ height: 8, borderRadius: 6, background: 'var(--surface-3)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: visible ? `${pct}%` : '0%',
                      height: '100%',
                      background: fill,
                      borderRadius: 6,
                      transition: 'width 600ms var(--ease-expo)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function StaffInsights() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/staff/stats', { cache: 'no-store' });
        const data = await res.json();
        if (!cancelled) {
          if (!res.ok) setError(data?.error || `Stats error (${res.status})`);
          else setStats(data);
        }
      } catch {
        if (!cancelled) setError('Unable to reach /api/staff/stats.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="card card-lg" aria-busy="true">
        <div className="skeleton" style={{ height: 20, width: '40%', marginBottom: 12 }} />
        <div className="skeleton" style={{ height: 120, width: '100%' }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="card card-lg" style={{ borderColor: 'var(--danger-border)' }}>
        <span className="chip chip-danger" style={{ marginBottom: 8 }}>Error</span>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-muted)' }}>{error}</p>
      </div>
    );
  }

  const total = stats?.total_enquiries ?? 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 24, margin: 0 }}>
        Insights
      </h1>

      {total === 0 ? (
        <div className="card card-lg">
          <span className="chip" style={{ marginBottom: 10 }}>No enquiries yet</span>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-muted)' }}>
            Submit an enquiry from /ask to populate status, escalation, and category distributions.
          </p>
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
            <div className="card">
              <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)', marginBottom: 6 }}>TOTAL ENQUIRIES</div>
              <div className="mono tabular" style={{ fontSize: 32, fontWeight: 500 }}>{total}</div>
            </div>
            <div className="card">
              <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)', marginBottom: 6 }}>AVG TIME TO APPROVAL</div>
              <div className="mono tabular" style={{ fontSize: 32, fontWeight: 500 }}>
                {formatHumanSeconds(stats?.average_time_to_approval_seconds)}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
            <BarChart title="By Status" dataMap={stats?.by_status} isStatus />
            <BarChart title="By Escalation Reason" dataMap={stats?.by_escalation_reason} hue="var(--warn-fg)" />
            <BarChart title="By Category" dataMap={stats?.by_category} hue="var(--accent)" />
          </div>
        </>
      )}
    </div>
  );
}
