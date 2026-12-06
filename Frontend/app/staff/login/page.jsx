'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function StaffLoginPage() {
  const router = useRouter();
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Authentication failed.');
        setShakeKey((k) => k + 1);
        setLoading(false);
        return;
      }
      router.push('/staff');
      router.refresh();
    } catch {
      setError('Network error while signing in.');
      setShakeKey((k) => k + 1);
      setLoading(false);
    }
  };

  return (
    <section className="container" style={{ padding: '96px 24px', maxWidth: 440 }}>
      <div
        key={shakeKey}
        className={`card card-lg ${error ? 'shake-error' : ''}`}
        style={{ background: 'rgba(18, 24, 38, 0.85)', backdropFilter: 'blur(16px)' }}
      >
        <span className="chip chip-info" style={{ marginBottom: 14 }}>STAFF CONSOLE</span>
        <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 24, margin: '0 0 8px' }}>
          Staff sign in
        </h1>
        <p style={{ color: 'var(--fg-muted)', fontSize: 14, margin: '0 0 22px' }}>
          Enter the staff passcode to access the approval queue and ticket console.
        </p>

        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="field">
            <label htmlFor="staff-passcode" className="field-label">Passcode</label>
            <input
              id="staff-passcode"
              type="password"
              className={`input ${error ? 'input-error' : ''}`}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              required
              autoComplete="current-password"
            />
            {error && <span className="field-error" role="alert">{error}</span>}
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Verifying...' : 'Sign in'}
          </button>
        </form>
      </div>
    </section>
  );
}
