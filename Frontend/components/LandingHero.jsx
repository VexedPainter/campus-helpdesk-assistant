'use client';
import { useState } from 'react';
import { Fx } from 'jks-engine/react';
import MagneticButton from './MagneticButton';

export default function LandingHero({
  institution,
  ruleCitations,
  citeAr,
  citeAcad,
  citeFinNew,
  codes,
}) {
  const [marqueePaused, setMarqueePaused] = useState(false);

  const scrollToPipeline = () => {
    const target = document.getElementById('pipeline');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      className="hero-mesh"
      style={{
        minHeight: '100svh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        paddingTop: 56,
      }}
    >
      <div className="hero-mesh-fallback" aria-hidden="true" />
      <div className="hero-grid" aria-hidden="true" />
      <Fx
        as="div"
        fx="shader.aurora"
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.35,
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />

      {/* Parallax floating citation chips */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 1,
          overflow: 'hidden',
        }}
      >
        <div className="container" style={{ position: 'relative', height: '100%' }}>
          <Fx
            as="span"
            fx="scrollfx.parallax"
            opts={{ speed: 0.14 }}
            className="chip chip-info"
            style={{ position: 'absolute', top: '16%', right: '8%' }}
          >
            {citeAr}
          </Fx>
          <Fx
            as="span"
            fx="scrollfx.parallax"
            opts={{ speed: -0.18 }}
            className="chip chip-warn"
            style={{ position: 'absolute', top: '42%', right: '18%' }}
          >
            {citeAcad}
          </Fx>
          <Fx
            as="span"
            fx="scrollfx.parallax"
            opts={{ speed: 0.22 }}
            className="chip chip-ok"
            style={{ position: 'absolute', bottom: '24%', right: '6%' }}
          >
            {citeFinNew}
          </Fx>
        </div>
      </div>

      <div className="container" style={{ position: 'relative', zIndex: 2, paddingBlock: '64px 48px' }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 24 }}>
          <span className="chip chip-info chip-lift">Demo institution (fictional)</span>
          <span className="chip chip-lift">{institution}</span>
        </div>

        <Fx
          as="h1"
          id="hero-title"
          fx="blurText"
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 500,
            fontSize: 'clamp(2.4rem, 5.5vw, 4.2rem)',
            lineHeight: 1.06,
            letterSpacing: '-0.025em',
            maxWidth: '15ch',
            margin: '0 0 22px',
          }}
        >
          Answers that show their sources.
        </Fx>

        <p style={{ color: 'var(--fg-muted)', fontSize: 18, maxWidth: '58ch', margin: '0 0 36px' }}>
          {ruleCitations}
        </p>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <MagneticButton href="/ask" className="btn btn-primary" data-cursor="Ask">
            Ask a question
          </MagneticButton>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={scrollToPipeline}
            data-cursor="Pipeline"
          >
            See how it works
          </button>
        </div>
      </div>

      {/* Escalation codes marquee */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          borderTop: '1px solid var(--hairline)',
          background: 'rgba(7, 9, 15, 0.72)',
          backdropFilter: 'blur(8px)',
          padding: '14px 0',
        }}
      >
        <div className="container" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <span className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)', whiteSpace: 'nowrap' }}>
            Six reasons a human steps in
          </span>
          <div style={{ flex: 1, minWidth: 200, overflow: 'hidden', whiteSpace: 'nowrap' }}>
            <Fx
              as="div"
              fx={marqueePaused ? [] : 'marquee.ticker'}
              style={{ display: 'inline-flex', gap: 12, alignItems: 'center' }}
            >
              {codes.map((code) => (
                <span key={code} className="chip chip-warn chip-lift">
                  {code}
                </span>
              ))}
            </Fx>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
            onClick={() => setMarqueePaused((p) => !p)}
            aria-pressed={marqueePaused}
          >
            {marqueePaused ? 'Resume' : 'Pause'}
          </button>
        </div>
      </div>
    </section>
  );
}
