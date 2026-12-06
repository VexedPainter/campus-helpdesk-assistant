'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Fx, useViewTransitionNavigate } from 'jks-engine/react';
import MagneticButton from './MagneticButton';

export default function ClosingCta({ examples }) {
  const [question, setQuestion] = useState('');
  const router = useRouter();
  const go = useViewTransitionNavigate((href) => router.push(href));

  const submitQuestion = (text) => {
    const q = (text ?? question).trim();
    const target = q ? `/ask?q=${encodeURIComponent(q)}` : '/ask';
    go(target);
  };

  return (
    <section className="container" style={{ padding: '40px 24px 64px' }}>
      <div className="card card-lg" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Fx
          as="h2"
          fx="blurText"
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 500,
            fontSize: 'clamp(1.8rem, 4vw, 2.6rem)',
            letterSpacing: '-0.02em',
            margin: 0,
          }}
        >
          Ask the helpdesk.
        </Fx>

        <div className="field">
          <label htmlFor="landing-ask-input" className="field-label">
            Your question for Greenfield Institute of Technology
          </label>
          <textarea
            id="landing-ask-input"
            className="textarea"
            placeholder="Type a question about attendance, examinations, fees, or library rules..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>EXAMPLES:</span>
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              className="chip chip-lift"
              style={{ cursor: 'pointer', textAlign: 'left' }}
              onClick={() => submitQuestion(ex)}
            >
              {ex}
            </button>
          ))}
        </div>

        <div>
          <MagneticButton onClick={() => submitQuestion()} className="btn btn-primary">
            Continue to Ask
          </MagneticButton>
        </div>
      </div>
    </section>
  );
}
