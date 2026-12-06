'use client';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useStaffContext } from './StaffShell';
import TransitionLink from './TransitionLink';
import { getEscalationMeta } from '@/lib/escalations';

function renderDraftWithCitations(text, evidence, onSelectEvidence) {
  if (!text) return null;
  const parts = String(text).split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      const inner = part.slice(1, -1);
      const match = (evidence || []).find(
        (ev) => ev.citation_label === part || ev.citation_label === inner || part.includes(ev.doc_id)
      );
      if (match) {
        return (
          <button
            key={idx}
            type="button"
            className="chip chip-info chip-lift"
            style={{ cursor: 'pointer', margin: '0 2px', padding: '1px 7px', verticalAlign: 'baseline' }}
            title={match.text?.slice(0, 180) || match.title}
            onClick={() => onSelectEvidence(match)}
          >
            {part}
          </button>
        );
      }
      return (
        <span key={idx} className="chip" style={{ margin: '0 2px', padding: '1px 7px' }}>
          {part}
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export default function StaffReview({ ticketId }) {
  const { reviewerName, setReviewerName } = useStaffContext();
  const [ticket, setTicket] = useState(null);
  const [a2a, setA2a] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isDesktop, setIsDesktop] = useState(true);
  const [mobileCol, setMobileCol] = useState('draft');
  const [rightTab, setRightTab] = useState('evidence');
  const [highlightedEvId, setHighlightedEvId] = useState(null);
  const [expandedEv, setExpandedEv] = useState({});
  const [pdfTarget, setPdfTarget] = useState(null);

  const [editing, setEditing] = useState(false);
  const [editedText, setEditedText] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [decisionError, setDecisionError] = useState('');
  const [rejectConfirm, setRejectConfirm] = useState(false);
  const [dispatchInfo, setDispatchInfo] = useState(null);
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const fetchDetail = useCallback(async () => {
    try {
      const [tRes, aRes] = await Promise.all([
        fetch(`/api/staff/tickets/${encodeURIComponent(ticketId)}`, { cache: 'no-store' }),
        fetch(`/api/staff/a2a?ticket_id=${encodeURIComponent(ticketId)}`, { cache: 'no-store' }),
      ]);
      const tJson = await tRes.json();
      if (!tRes.ok) {
        setError(tJson?.error || `Failed to load ticket (${tRes.status})`);
        setLoading(false);
        return;
      }
      setTicket(tJson);
      setEditedText((prev) => (prev ? prev : tJson.draft || tJson.final_answer || ''));
      if (aRes.ok) {
        const aJson = await aRes.json();
        setA2a(Array.isArray(aJson) ? aJson : []);
      }
      setError('');
    } catch {
      setError('Unable to reach backend for ticket detail.');
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  // Poll after decision until EMAIL_VERIFIED or REJECTED
  useEffect(() => {
    if (!ticket?.decision) return;
    if (['EMAIL_VERIFIED', 'REJECTED', 'FAILED'].includes(ticket.status)) return;
    const timer = setInterval(() => {
      if (!document.hidden) fetchDetail();
    }, 3500);
    return () => clearInterval(timer);
  }, [ticket?.decision, ticket?.status, fetchDetail]);

  useEffect(() => {
    if (!pdfTarget) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setPdfTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pdfTarget]);

  const evidenceMap = useMemo(() => {
    const map = new Map();
    for (const ev of ticket?.evidence || []) {
      map.set(ev.evidence_id, ev);
    }
    return map;
  }, [ticket]);

  const hasEdited = useMemo(() => {
    const orig = (ticket?.draft || '').trim();
    return editing && editedText.trim() !== orig && editedText.trim().length > 0;
  }, [editing, editedText, ticket?.draft]);

  const openEvidencePdf = (ev) => {
    setHighlightedEvId(ev.evidence_id);
    setRightTab('evidence');
    if (ev.doc_id) {
      setPdfTarget({ doc_id: ev.doc_id, page: ev.page || 1, title: ev.title || ev.doc_id });
    }
  };

  const submitDecision = useCallback(
    async (kind) => {
      if (submitting || !ticket || ticket.decision) return;
      if (!reviewerName.trim()) {
        setDecisionError('Reviewer name is required.');
        return;
      }
      if (kind === 'reject' && !rejectConfirm) {
        setRejectConfirm(true);
        return;
      }
      setDecisionError('');
      setSubmitting(true);
      setRejectConfirm(false);

      try {
        const body = {
          decision: kind,
          reviewer_name: reviewerName.trim(),
          note: note.trim(),
          ...(kind === 'edit_approve' ? { edited_answer: editedText } : {}),
        };
        const res = await fetch(`/api/staff/tickets/${encodeURIComponent(ticketId)}/decision`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (res.status === 409) {
          setDecisionError(data?.detail || data?.error || 'Already decided by another reviewer.');
          fetchDetail();
          setSubmitting(false);
          return;
        }
        if (!res.ok) {
          setDecisionError(data?.error || data?.detail || `Decision failed (${res.status})`);
          setSubmitting(false);
          return;
        }
        setDispatchInfo(data);
        await fetchDetail();
      } catch {
        setDecisionError('Network error submitting decision.');
      } finally {
        setSubmitting(false);
      }
    },
    [submitting, ticket, reviewerName, rejectConfirm, note, editedText, ticketId, fetchDetail]
  );

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!ticket || ticket.decision || submitting) return;
      const k = e.key.toLowerCase();
      if (k === 'a') {
        e.preventDefault();
        submitDecision('approve');
      } else if (k === 'e' && hasEdited) {
        e.preventDefault();
        submitDecision('edit_approve');
      } else if (k === 'r') {
        e.preventDefault();
        submitDecision('reject');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ticket, submitting, hasEdited, submitDecision]);

  const checkDeliveryNow = async () => {
    setVerifyingEmail(true);
    try {
      await fetch(`/api/staff/tickets/${encodeURIComponent(ticketId)}/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wait_seconds: 5 }),
      });
      await fetchDetail();
    } finally {
      setVerifyingEmail(false);
    }
  };

  if (loading) {
    return (
      <div className="card card-lg" aria-busy="true">
        <div className="skeleton" style={{ height: 22, width: '35%', marginBottom: 14 }} />
        <div className="skeleton" style={{ height: 140, width: '100%' }} />
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="card card-lg" style={{ borderColor: 'var(--danger-border)' }}>
        <span className="chip chip-danger" style={{ marginBottom: 10 }}>Error</span>
        <p style={{ margin: '0 0 14px', color: 'var(--fg-muted)' }}>{error || 'Ticket not found.'}</p>
        <TransitionLink href="/staff" className="btn btn-ghost">Back to queue</TransitionLink>
      </div>
    );
  }

  const analysis = ticket.enquiry_analysis || {};
  const decided = Boolean(ticket.decision);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, paddingBottom: 96 }}>
      {/* Header */}
      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          viewTransitionName: `ticket-${ticket.ticket_id}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <TransitionLink href="/staff" className="btn btn-ghost" style={{ minHeight: 36, padding: '4px 10px' }}>
            ← Queue
          </TransitionLink>
          <span className="chip chip-info">{ticket.ticket_id}</span>
          <span className="chip">{ticket.status}</span>
          {typeof ticket.confidence === 'number' && (
            <span className="chip mono">{Math.round(ticket.confidence * 100)}% confidence</span>
          )}
        </div>
        <span className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
          {ticket.student_name} · {ticket.student_email}
        </span>
      </div>

      {/* Mobile column switcher */}
      {!isDesktop && (
        <div style={{ display: 'flex', gap: 8 }}>
          {['context', 'draft', 'inspector'].map((c) => (
            <button
              key={c}
              type="button"
              className={`btn ${mobileCol === c ? 'btn-primary' : 'btn-ghost'}`}
              style={{ flex: 1, minHeight: 38, textTransform: 'capitalize' }}
              onClick={() => setMobileCol(c)}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {/* 3-column workspace */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isDesktop ? '0.95fr 1.45fr 1.05fr' : '1fr',
          gap: 18,
          alignItems: 'start',
        }}
      >
        {/* LEFT: Question, analysis, escalations */}
        {(isDesktop || mobileCol === 'context') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <section className="card">
              <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)', marginBottom: 6 }}>STUDENT QUESTION</div>
              <p style={{ margin: '0 0 12px', fontSize: 15 }}>{ticket.question}</p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {analysis.category && <span className="chip">{analysis.category}</span>}
                {analysis.is_exceptional && <span className="chip chip-warn">Exceptional</span>}
                {analysis.out_of_scope && <span className="chip">Out of scope</span>}
                {analysis.injection_detected && <span className="chip chip-danger">Injection detected</span>}
              </div>
              {Array.isArray(analysis.retrieval_queries) && analysis.retrieval_queries.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)', marginBottom: 6 }}>SEARCH QUERIES</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {analysis.retrieval_queries.map((q, i) => (
                      <span key={i} className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>· {q}</span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {(ticket.escalation_reasons || []).length > 0 && (
              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>ESCALATION REASONS</div>
                {ticket.escalation_reasons.map((code) => {
                  const meta = getEscalationMeta(code);
                  return (
                    <div key={code} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span className={`chip ${meta.tone}`} style={{ alignSelf: 'flex-start' }}>{meta.label}</span>
                      <p style={{ margin: 0, fontSize: 13, color: 'var(--fg-muted)' }}>{meta.explanation}</p>
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        )}

        {/* CENTER: Conflicts + Draft document + Review issues */}
        {(isDesktop || mobileCol === 'draft') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {(ticket.conflicts || []).map((c, idx) => {
              const resolved = c.resolution === 'resolved_by_supersession';
              return (
                <section
                  key={idx}
                  className="card"
                  style={{ borderColor: resolved ? 'var(--ok-border)' : 'var(--warn-border)' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 500, fontSize: 14 }}>{c.topic || c.parameter}</span>
                    <span className={`chip ${resolved ? 'chip-ok' : 'chip-warn'}`}>{c.resolution}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 10 }}>
                    {(c.positions || []).map((pos, pIdx) => {
                      const isWinner = resolved && pos.evidence_id === c.winning_evidence_id;
                      const isSuperseded = resolved && (c.superseded_evidence_ids || []).includes(pos.evidence_id);
                      const ev = evidenceMap.get(pos.evidence_id);
                      return (
                        <div
                          key={pIdx}
                          className="card"
                          style={{
                            padding: 12,
                            background: 'var(--surface-1)',
                            borderColor: isWinner ? 'var(--ok-border)' : 'var(--hairline)',
                          }}
                        >
                          <div className={`mono ${isSuperseded ? 'strike' : ''}`} style={{ fontSize: 16, fontWeight: 500 }}>
                            {pos.value}
                          </div>
                          {ev && (
                            <span className="chip chip-info" style={{ marginTop: 6, fontSize: 11 }}>
                              {ev.citation_label || ev.doc_id}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {c.explanation && <p style={{ margin: 0, fontSize: 13, color: 'var(--fg-muted)' }}>{c.explanation}</p>}
                </section>
              );
            })}

            <section className="card card-lg" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
                    {decided ? 'FINAL ANSWER' : 'DRAFT RESPONSE'}
                  </span>
                  {hasEdited && <span className="chip chip-warn">edited</span>}
                </div>
                {!decided && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
                    onClick={() => {
                      if (!editing) setEditedText(ticket.draft || '');
                      setEditing((v) => !v);
                    }}
                  >
                    {editing ? 'Preview' : 'Edit'}
                  </button>
                )}
              </div>

              {editing && !decided ? (
                <textarea
                  className="textarea"
                  style={{ minHeight: 220 }}
                  value={editedText}
                  onChange={(e) => setEditedText(e.target.value)}
                  aria-label="Edit draft response"
                />
              ) : (
                <div style={{ fontSize: 15, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
                  {renderDraftWithCitations(
                    decided ? (ticket.final_answer || ticket.draft) : ticket.draft,
                    ticket.evidence,
                    openEvidencePdf
                  )}
                </div>
              )}
            </section>

            {(ticket.review_issues || []).length > 0 && (
              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>REVIEWER ISSUES</div>
                {ticket.review_issues.map((iss, i) => (
                  <div key={i} className="card" style={{ padding: 12, background: 'var(--surface-1)' }}>
                    <span className="chip chip-warn" style={{ marginBottom: 6 }}>{iss.type}</span>
                    <p style={{ margin: '0 0 4px', fontSize: 13 }}>{iss.detail}</p>
                    {iss.quote && <div className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>&ldquo;{iss.quote}&rdquo;</div>}
                  </div>
                ))}
              </section>
            )}

            {/* Post-decision dispatch tracker */}
            {(decided || dispatchInfo) && (
              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>DISPATCH TRACKER</span>
                  {ticket.decision !== 'reject' && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
                      onClick={checkDeliveryNow}
                      disabled={verifyingEmail}
                    >
                      {verifyingEmail ? 'Checking...' : 'Check delivery now'}
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span className="chip chip-ok">Decision saved ({ticket.decision})</span>
                  {dispatchInfo && (
                    <span className={`chip ${dispatchInfo.n8n_notified ? 'chip-ok' : 'chip-warn'}`}>
                      {dispatchInfo.n8n_notified ? 'n8n notified' : `n8n warn: ${dispatchInfo.n8n_error || 'not notified'}`}
                    </span>
                  )}
                  <span className={`chip ${ticket.email_status?.sent_at || ticket.status === 'EMAILED' || ticket.status === 'EMAIL_VERIFIED' ? 'chip-ok' : ''}`}>
                    Email sent
                  </span>
                  <span className={`chip ${ticket.email_status?.verified || ticket.status === 'EMAIL_VERIFIED' ? 'chip-ok' : ''}`}>
                    Verified in inbox
                  </span>
                </div>
                {ticket.email_status?.message_id && (
                  <div className="mono" style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
                    message_id: {ticket.email_status.message_id} · received: {ticket.email_status.received_at}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* RIGHT: Evidence / Trace / A2A */}
        {(isDesktop || mobileCol === 'inspector') && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {['evidence', 'trace', 'a2a'].map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`chip ${rightTab === t ? 'chip-info' : ''}`}
                  style={{ cursor: 'pointer', textTransform: 'capitalize' }}
                  onClick={() => setRightTab(t)}
                >
                  {t}
                </button>
              ))}
            </div>

            {rightTab === 'evidence' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {(ticket.evidence || []).map((ev) => {
                  const active = highlightedEvId === ev.evidence_id;
                  const open = Boolean(expandedEv[ev.evidence_id]);
                  const scorePct = typeof ev.score === 'number' ? Math.round(ev.score * 100) : null;
                  return (
                    <div
                      key={ev.evidence_id}
                      className="card"
                      style={{
                        padding: 12,
                        background: 'var(--surface-1)',
                        borderColor: active ? 'var(--accent)' : 'var(--hairline)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                        <span className="chip chip-info" style={{ fontSize: 11 }}>{ev.citation_label || ev.doc_id}</span>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>p.{ev.page}</span>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>{ev.title}</div>
                      {scorePct !== null && (
                        <div style={{ height: 3, borderRadius: 3, background: 'var(--surface-3)', marginBottom: 8 }}>
                          <div style={{ width: `${Math.min(100, Math.max(0, scorePct))}%`, height: '100%', background: 'var(--accent)' }} />
                        </div>
                      )}
                      <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--fg-muted)' }}>
                        {open ? ev.text : `${(ev.text || '').slice(0, 140)}...`}
                      </p>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="chip"
                          style={{ cursor: 'pointer', fontSize: 11 }}
                          onClick={() => setExpandedEv((s) => ({ ...s, [ev.evidence_id]: !open }))}
                        >
                          {open ? 'Collapse' : 'Expand'}
                        </button>
                        <button
                          type="button"
                          className="chip chip-info"
                          style={{ cursor: 'pointer', fontSize: 11 }}
                          onClick={() => openEvidencePdf(ev)}
                        >
                          Open PDF
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {rightTab === 'trace' && (
              <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {(ticket.trace || []).map((tr, i) => (
                  <li key={i} className="card" style={{ padding: 10, background: 'var(--surface-1)' }}>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--accent)' }}>{tr.node}</div>
                    <div style={{ fontSize: 13 }}>{tr.summary}</div>
                    {tr.ts && <div className="mono" style={{ fontSize: 11, color: 'var(--fg-subtle)' }}>{tr.ts}</div>}
                  </li>
                ))}
              </ol>
            )}

            {rightTab === 'a2a' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {a2a.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--fg-muted)' }}>No A2A exchanges recorded.</p>
                ) : (
                  a2a.map((ex, i) => (
                    <details key={i} className="card" style={{ padding: 10, background: 'var(--surface-1)' }}>
                      <summary className="mono" style={{ fontSize: 12, cursor: 'pointer' }}>
                        Exchange #{i + 1} {ex.skill || ''}
                      </summary>
                      <pre className="mono" style={{ fontSize: 11, overflowX: 'auto', margin: '8px 0 0' }}>
                        {JSON.stringify(ex, null, 2)}
                      </pre>
                    </details>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky decision bar */}
      {!decided && (
        <div
          style={{
            position: 'sticky',
            bottom: 12,
            zIndex: 40,
            background: 'rgba(13, 17, 26, 0.92)',
            backdropFilter: 'blur(14px)',
            border: '1px solid var(--hairline-strong)',
            borderRadius: 12,
            padding: 14,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: '1 1 320px' }}>
            <input
              className="input"
              style={{ width: 160, minHeight: 38, padding: '6px 10px' }}
              placeholder="Reviewer name *"
              aria-label="Reviewer name"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
            />
            <input
              className="input"
              style={{ flex: 1, minWidth: 180, minHeight: 38, padding: '6px 10px' }}
              placeholder="Decision note (optional)"
              aria-label="Decision note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={submitting}
              onClick={() => submitDecision('approve')}
            >
              Approve <span className="kbd-chip">A</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              disabled={submitting || !hasEdited}
              onClick={() => submitDecision('edit_approve')}
            >
              Edit & approve <span className="kbd-chip">E</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ borderColor: 'var(--danger-border)', color: 'var(--danger-fg)' }}
              disabled={submitting}
              onClick={() => submitDecision('reject')}
            >
              {rejectConfirm ? 'Confirm reject' : 'Reject'} <span className="kbd-chip">R</span>
            </button>
          </div>

          {decisionError && (
            <div className="field-error" style={{ width: '100%' }} role="alert">
              {decisionError}
            </div>
          )}
        </div>
      )}

      {/* PDF Drawer */}
      {pdfTarget && (
        <>
          <div className="drawer-backdrop" onClick={() => setPdfTarget(null)} aria-hidden="true" />
          <div
            className="drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label={pdfTarget.title}
            data-fx="gesture.drawer"
            style={{
              width: isDesktop ? 'min(760px, 92vw)' : '100vw',
              height: isDesktop ? '100vh' : '82vh',
              top: isDesktop ? 0 : 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 13 }}>
                {pdfTarget.doc_id} · page {pdfTarget.page}
              </span>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 36, padding: '4px 12px' }}
                onClick={() => setPdfTarget(null)}
              >
                Close
              </button>
            </div>
            <iframe
              src={`/api/staff/documents/${encodeURIComponent(pdfTarget.doc_id)}/file#page=${pdfTarget.page}`}
              title={pdfTarget.title}
              style={{ flex: 1, width: '100%', border: '1px solid var(--hairline-strong)', borderRadius: 10 }}
            />
          </div>
        </>
      )}
    </div>
  );
}
