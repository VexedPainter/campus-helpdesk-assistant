'use client';
import { useEffect, useState } from 'react';
import { Fx } from 'jks-engine/react';

const STATUSES = [
  { label: 'RECEIVED', tone: 'chip-info' },
  { label: 'PROCESSING', tone: 'chip-info' },
  { label: 'AWAITING_APPROVAL', tone: 'chip-warn' },
  { label: 'APPROVED', tone: 'chip-ok' },
  { label: 'REJECTED', tone: 'chip-danger' },
  { label: 'EMAILED', tone: 'chip-info' },
  { label: 'EMAIL_VERIFIED', tone: 'chip-ok' },
  { label: 'FAILED', tone: 'chip-danger' },
];

const ESCALATIONS = [
  'NO_EVIDENCE',
  'UNRESOLVED_CONFLICT',
  'EXCEPTIONAL_CASE',
  'REVIEW_FAILED',
  'LOW_CONFIDENCE',
  'OUT_OF_SCOPE',
];

const SWATCHES = [
  { name: '--bg', hex: '#07090f' },
  { name: '--surface-1', hex: '#0d111a' },
  { name: '--card', hex: '#121826' },
  { name: '--border', hex: '#222b42' },
  { name: '--fg', hex: '#e8ecf6' },
  { name: '--accent', hex: '#7dd3fc' },
];

export default function KitShowcase({ projectName, institution, agents }) {
  const [inputVal, setInputVal] = useState('');
  const [inputErr, setInputErr] = useState('');
  const [toast, setToast] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [marqueePaused, setMarqueePaused] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const handleSpotlightMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  };

  const triggerToast = () => {
    setToast('Ticket status synced from FastAPI backend.');
    setTimeout(() => setToast(null), 3500);
  };

  const validateSample = (val) => {
    setInputVal(val);
    if (val.trim().length > 0 && val.trim().length < 10) {
      setInputErr('Enter at least 10 characters.');
    } else {
      setInputErr('');
    }
  };

  return (
    <div className="container" style={{ padding: '48px 24px 80px', display: 'flex', flexDirection: 'column', gap: 40 }}>
      <header>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <span className="chip chip-info">INTERNAL / NOINDEX</span>
          <span className="chip">glass-dark</span>
        </div>
        <Fx as="h1" id="kit-title" fx="blurText" style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(1.8rem, 4vw, 2.6rem)', letterSpacing: '-0.02em', margin: '0 0 8px' }}>
          {projectName} — UI Kit
        </Fx>
        <p style={{ color: 'var(--fg-muted)', margin: 0, maxWidth: '64ch' }}>
          Design tokens, typography, status taxonomy, interactive primitives, and states for {institution}.
        </p>
      </header>

      {/* Tokens */}
      <section aria-labelledby="kit-tokens">
        <h2 id="kit-tokens" style={{ fontSize: 18, fontWeight: 500, margin: '0 0 16px' }}>Tokens & Surface Hierarchy</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
          {SWATCHES.map((s) => (
            <div key={s.name} className="card" style={{ padding: 14 }}>
              <div style={{ height: 44, borderRadius: 6, background: s.hex, border: '1px solid var(--hairline-strong)', marginBottom: 10 }} />
              <div className="mono" style={{ fontSize: 12 }}>{s.name}</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>{s.hex}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Type scale */}
      <section aria-labelledby="kit-type" className="card card-lg">
        <h2 id="kit-type" style={{ fontSize: 18, fontWeight: 500, margin: '0 0 16px' }}>Type Scale (Manrope + JetBrains Mono)</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 32, letterSpacing: '-0.02em' }}>
            Display 500 — Policy Specialist Verification
          </div>
          <div style={{ fontSize: 15, color: 'var(--fg-muted)' }}>
            Body 400 — Every factual claim in an answer is backed by retrieved evidence and cited with document, section and page.
          </div>
          <div className="mono" style={{ fontSize: 13, color: 'var(--accent)' }}>
            TICKET-2026-0042 · DOC-ATT-01 §4.2 p.3 · 0.94 confidence
          </div>
        </div>
      </section>

      {/* Buttons */}
      <section aria-labelledby="kit-buttons">
        <h2 id="kit-buttons" style={{ fontSize: 18, fontWeight: 500, margin: '0 0 16px' }}>Buttons</h2>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn-primary" data-cursor="Primary">
            Approve & send email
          </button>
          <button type="button" className="btn btn-ghost" data-cursor="Ghost">
            Inspect evidence trace
          </button>
          <button type="button" className="btn btn-ghost" onClick={triggerToast}>
            Trigger toast
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setDrawerOpen(true)}>
            Open drawer
          </button>
        </div>
      </section>

      {/* Chips */}
      <section aria-labelledby="kit-chips" className="card card-lg" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <h2 id="kit-chips" style={{ fontSize: 18, fontWeight: 500, margin: 0 }}>Chips</h2>
        <div>
          <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)', marginBottom: 8 }}>STATUS CHIPS</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {STATUSES.map((s) => (
              <span key={s.label} className={`chip ${s.tone}`}>{s.label}</span>
            ))}
          </div>
        </div>
        <div>
          <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)', marginBottom: 8 }}>ESCALATION CODES</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {ESCALATIONS.map((code) => (
              <span key={code} className="chip chip-warn">{code}</span>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="chip chip-info">[ATT-2026 §3.1 p.2]</span>
          <span className="kbd-chip">⌘ K</span>
          <span className="kbd-chip">Esc</span>
        </div>
      </section>

      {/* Tilt + Spotlight Cards */}
      <section aria-labelledby="kit-cards">
        <h2 id="kit-cards" style={{ fontSize: 18, fontWeight: 500, margin: '0 0 16px' }}>Tilt + Spotlight Cards</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          <Fx as="article" fx="tilt.card" className="card card-spotlight" onMouseMove={handleSpotlightMove} data-cursor="Inspect">
            <span className="chip chip-info" style={{ marginBottom: 10 }}>A2A Protocol</span>
            <h3 style={{ fontSize: 16, fontWeight: 500, margin: '0 0 6px' }}>Policy Specialist</h3>
            <p style={{ fontSize: 14, color: 'var(--fg-muted)', margin: 0 }}>
              Retrieves hybrid dense + BM25 chunks with reciprocal rank fusion across six policy PDFs.
            </p>
          </Fx>

          <Fx as="article" fx="tilt.card" className="card card-spotlight" onMouseMove={handleSpotlightMove} data-cursor="Review">
            <span className="chip chip-ok" style={{ marginBottom: 10 }}>Response Reviewer</span>
            <h3 style={{ fontSize: 16, fontWeight: 500, margin: '0 0 6px' }}>Citation & Conflict Gate</h3>
            <p style={{ fontSize: 14, color: 'var(--fg-muted)', margin: 0 }}>
              Flags unsupported claims or unresolved document disagreements for staff sign-off.
            </p>
          </Fx>
        </div>
      </section>

      {/* Inputs */}
      <section aria-labelledby="kit-inputs" className="card card-lg">
        <h2 id="kit-inputs" style={{ fontSize: 18, fontWeight: 500, margin: '0 0 16px' }}>Inputs</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          <div className="field">
            <label htmlFor="kit-sample-input" className="field-label">Question summary</label>
            <input
              id="kit-sample-input"
              className={`input ${inputErr ? 'input-error' : ''}`}
              placeholder="e.g. What is the minimum attendance requirement?"
              value={inputVal}
              onChange={(e) => validateSample(e.target.value)}
            />
            {inputErr && <span className="field-error">{inputErr}</span>}
          </div>

          <div className="field">
            <label htmlFor="kit-sample-select" className="field-label">Policy category</label>
            <select id="kit-sample-select" className="select" defaultValue="attendance">
              <option value="attendance">Attendance</option>
              <option value="examinations">Examinations</option>
              <option value="fees">Fees</option>
              <option value="library">Library</option>
            </select>
          </div>
        </div>
      </section>

      {/* Skeleton, Empty, Error States */}
      <section aria-labelledby="kit-states">
        <h2 id="kit-states" style={{ fontSize: 18, fontWeight: 500, margin: '0 0 16px' }}>Skeleton, Empty & Offline States</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
          <div className="card" aria-busy="true" aria-label="Loading ticket preview">
            <div className="skeleton" style={{ height: 14, width: '40%', marginBottom: 12 }} />
            <div className="skeleton" style={{ height: 18, width: '85%', marginBottom: 8 }} />
            <div className="skeleton" style={{ height: 14, width: '65%' }} />
          </div>

          <div className="card">
            <span className="chip" style={{ marginBottom: 10 }}>Empty queue</span>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-muted)' }}>
              No tickets are currently awaiting staff approval.
            </p>
          </div>

          <div className="card" style={{ borderColor: 'var(--danger-border)' }}>
            <span className="chip chip-danger" style={{ marginBottom: 10 }}>Backend offline</span>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-muted)' }}>
              FastAPI service at 127.0.0.1:8000 is unreachable. Retrying with backoff.
            </p>
          </div>
        </div>
      </section>

      {/* Marquee with WCAG pause */}
      <section aria-labelledby="kit-marquee" className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 id="kit-marquee" style={{ fontSize: 16, fontWeight: 500, margin: 0 }}>Pipeline Agents Marquee</h2>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: 36, padding: '6px 12px' }}
            onClick={() => setMarqueePaused((p) => !p)}
          >
            {marqueePaused ? 'Resume' : 'Pause'}
          </button>
        </div>
        <div style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}>
          <Fx
            as="div"
            fx={marqueePaused ? [] : 'marquee.ticker'}
            style={{ display: 'inline-flex', gap: 24, fontSize: 13, color: 'var(--fg-muted)' }}
          >
            <span>{agents}</span>
            <span>·</span>
            <span>CrewAI · LangGraph · A2A · n8n · ChromaDB · FastAPI</span>
            <span>·</span>
            <span>Human-in-the-loop approval before email dispatch</span>
          </Fx>
        </div>
      </section>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="card"
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            zIndex: 70,
            borderColor: 'var(--info-border)',
            background: 'var(--surface-1)',
          }}
        >
          <span className="mono" style={{ fontSize: 13 }}>{toast}</span>
        </div>
      )}

      {drawerOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <div className="drawer-panel" role="dialog" aria-modal="true" aria-label="Sample inspector drawer" data-fx="gesture.drawer">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>INSPECTOR DRAWER</span>
              <button type="button" className="btn btn-ghost" style={{ minHeight: 36, padding: '6px 12px' }} onClick={() => setDrawerOpen(false)}>
                Close
              </button>
            </div>
            <p style={{ fontSize: 14, color: 'var(--fg-muted)', margin: 0 }}>
              Accessible slide-over drawer supporting Escape key, backdrop click, and focus containment.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
