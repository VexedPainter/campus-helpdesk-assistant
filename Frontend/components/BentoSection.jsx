'use client';
import { useState } from 'react';
import { Fx } from 'jks-engine/react';

export default function BentoSection({
  citeAr,
  valAttA,
  ruleCitations,
  ruleApproval,
  ruleEmail,
  demoInjection,
  a2aCard,
  a2aSkill,
  stackItems,
  evalScore,
}) {
  const [decision, setDecision] = useState('approve');
  const [citeOpen, setCiteOpen] = useState(false);
  const [stackPaused, setStackPaused] = useState(false);

  const handleSpot = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  };

  return (
    <section className="container" style={{ padding: '40px 24px 80px' }}>
      <Fx as="div" fx="scrollfx.reveal" style={{ marginBottom: 28 }}>
        <span className="chip chip-info" style={{ marginBottom: 12 }}>ARCHITECTURE</span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(1.7rem, 3.5vw, 2.4rem)', letterSpacing: '-0.02em', margin: 0 }}>
          What is inside
        </h2>
      </Fx>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
        {/* 1. Grounded citations */}
        <Fx as="article" fx="tilt.card" className="card card-spotlight" onMouseMove={handleSpot}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ fontSize: 16, fontWeight: 500, margin: 0 }}>Grounded citations</h3>
            <button
              type="button"
              className="chip chip-info chip-lift"
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setCiteOpen(true)}
              onMouseLeave={() => setCiteOpen(false)}
              onClick={() => setCiteOpen((v) => !v)}
              aria-expanded={citeOpen}
            >
              {citeAr}
            </button>
          </div>
          <p style={{ fontSize: 14, color: 'var(--fg-muted)', margin: 0 }}>{ruleCitations}</p>
          {citeOpen && (
            <div className="card" style={{ marginTop: 12, padding: 10, background: 'var(--surface-1)', borderColor: 'var(--info-border)' }}>
              <span className="mono" style={{ fontSize: 12, color: 'var(--info-fg)' }}>
                {citeAr} → {valAttA}
              </span>
            </div>
          )}
        </Fx>

        {/* 2. Human in the loop */}
        <Fx as="article" fx="tilt.card" className="card card-spotlight" onMouseMove={handleSpot}>
          <h3 style={{ fontSize: 16, fontWeight: 500, margin: '0 0 8px' }}>Human in the loop</h3>
          <p style={{ fontSize: 14, color: 'var(--fg-muted)', margin: '0 0 14px' }}>{ruleApproval}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {['approve', 'edit', 'reject'].map((opt) => (
              <button
                key={opt}
                type="button"
                className={`chip chip-lift ${decision === opt ? (opt === 'reject' ? 'chip-danger' : opt === 'edit' ? 'chip-warn' : 'chip-ok') : ''}`}
                style={{ cursor: 'pointer' }}
                onClick={() => setDecision(opt)}
                aria-pressed={decision === opt}
              >
                {opt}
              </button>
            ))}
          </div>
        </Fx>

        {/* 3. Prompt-injection resistant */}
        <Fx as="article" fx="tilt.card" className="card card-spotlight" onMouseMove={handleSpot}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h3 style={{ fontSize: 16, fontWeight: 500, margin: 0 }}>Prompt-injection resistant</h3>
            <span className="chip chip-warn">Escalated</span>
          </div>
          <div className="card" style={{ padding: 10, background: 'var(--surface-1)' }}>
            <span className="mono strike" style={{ fontSize: 12 }}>{demoInjection}</span>
          </div>
        </Fx>

        {/* 4. Real email verification */}
        <Fx as="article" fx="tilt.card" className="card card-spotlight" onMouseMove={handleSpot}>
          <span className="chip chip-ok" style={{ marginBottom: 10 }}>EMAIL_VERIFIED</span>
          <h3 style={{ fontSize: 16, fontWeight: 500, margin: '0 0 8px' }}>Real email verification</h3>
          <p style={{ fontSize: 14, color: 'var(--fg-muted)', margin: 0 }}>{ruleEmail}</p>
        </Fx>

        {/* 5. A2A agent card */}
        <Fx as="article" fx="tilt.card" className="card card-spotlight" onMouseMove={handleSpot}>
          <h3 style={{ fontSize: 16, fontWeight: 500, margin: '0 0 10px' }}>A2A agent card</h3>
          <pre
            className="mono"
            style={{
              margin: 0,
              padding: 12,
              borderRadius: 8,
              background: 'var(--surface-1)',
              border: '1px solid var(--hairline)',
              fontSize: 12,
              overflowX: 'auto',
              color: 'var(--info-fg)',
            }}
          >
            {`name: "${a2aCard}"\nskill: "${a2aSkill}"`}
          </pre>
        </Fx>

        {/* 6. Audit trail */}
        <Fx as="article" fx="tilt.card" className="card card-spotlight" onMouseMove={handleSpot}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: 16, fontWeight: 500, margin: 0 }}>Audit trail</h3>
            <span className="chip chip-ok">{evalScore}</span>
          </div>
          <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {['RECEIVED', 'PROCESSING', 'AWAITING_APPROVAL', 'APPROVED', 'EMAIL_VERIFIED'].map((st) => (
              <li key={st} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)' }} aria-hidden="true" />
                <span className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>{st}</span>
              </li>
            ))}
          </ol>
        </Fx>
      </div>

      {/* Stack marquee (opposite direction) */}
      <div className="card" style={{ marginTop: 20, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <span className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>STACK</span>
        <div style={{ flex: 1, minWidth: 200, overflow: 'hidden', whiteSpace: 'nowrap' }}>
          <Fx
            as="div"
            fx={stackPaused ? [] : 'marquee.ticker'}
            opts={{ reverse: true }}
            style={{ display: 'inline-flex', gap: 10 }}
          >
            {stackItems.map((item) => (
              <span key={item} className="chip">{item}</span>
            ))}
          </Fx>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
          onClick={() => setStackPaused((p) => !p)}
          aria-pressed={stackPaused}
        >
          {stackPaused ? 'Resume' : 'Pause'}
        </button>
      </div>
    </section>
  );
}
