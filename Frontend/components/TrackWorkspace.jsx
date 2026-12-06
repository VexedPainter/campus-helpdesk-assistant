'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Fx, useViewTransitionNavigate } from 'jks-engine/react';
import PipelineRail from './PipelineRail';

export default function TrackWorkspace({ initialTicket = '' }) {
  const router = useRouter();
  const go = useViewTransitionNavigate((href) => router.push(href));
  const [lookup, setLookup] = useState(initialTicket);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(initialTicket));
  const [error, setError] = useState('');
  const timerRef = useRef(null);

  useEffect(() => {
    if (!initialTicket) {
      setLoading(false);
      setData(null);
      setError('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');

    const poll = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch(`/api/track/${encodeURIComponent(initialTicket)}`, { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok) {
          if (!cancelled) {
            setError(json?.error || `Ticket lookup failed (${res.status}).`);
            setData(null);
            setLoading(false);
          }
          return;
        }
        if (!cancelled) {
          setData(json);
          setError('');
          setLoading(false);
          if (!['EMAIL_VERIFIED', 'REJECTED', 'FAILED'].includes(json?.status)) {
            timerRef.current = setTimeout(poll, 4000);
          }
        }
      } catch {
        if (!cancelled) {
          setError('Unable to reach tracking service.');
          setLoading(false);
        }
      }
    };

    const onVis = () => {
      if (!document.hidden && initialTicket) {
        clearTimeout(timerRef.current);
        poll();
      }
    };

    poll();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      clearTimeout(timerRef.current);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [initialTicket]);

  const onLookup = (e) => {
    e.preventDefault();
    const cleaned = lookup.trim();
    if (!cleaned) return;
    go(`/track/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="container" style={{ padding: '48px 24px 80px', maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 24 }}>
      <header>
        <span className="chip chip-info" style={{ marginBottom: 12 }}>TICKET STATUS</span>
        <Fx as="h1" fx="blurText" style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(1.8rem, 4vw, 2.5rem)', letterSpacing: '-0.02em', margin: '0 0 8px' }}>
          Track your enquiry
        </Fx>
        <p style={{ color: 'var(--fg-muted)', margin: 0, fontSize: 14 }}>
          Enter a ticket id to check pipeline progress. Drafts and evidence remain private to staff review.
        </p>
      </header>

      <form onSubmit={onLookup} className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <label htmlFor="track-lookup" className="skip-link">Ticket ID</label>
        <input
          id="track-lookup"
          className="input mono"
          style={{ flex: 1, minWidth: 220 }}
          placeholder="e.g. TKT-20261206-0001"
          value={lookup}
          onChange={(e) => setLookup(e.target.value)}
        />
        <button type="submit" className="btn btn-primary">Look up</button>
      </form>

      {loading && (
        <div className="card card-lg" aria-busy="true">
          <div className="skeleton" style={{ height: 18, width: '40%', marginBottom: 14 }} />
          <div className="skeleton" style={{ height: 16, width: '75%', marginBottom: 10 }} />
          <div className="skeleton" style={{ height: 16, width: '60%' }} />
        </div>
      )}

      {!loading && error && (
        <div className="card card-lg" style={{ borderColor: 'var(--danger-border)' }}>
          <span className="chip chip-danger" style={{ marginBottom: 10 }}>Not available</span>
          <p style={{ margin: 0, color: 'var(--fg-muted)', fontSize: 14 }}>{error}</p>
        </div>
      )}

      {!loading && !error && data && <PipelineRail data={data} showTimestamps />}
    </div>
  );
}
