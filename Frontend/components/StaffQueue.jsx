'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useViewTransitionNavigate } from 'jks-engine/react';
import TransitionLink from './TransitionLink';
import { useStaffContext } from './StaffShell';
import { formatRelativeAge, getEscalationMeta } from '@/lib/escalations';

export default function StaffQueue() {
  const router = useRouter();
  const go = useViewTransitionNavigate((h) => router.push(h));
  const { search, setQueueCount } = useStaffContext();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [newIds, setNewIds] = useState(new Set());
  const seenIdsRef = useRef(new Set());

  const fetchQueue = useCallback(async () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const res = await fetch('/api/staff/queue', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || `Queue error (${res.status})`);
        setLoading(false);
        return;
      }
      const list = Array.isArray(data) ? data : [];
      const fresh = new Set();
      if (seenIdsRef.current.size > 0) {
        for (const item of list) {
          if (!seenIdsRef.current.has(item.ticket_id)) {
            fresh.add(item.ticket_id);
          }
        }
      }
      for (const item of list) seenIdsRef.current.add(item.ticket_id);
      if (fresh.size > 0) {
        setNewIds(fresh);
        setTimeout(() => setNewIds(new Set()), 2500);
      }
      setItems(list);
      setQueueCount(list.length);
      setError('');
    } catch {
      setError('Unable to reach /api/staff/queue.');
    } finally {
      setLoading(false);
    }
  }, [setQueueCount]);

  useEffect(() => {
    fetchQueue();
    const timer = setInterval(fetchQueue, 5000);
    const onVis = () => {
      if (!document.hidden) fetchQueue();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [fetchQueue]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.ticket_id?.toLowerCase().includes(q) ||
        it.student_name?.toLowerCase().includes(q) ||
        it.question?.toLowerCase().includes(q)
    );
  }, [items, search]);

  useEffect(() => {
    if (selectedIndex >= filtered.length) {
      setSelectedIndex(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, selectedIndex]);

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (filtered.length === 0) return;

      if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter') {
        const target = filtered[selectedIndex];
        if (target?.ticket_id) {
          e.preventDefault();
          go(`/staff/review/${encodeURIComponent(target.ticket_id)}`);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filtered, selectedIndex, go]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 24, margin: '0 0 4px' }}>
            Approval Queue
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--fg-muted)' }}>
            Polling every 5s. Use <span className="kbd-chip">J</span> / <span className="kbd-chip">K</span> and <span className="kbd-chip">Enter</span> to review.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={fetchQueue}>
          Refresh
        </button>
      </div>

      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="card">
              <div className="skeleton" style={{ height: 14, width: '30%', marginBottom: 10 }} />
              <div className="skeleton" style={{ height: 18, width: '75%' }} />
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="card" style={{ borderColor: 'var(--danger-border)' }}>
          <span className="chip chip-danger" style={{ marginBottom: 8 }}>Error</span>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-muted)' }}>{error}</p>
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="card card-lg">
          <span className="chip chip-ok" style={{ marginBottom: 10 }}>Queue clear</span>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-muted)' }}>
            No enquiries are currently awaiting staff approval.
          </p>
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map((item, idx) => {
            const selected = idx === selectedIndex;
            const isNew = newIds.has(item.ticket_id);
            const confPct = typeof item.confidence === 'number' ? Math.round(item.confidence * 100) : null;

            return (
              <article
                key={item.ticket_id}
                className="card"
                onClick={() => setSelectedIndex(idx)}
                style={{
                  borderColor: selected ? 'var(--accent)' : isNew ? 'var(--info-border)' : 'var(--hairline)',
                  background: isNew ? 'rgba(125, 211, 252, 0.06)' : 'var(--surface-2)',
                  viewTransitionName: `ticket-${item.ticket_id}`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className="chip chip-info">{item.ticket_id}</span>
                      <span style={{ fontSize: 13, fontWeight: 500 }}>{item.student_name}</span>
                      {item.category && <span className="chip">{item.category}</span>}
                      <span className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>
                        {formatRelativeAge(item.created_at)}
                      </span>
                    </div>

                    <p
                      style={{
                        margin: 0,
                        fontSize: 14,
                        color: 'var(--fg)',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {item.question}
                    </p>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      {(item.escalation_reasons || []).map((reason) => {
                        const meta = getEscalationMeta(reason);
                        return (
                          <span key={reason} className={`chip ${meta.tone}`} title={meta.explanation}>
                            {meta.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10, minWidth: 160 }}>
                    {confPct !== null && (
                      <div style={{ width: 140 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--fg-muted)', marginBottom: 4 }}>
                          <span>Confidence</span>
                          <span className="mono">{confPct}%</span>
                        </div>
                        <div style={{ height: 4, borderRadius: 4, background: 'var(--surface-3)', overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(100, Math.max(0, confPct))}%`, height: '100%', background: 'var(--accent)' }} />
                        </div>
                      </div>
                    )}

                    <TransitionLink
                      href={`/staff/review/${encodeURIComponent(item.ticket_id)}`}
                      className="btn btn-primary"
                      style={{ minHeight: 38, padding: '6px 14px' }}
                    >
                      Review
                    </TransitionLink>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
