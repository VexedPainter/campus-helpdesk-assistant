import TransitionLink from '@/components/TransitionLink';

export default function NotFound() {
  return (
    <section className="container" style={{ padding: '96px 24px', maxWidth: 640 }}>
      <span className="chip chip-warn">404</span>
      <h1 style={{ fontSize: 'var(--text-h1, 2.25rem)', fontWeight: 500, margin: '16px 0 12px', letterSpacing: '-0.02em' }}>
        Page not found
      </h1>
      <p style={{ color: 'var(--fg-muted)', margin: '0 0 28px' }}>
        The requested route does not exist in this helpdesk workspace.
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <TransitionLink href="/" className="btn btn-primary">
          Return to overview
        </TransitionLink>
        <TransitionLink href="/ask" className="btn btn-ghost">
          Ask a question
        </TransitionLink>
      </div>
    </section>
  );
}
