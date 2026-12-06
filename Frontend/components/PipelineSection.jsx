'use client';
import { useEffect, useRef, useState } from 'react';
import { Fx, useMotion } from 'jks-engine/react';

export default function PipelineSection({
  qAttendance,
  citeAr,
  citeAcad,
  valAttA,
  valAttB,
  projectA2a,
  ruleEmail,
}) {
  const { engine, ready } = useMotion();
  const sectionRef = useRef(null);
  const pinRef = useRef(null);
  const [activeStep, setActiveStep] = useState(0);
  const [isDesktop, setIsDesktop] = useState(false);

  const steps = [
    {
      num: '1.',
      title: 'Student asks',
      desc: qAttendance,
    },
    {
      num: '2.',
      title: 'Enquiry Agent',
      desc: 'Classifies the topic and rewrites it into structured search queries.',
    },
    {
      num: '3.',
      title: 'Hybrid retrieval',
      desc: `Retrieves ${citeAr} (${valAttA}) and ${citeAcad} (${valAttB}) from policy chunks.`,
    },
    {
      num: '4.',
      title: 'Policy Specialist over A2A',
      desc: projectA2a,
    },
    {
      num: '5.',
      title: 'Response Reviewer',
      desc: 'Verifies both cited values and flags the unresolved conflict.',
    },
    {
      num: '6.',
      title: 'Staff approval then verified email',
      desc: ruleEmail,
    },
  ];

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!ready || !engine || !isDesktop) return;
    if (engine.env.reducedMotion) return;
    const gsapMod = engine.state?.gsap;
    if (!gsapMod?.gsap || !gsapMod?.ScrollTrigger) return;
    const { gsap, ScrollTrigger } = gsapMod;
    const el = pinRef.current;
    if (!el) return;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top top+=80',
        end: '+=1600',
        pin: true,
        scrub: true,
        onUpdate: (self) => {
          const idx = Math.min(steps.length - 1, Math.floor(self.progress * steps.length));
          setActiveStep(idx);
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [ready, engine, isDesktop, steps.length]);

  return (
    <section id="pipeline" ref={sectionRef} className="container" style={{ padding: '88px 24px' }}>
      <div style={{ marginBottom: 36 }}>
        <span className="chip chip-info" style={{ marginBottom: 12 }}>PIPELINE</span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(1.7rem, 3.5vw, 2.4rem)', letterSpacing: '-0.02em', margin: 0 }}>
          One question, six checkpoints
        </h2>
      </div>

      <div
        ref={pinRef}
        style={{
          display: 'grid',
          gridTemplateColumns: isDesktop ? '1fr 1.15fr' : '1fr',
          gap: 28,
          alignItems: 'start',
        }}
      >
        {/* Left step list */}
        <Fx
          as="ul"
          fx="gsap.reveal"
          opts={{ children: true }}
          style={{
            listStyle: 'none',
            padding: 0,
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {steps.map((step, i) => {
            const active = activeStep === i;
            return (
              <li key={step.num}>
                <button
                  type="button"
                  onClick={() => setActiveStep(i)}
                  className="card"
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '14px 16px',
                    cursor: 'pointer',
                    borderColor: active ? 'var(--accent)' : 'var(--hairline)',
                    background: active ? 'var(--surface-3)' : 'var(--surface-2)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                    <span className="mono" style={{ fontSize: 12, color: active ? 'var(--accent)' : 'var(--fg-muted)' }}>
                      {step.num}
                    </span>
                    <span style={{ fontWeight: 500, fontSize: 15, color: 'var(--fg)' }}>{step.title}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--fg-muted)' }}>{step.desc}</p>
                </button>
              </li>
            );
          })}
        </Fx>

        {/* Right sticky morphing ticket card */}
        <div className="card card-lg" style={{ minHeight: 360, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
              TICKET CHECKPOINT {activeStep + 1} / 6
            </span>
            <span className={`chip ${activeStep === 4 ? 'chip-warn' : activeStep === 5 ? 'chip-ok' : 'chip-info'}`}>
              {activeStep === 0 && 'RECEIVED'}
              {activeStep === 1 && 'ENQUIRY_ANALYSIS'}
              {activeStep === 2 && 'RETRIEVAL'}
              {activeStep === 3 && 'A2A_SPECIALIST'}
              {activeStep === 4 && 'Conflict, unresolved'}
              {activeStep === 5 && 'EMAIL_VERIFIED'}
            </span>
          </div>

          {/* Stage visuals */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card" style={{ padding: 14, background: 'var(--surface-1)' }}>
              <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)', marginBottom: 4 }}>QUESTION</div>
              <div style={{ fontSize: 15 }}>{qAttendance}</div>
            </div>

            {activeStep >= 1 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="chip">category: attendance</span>
                <span className="chip">query_1</span>
                <span className="chip">query_2</span>
              </div>
            )}

            {activeStep >= 2 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                <div className="card" style={{ padding: 12, background: 'var(--surface-1)' }}>
                  <span className="chip chip-info" style={{ marginBottom: 6 }}>{citeAr}</span>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 500 }}>{valAttA}</div>
                </div>
                <div className="card" style={{ padding: 12, background: 'var(--surface-1)' }}>
                  <span className="chip chip-info" style={{ marginBottom: 6 }}>{citeAcad}</span>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 500 }}>{valAttB}</div>
                </div>
              </div>
            )}

            {activeStep >= 3 && (
              <div className="card" style={{ padding: 14, background: 'var(--surface-1)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span className="chip">Orchestrator</span>
                  <div style={{ flex: 1, position: 'relative', height: 2, background: 'var(--hairline-strong)' }}>
                    <span
                      className="packet-dot"
                      style={{
                        position: 'absolute',
                        top: -3,
                        left: 0,
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: 'var(--accent)',
                      }}
                    />
                  </div>
                  <span className="chip chip-info">Policy Specialist</span>
                </div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)', textAlign: 'center', marginTop: 6 }}>
                  separate process
                </div>
              </div>
            )}

            {activeStep >= 4 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span className="chip chip-ok">{valAttA} ✓</span>
                  <span className="chip chip-ok">{valAttB} ✓</span>
                </div>
                <span className="chip chip-warn">Conflict, unresolved</span>
              </div>
            )}

            {activeStep >= 5 && (
              <div className="card" style={{ padding: 14, borderColor: 'var(--ok-border)', background: 'var(--ok-bg)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ color: 'var(--ok-fg)', fontWeight: 500, fontSize: 14 }}>
                    Staff approved · Delivery verified in the inbox
                  </span>
                  <span className="chip chip-ok">VERIFIED</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
