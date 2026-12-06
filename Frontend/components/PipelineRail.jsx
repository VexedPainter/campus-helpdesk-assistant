'use client';

export default function PipelineRail({ data, showTimestamps = false }) {
  if (!data) {
    return (
      <div className="card card-lg" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span className="chip">Awaiting submission</span>
        <h2 style={{ fontSize: 18, fontWeight: 500, margin: 0 }}>Pipeline rail</h2>
        <p style={{ color: 'var(--fg-muted)', fontSize: 14, margin: 0 }}>
          Submit a question to watch each checkpoint update in real time.
        </p>
      </div>
    );
  }

  const stages = Array.isArray(data.stages) ? data.stages : [];
  const status = data.status;

  return (
    <div className="card card-lg" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span className="chip chip-info">{data.ticket_id}</span>
        <span
          className={`chip ${
            status === 'EMAIL_VERIFIED' || status === 'APPROVED'
              ? 'chip-ok'
              : status === 'FAILED'
                ? 'chip-danger'
                : status === 'AWAITING_APPROVAL'
                  ? 'chip-warn'
                  : 'chip-info'
          }`}
        >
          {status}
        </span>
      </div>

      {status === 'REJECTED' && (
        <div className="card" style={{ padding: 14, background: 'var(--surface-1)' }}>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--fg)' }}>
            Your enquiry was forwarded to the relevant office.
          </p>
        </div>
      )}

      {status === 'FAILED' && (
        <div className="card" style={{ padding: 14, borderColor: 'var(--danger-border)', background: 'var(--danger-bg)' }}>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--danger-fg)' }}>
            We could not complete this request right now. Please try again later.
          </p>
        </div>
      )}

      {status === 'EMAIL_VERIFIED' && (
        <div className="card" style={{ padding: 14, borderColor: 'var(--ok-border)', background: 'var(--ok-bg)' }}>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--ok-fg)' }}>
            Check your inbox; the subject contains your ticket id.
          </p>
        </div>
      )}

      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column' }}>
        {stages.map((st, idx) => {
          const isLast = idx === stages.length - 1;
          return (
            <li key={st.id} style={{ display: 'flex', gap: 14, alignItems: 'stretch' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 16 }}>
                <span
                  className={st.active ? 'rail-dot-active' : ''}
                  aria-hidden="true"
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    marginTop: 4,
                    flexShrink: 0,
                    background: st.done
                      ? 'var(--ok-fg)'
                      : st.active
                        ? 'var(--accent)'
                        : 'var(--surface-3)',
                    border: `1px solid ${st.done ? 'var(--ok-fg)' : st.active ? 'var(--accent)' : 'var(--hairline-strong)'}`,
                  }}
                />
                {!isLast && (
                  <span
                    aria-hidden="true"
                    style={{
                      width: 2,
                      flex: 1,
                      minHeight: 22,
                      marginBlock: 3,
                      background: st.done ? 'var(--ok-fg)' : 'var(--hairline)',
                      transition: 'background-color 280ms var(--ease-expo)',
                    }}
                  />
                )}
              </div>

              <div style={{ paddingBottom: isLast ? 0 : 14, flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: st.active || st.done ? 500 : 400, color: st.done || st.active ? 'var(--fg)' : 'var(--fg-muted)' }}>
                  {st.label}
                </div>
                {showTimestamps && st.ts && (
                  <div className="mono" style={{ fontSize: 11, color: 'var(--fg-subtle)' }}>
                    {new Date(st.ts).toLocaleString()}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
