'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useViewTransitionNavigate } from 'jks-engine/react';
import { useStaffContext } from './StaffShell';

const STATUS_FILTERS = [
  'ALL',
  'RECEIVED',
  'PROCESSING',
  'AWAITING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'EMAILED',
  'EMAIL_VERIFIED',
  'FAILED',
];

function statusTone(st) {
  if (st === 'APPROVED' || st === 'EMAIL_VERIFIED') return 'chip-ok';
  if (st === 'AWAITING_APPROVAL') return 'chip-warn';
  if (st === 'REJECTED' || st === 'FAILED') return 'chip-danger';
  return 'chip-info';
}

function formatDuration(createdAt, decidedAt) {
  if (!createdAt || !decidedAt) return '—';
  const sec = Math.max(0, Math.round((new Date(decidedAt).getTime() - new Date(createdAt).getTime()) / 1000));
  if (!Number.isFinite(sec)) return '—';
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem ? `${mins}m ${rem}s` : `${mins}m`;
}

export default function StaffTickets() {
  const router = useRouter();
  const go = useViewTransitionNavigate((h) => router.push(h));
  const { search } = useStaffContext();

  const [tickets, setTickets] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/staff/tickets?limit=100', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || `Tickets error (${res.status})`);
        setTickets([]);
      } else {
        setTickets(Array.isArray(data) ? data : []);
        setError('');
      }
    } catch {
      setError('Unable to reach /api/staff/tickets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...tickets]
      .filter((t) => (statusFilter === 'ALL' ? true : t.status === statusFilter))
      .filter((t) =>
        !q
          ? true
          : t.ticket_id?.toLowerCase().includes(q) ||
            t.student_name?.toLowerCase().includes(q) ||
            t.question?.toLowerCase().includes(q)
      )
      .sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));
  }, [tickets, statusFilter, search]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 24, margin: 0 }}>
          All Tickets
        </h1>
        <button type="button" className="btn btn-ghost" onClick={fetchTickets}>
          Refresh
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Filter by status">
        {STATUS_FILTERS.map((st) => (
          <button
            key={st}
            type="button"
            className={`chip ${statusFilter === st ? 'chip-info' : ''}`}
            style={{ cursor: 'pointer' }}
            onClick={() => setStatusFilter(st)}
            aria-pressed={statusFilter === st}
          >
            {st}
          </button>
        ))}
      </div>

      {loading && (
        <div className="card" aria-busy="true">
          <div className="skeleton" style={{ height: 18, width: '60%', marginBottom: 10 }} />
          <div className="skeleton" style={{ height: 18, width: '80%' }} />
        </div>
      )}

      {!loading && error && (
        <div className="card" style={{ borderColor: 'var(--danger-border)' }}>
          <span className="chip chip-danger" style={{ marginBottom: 8 }}>Error</span>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-muted)' }}>{error}</p>
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="card">
          <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-muted)' }}>No tickets match the current filters.</p>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--hairline)', textAlign: 'left', color: 'var(--fg-muted)' }}>
                <th style={{ padding: '12px 14px' }}>Ticket</th>
                <th style={{ padding: '12px 14px' }}>Student</th>
                <th style={{ padding: '12px 14px' }}>Status</th>
                <th style={{ padding: '12px 14px' }}>Reasons</th>
                <th style={{ padding: '12px 14px' }}>Decision</th>
                <th style={{ padding: '12px 14px' }}>Decided by</th>
                <th style={{ padding: '12px 14px' }}>Time</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr
                  key={t.ticket_id}
                  tabIndex={0}
                  onClick={() => go(`/staff/review/${encodeURIComponent(t.ticket_id)}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') go(`/staff/review/${encodeURIComponent(t.ticket_id)}`);
                  }}
                  style={{ borderBottom: '1px solid var(--hairline)', cursor: 'pointer' }}
                >
                  <td className="mono" style={{ padding: '12px 14px', color: 'var(--accent)' }}>{t.ticket_id}</td>
                  <td style={{ padding: '12px 14px' }}>{t.student_name}</td>
                  <td style={{ padding: '12px 14px' }}>
                    <span className={`chip ${statusTone(t.status)}`}>{t.status}</span>
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {(t.escalation_reasons || []).map((r) => (
                        <span key={r} className="chip" style={{ fontSize: 11 }}>{r}</span>
                      ))}
                    </div>
                  </td>
                  <td className="mono" style={{ padding: '12px 14px' }}>{t.decision || '—'}</td>
                  <td style={{ padding: '12px 14px' }}>{t.decided_by || '—'}</td>
                  <td className="mono" style={{ padding: '12px 14px' }}>{formatDuration(t.created_at, t.decided_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
