'use client';
import { useState } from 'react';
import { Fx } from 'jks-engine/react';

export default function ConflictsSection({
  demoAttendance,
  demoFees,
  citeAr,
  citeAcad,
  citeFinNew,
  citeFinOld,
  valAttA,
  valAttB,
  valFeeOld,
  valFeeNew,
  ruleConflict,
}) {
  const [tab, setTab] = useState('attendance');

  return (
    <section className="container" style={{ padding: '56px 24px 80px' }}>
      <Fx as="div" fx="scrollfx.reveal" style={{ marginBottom: 28 }}>
        <span className="chip chip-warn" style={{ marginBottom: 12 }}>CONFLICT RESOLUTION</span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(1.7rem, 3.5vw, 2.4rem)', letterSpacing: '-0.02em', margin: '0 0 10px' }}>
          Conflicts, handled honestly
        </h2>
        <p style={{ color: 'var(--fg-muted)', maxWidth: '62ch', margin: 0 }}>{ruleConflict}</p>
      </Fx>

      <div role="tablist" aria-label="Conflict examples" style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'attendance'}
          className={`btn ${tab === 'attendance' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setTab('attendance')}
        >
          Attendance (Unresolved)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'fees'}
          className={`btn ${tab === 'fees' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setTab('fees')}
        >
          Fees (Superseded)
        </button>
      </div>

      {tab === 'attendance' ? (
        <div role="tabpanel" className="card card-lg" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
            <Fx as="article" fx="tilt.card" className="card" style={{ background: 'var(--surface-1)' }}>
              <span className="chip chip-info" style={{ marginBottom: 10 }}>{citeAr}</span>
              <div className="mono" style={{ fontSize: 28, fontWeight: 500 }}>{valAttA}</div>
              <div style={{ fontSize: 13, color: 'var(--fg-muted)', marginTop: 4 }}>Minimum attendance</div>
            </Fx>

            <Fx as="article" fx="tilt.card" className="card" style={{ background: 'var(--surface-1)' }}>
              <span className="chip chip-info" style={{ marginBottom: 10 }}>{citeAcad}</span>
              <div className="mono" style={{ fontSize: 28, fontWeight: 500 }}>{valAttB}</div>
              <div style={{ fontSize: 13, color: 'var(--fg-muted)', marginTop: 4 }}>Minimum attendance</div>
            </Fx>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <span className="chip chip-warn">Unresolved: escalated with both values shown</span>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-muted)', maxWidth: '64ch' }}>{demoAttendance}</p>
          </div>
        </div>
      ) : (
        <div role="tabpanel" className="card card-lg" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
            <Fx as="article" fx="tilt.card" className="card" style={{ background: 'var(--surface-1)', opacity: 0.78 }}>
              <span className="chip" style={{ marginBottom: 10 }}>{citeFinOld} clause 2</span>
              <div className="mono strike" style={{ fontSize: 22 }}>{valFeeOld}</div>
              <div style={{ fontSize: 13, color: 'var(--fg-muted)', marginTop: 4 }}>Superseded date</div>
            </Fx>

            <Fx as="article" fx="tilt.card" className="card" style={{ background: 'var(--surface-1)', borderColor: 'var(--ok-border)' }}>
              <span className="chip chip-ok" style={{ marginBottom: 10 }}>{citeFinNew}</span>
              <div className="mono" style={{ fontSize: 22, fontWeight: 500, color: 'var(--ok-fg)' }}>{valFeeNew}</div>
              <div style={{ fontSize: 13, color: 'var(--fg-muted)', marginTop: 4 }}>Active due date</div>
            </Fx>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <span className="chip chip-ok">Resolved by supersession</span>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-muted)', maxWidth: '64ch' }}>{demoFees}</p>
          </div>
        </div>
      )}
    </section>
  );
}
