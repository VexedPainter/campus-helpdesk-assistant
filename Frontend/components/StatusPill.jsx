'use client';
import { useEffect, useRef, useState } from 'react';

export default function StatusPill() {
  const [online, setOnline] = useState(null);
  const timerRef = useRef(null);
  const backoffRef = useRef(15000);

  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        const data = await res.json();
        if (!cancelled) {
          const isOnline = Boolean(data?.online);
          setOnline(isOnline);
          backoffRef.current = isOnline ? 20000 : Math.min(backoffRef.current * 1.5, 60000);
        }
      } catch {
        if (!cancelled) {
          setOnline(false);
          backoffRef.current = Math.min(backoffRef.current * 1.5, 60000);
        }
      }
      if (!cancelled) {
        timerRef.current = setTimeout(poll, backoffRef.current);
      }
    };

    const onVisibility = () => {
      if (!document.hidden) {
        clearTimeout(timerRef.current);
        backoffRef.current = 15000;
        poll();
      }
    };

    poll();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      clearTimeout(timerRef.current);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  if (online === null) {
    return (
      <span className="chip" aria-live="polite">
        Checking agents
      </span>
    );
  }

  return (
    <span className={`chip ${online ? 'chip-ok' : 'chip-danger'}`} aria-live="polite">
      <span
        aria-hidden="true"
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: 'currentColor',
        }}
      />
      {online ? 'Agents online' : 'Offline'}
    </span>
  );
}
