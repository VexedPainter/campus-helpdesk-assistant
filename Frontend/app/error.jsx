'use client';
import TransitionLink from '@/components/TransitionLink';

export default function GlobalError({ error, reset }) {
  return (
    <section className="container" style={{ padding: '96px 24px', maxWidth: 640 }}>
      <span className="chip chip-danger">Error</span>
      <h1 style={{ fontSize: 'var(--text-h1, 2.25rem)', fontWeight: 500, margin: '16px 0 12px', letterSpacing: '-0.02em' }}>
        Something went wrong
      </h1>
      <p style={{ color: 'var(--fg-muted)', margin: '0 0 28px' }}>
        {error?.message || 'An unexpected error occurred while rendering this view.'}
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-primary" onClick={() => reset?.()}>
          Try again
        </button>
        <TransitionLink href="/" className="btn btn-ghost">
          Return to overview
        </TransitionLink>
      </div>
    </section>
  );
}
