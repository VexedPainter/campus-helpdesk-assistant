'use client';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Fx } from 'jks-engine/react';
import PipelineRail from './PipelineRail';
import TransitionLink from './TransitionLink';

const RECENT_KEY = 'hd_recent_tickets';

function readRecent() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecent(ticketId) {
  try {
    const prev = readRecent().filter((id) => id !== ticketId);
    localStorage.setItem(RECENT_KEY, JSON.stringify([ticketId, ...prev].slice(0, 5)));
  } catch {
    // ignore storage failures
  }
}

export default function AskWorkspace({ examples }) {
  const searchParams = useSearchParams();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [question, setQuestion] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState(null);
  const [trackData, setTrackData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [recent, setRecent] = useState([]);

  const timerRef = useRef(null);
  const backoffRef = useRef(2500);

  useEffect(() => {
    const q = searchParams?.get('q');
    if (q) setQuestion(q);
    setRecent(readRecent());
  }, [searchParams]);

  useEffect(() => {
    if (!ticketId) return;
    let cancelled = false;

    const poll = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch(`/api/track/${encodeURIComponent(ticketId)}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setTrackData(data);
            const terminal = ['EMAIL_VERIFIED', 'REJECTED', 'FAILED'].includes(data?.status);
            if (terminal) return;
            backoffRef.current = 3000;
          }
        } else {
          backoffRef.current = Math.min(backoffRef.current * 1.5, 20000);
        }
      } catch {
        backoffRef.current = Math.min(backoffRef.current * 1.5, 20000);
      }
      if (!cancelled) {
        timerRef.current = setTimeout(poll, backoffRef.current);
      }
    };

    const onVis = () => {
      if (!document.hidden && ticketId) {
        clearTimeout(timerRef.current);
        backoffRef.current = 2500;
        poll();
      }
    };

    poll();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      clearTimeout(timerRef.current);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [ticketId]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_name: name,
          student_email: email,
          question,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.errors) setFieldErrors(data.errors);
        setSubmitError(data?.error || 'Could not submit enquiry.');
        setSubmitting(false);
        return;
      }
      const id = data.ticket_id;
      setTicketId(id);
      setTrackData({ ticket_id: id, status: data.status || 'RECEIVED', stages: [] });
      saveRecent(id);
      setRecent(readRecent());
    } catch {
      setSubmitError('Network error while submitting.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyTicket = async () => {
    if (!ticketId) return;
    try {
      await navigator.clipboard.writeText(ticketId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard failures
    }
  };

  return (
    <div className="container" style={{ padding: '48px 24px 80px' }}>
      <header style={{ marginBottom: 28 }}>
        <span className="chip chip-info" style={{ marginBottom: 12 }}>STUDENT PORTAL</span>
        <Fx as="h1" fx="blurText" style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(1.8rem, 4vw, 2.6rem)', letterSpacing: '-0.02em', margin: '0 0 8px' }}>
          Ask the campus helpdesk
        </Fx>
        <p style={{ color: 'var(--fg-muted)', margin: 0, fontSize: 14 }}>
          Demo system: do not enter real personal data.
        </p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24, alignItems: 'start' }}>
        <form onSubmit={onSubmit} className="card card-lg" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="field">
            <label htmlFor="ask-name" className="field-label">Name</label>
            <input
              id="ask-name"
              className={`input ${fieldErrors.student_name ? 'input-error' : ''}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Rivera"
              required
              minLength={2}
              maxLength={80}
            />
            {fieldErrors.student_name && <span className="field-error">{fieldErrors.student_name}</span>}
          </div>

          <div className="field">
            <label htmlFor="ask-email" className="field-label">Email</label>
            <input
              id="ask-email"
              type="email"
              className={`input ${fieldErrors.student_email ? 'input-error' : ''}`}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.edu"
              required
            />
            {fieldErrors.student_email && <span className="field-error">{fieldErrors.student_email}</span>}
          </div>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="ask-question" className="field-label">Question</label>
              <span className="mono" style={{ fontSize: 11, color: question.length > 1000 ? 'var(--danger-fg)' : 'var(--fg-muted)' }}>
                {question.length} / 1000
              </span>
            </div>
            <textarea
              id="ask-question"
              className={`textarea ${fieldErrors.question ? 'input-error' : ''}`}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about attendance, examinations, fees, or library rules..."
              required
              minLength={10}
              maxLength={1000}
            />
            {fieldErrors.question && <span className="field-error">{fieldErrors.question}</span>}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {examples.map((ex) => (
              <button
                key={ex}
                type="button"
                className="chip chip-lift"
                style={{ cursor: 'pointer', textAlign: 'left' }}
                onClick={() => setQuestion(ex)}
              >
                {ex}
              </button>
            ))}
          </div>

          {submitError && (
            <div className="field-error" role="alert">
              {submitError}
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Submitting...' : 'Submit enquiry'}
          </button>

          {recent.length > 0 && (
            <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>RECENT:</span>
              {recent.map((id) => (
                <TransitionLink key={id} href={`/track/${encodeURIComponent(id)}`} className="chip chip-lift">
                  {id}
                </TransitionLink>
              ))}
            </div>
          )}
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <PipelineRail data={trackData} />
          {ticketId && (
            <div className="card" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <button type="button" className="btn btn-ghost" onClick={copyTicket}>
                {copied ? 'Copied' : 'Copy ticket id'}
              </button>
              <TransitionLink href={`/track/${encodeURIComponent(ticketId)}`} className="btn btn-ghost">
                Open tracker
              </TransitionLink>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
