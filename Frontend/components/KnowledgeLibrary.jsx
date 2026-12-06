'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Fx } from 'jks-engine/react';

export default function KnowledgeLibrary({ institution }) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [offline, setOffline] = useState(false);
  const [category, setCategory] = useState('all');
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [connectors, setConnectors] = useState([]);

  const gridRef = useRef(null);
  const cardRefs = useRef(new Map());

  const fetchDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    setOffline(false);
    try {
      const res = await fetch('/api/documents', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setOffline(res.status === 503 || Boolean(data?.offline));
        setError(data?.error || `Backend returned ${res.status}`);
        setDocs([]);
      } else {
        setDocs(Array.isArray(data) ? data : (data?.documents || []));
      }
    } catch {
      setOffline(true);
      setError('Unable to reach /api/documents.');
      setDocs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocs();
  }, [fetchDocs]);

  const categories = useMemo(() => {
    const set = new Set();
    for (const d of docs) {
      if (Array.isArray(d.categories)) {
        for (const c of d.categories) set.add(c);
      }
    }
    return ['all', ...Array.from(set)];
  }, [docs]);

  const filteredDocs = useMemo(() => {
    if (category === 'all') return docs;
    return docs.filter((d) => Array.isArray(d.categories) && d.categories.includes(category));
  }, [docs, category]);

  // Build SVG connectors from superseding doc -> superseded doc
  const computeConnectors = useCallback(() => {
    const gridEl = gridRef.current;
    if (!gridEl) {
      setConnectors([]);
      return;
    }
    const gridRect = gridEl.getBoundingClientRect();
    const lines = [];

    for (const doc of filteredDocs) {
      if (!Array.isArray(doc.supersedes) || doc.supersedes.length === 0) continue;
      const fromEl = cardRefs.current.get(doc.doc_id);
      if (!fromEl) continue;

      for (const sup of doc.supersedes) {
        const targetId = typeof sup === 'string' ? sup : sup?.doc_id;
        if (!targetId) continue;
        const toEl = cardRefs.current.get(targetId);
        if (!toEl) continue;

        const r1 = fromEl.getBoundingClientRect();
        const r2 = toEl.getBoundingClientRect();
        const x1 = r1.left - gridRect.left + r1.width / 2;
        const y1 = r1.top - gridRect.top + r1.height / 2;
        const x2 = r2.left - gridRect.left + r2.width / 2;
        const y2 = r2.top - gridRect.top + r2.height / 2;

        const clauses = Array.isArray(sup?.clauses) && sup.clauses.length > 0
          ? `supersedes clause ${sup.clauses.join(', ')}`
          : 'supersedes';

        lines.push({
          key: `${doc.doc_id}->${targetId}`,
          x1,
          y1,
          x2,
          y2,
          mx: (x1 + x2) / 2,
          my: (y1 + y2) / 2,
          label: clauses,
        });
      }
    }
    setConnectors(lines);
  }, [filteredDocs]);

  useEffect(() => {
    computeConnectors();
    const ro = new ResizeObserver(() => computeConnectors());
    if (gridRef.current) ro.observe(gridRef.current);
    window.addEventListener('resize', computeConnectors);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', computeConnectors);
    };
  }, [computeConnectors]);

  useEffect(() => {
    if (!selectedDoc) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setSelectedDoc(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedDoc]);

  return (
    <div className="container" style={{ padding: '56px 24px 88px', display: 'flex', flexDirection: 'column', gap: 28 }}>
      <header>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <span className="chip chip-info">POLICY LIBRARY</span>
          <span className="chip">{institution}</span>
        </div>
        <Fx
          as="h1"
          fx="blurText"
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 500,
            fontSize: 'clamp(1.9rem, 4vw, 2.8rem)',
            letterSpacing: '-0.02em',
            margin: '0 0 10px',
          }}
        >
          Policy documents & supersession
        </Fx>
        <p style={{ color: 'var(--fg-muted)', margin: 0, maxWidth: '62ch' }}>
          Live manifest from the backend repository. Select any document to inspect its PDF and supersession metadata.
        </p>
      </header>

      {/* Category filter chips */}
      {!loading && !error && docs.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Filter by category">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`chip chip-lift ${category === cat ? 'chip-info' : ''}`}
              style={{ cursor: 'pointer', minHeight: 34 }}
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }} aria-busy="true">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="card">
              <div className="skeleton" style={{ height: 14, width: '35%', marginBottom: 12 }} />
              <div className="skeleton" style={{ height: 20, width: '80%', marginBottom: 10 }} />
              <div className="skeleton" style={{ height: 14, width: '55%' }} />
            </div>
          ))}
        </div>
      )}

      {/* Error / offline state */}
      {!loading && error && (
        <div className="card card-lg" style={{ borderColor: 'var(--danger-border)' }}>
          <span className="chip chip-danger" style={{ marginBottom: 12 }}>
            {offline ? 'Backend offline' : 'Failed to load'}
          </span>
          <h2 style={{ fontSize: 18, fontWeight: 500, margin: '0 0 8px' }}>
            Policy manifest unavailable
          </h2>
          <p style={{ color: 'var(--fg-muted)', fontSize: 14, margin: '0 0 16px' }}>{error}</p>
          <button type="button" className="btn btn-ghost" onClick={fetchDocs}>
            Retry
          </button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && filteredDocs.length === 0 && (
        <div className="card card-lg">
          <span className="chip" style={{ marginBottom: 10 }}>Empty</span>
          <p style={{ color: 'var(--fg-muted)', margin: 0 }}>
            No policy documents match the selected category.
          </p>
        </div>
      )}

      {/* Document grid + SVG supersession connectors */}
      {!loading && !error && filteredDocs.length > 0 && (
        <div ref={gridRef} style={{ position: 'relative' }}>
          {connectors.length > 0 && (
            <svg
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
                zIndex: 0,
                overflow: 'visible',
              }}
            >
              <defs>
                <marker id="sup-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                  <path d="M0,0 L8,4 L0,8 Z" fill="rgba(125, 211, 252, 0.7)" />
                </marker>
              </defs>
              {connectors.map((c) => (
                <g key={c.key}>
                  <line
                    x1={c.x1}
                    y1={c.y1}
                    x2={c.x2}
                    y2={c.y2}
                    stroke="rgba(125, 211, 252, 0.45)"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                    markerEnd="url(#sup-arrow)"
                  />
                  <rect
                    x={c.mx - 64}
                    y={c.my - 11}
                    width="128"
                    height="22"
                    rx="6"
                    fill="#0d111a"
                    stroke="rgba(125, 211, 252, 0.35)"
                  />
                  <text
                    x={c.mx}
                    y={c.my + 4}
                    textAnchor="middle"
                    fill="#7dd3fc"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                  >
                    {c.label}
                  </text>
                </g>
              ))}
            </svg>
          )}

          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: 18,
            }}
          >
            {filteredDocs.map((doc) => (
              <button
                key={doc.doc_id}
                ref={(el) => {
                  if (el) cardRefs.current.set(doc.doc_id, el);
                  else cardRefs.current.delete(doc.doc_id);
                }}
                type="button"
                onClick={() => setSelectedDoc(doc)}
                className="card card-spotlight"
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  viewTransitionName: `doc-${doc.doc_id}`,
                }}
                data-cursor="Open PDF"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="chip chip-info">{doc.doc_id}</span>
                  {doc.doc_type && <span className="chip">{doc.doc_type}</span>}
                </div>

                <h2 style={{ fontSize: 17, fontWeight: 500, margin: 0, color: 'var(--fg)' }}>
                  {doc.title}
                </h2>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(doc.categories || []).map((cat) => (
                    <span key={cat} className="chip">{cat}</span>
                  ))}
                </div>

                <div style={{ marginTop: 'auto', fontSize: 12, color: 'var(--fg-muted)', display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span className="mono">{doc.issue_date}</span>
                  <span>{doc.issuing_authority}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PDF & Metadata Drawer */}
      {selectedDoc && (
        <>
          <div className="drawer-backdrop" onClick={() => setSelectedDoc(null)} aria-hidden="true" />
          <div
            className="drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label={selectedDoc.title}
            data-fx="gesture.drawer"
            style={{ width: 'min(760px, 95vw)', viewTransitionName: `doc-${selectedDoc.doc_id}` }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="chip chip-info">{selectedDoc.doc_id}</span>
                <span style={{ fontWeight: 500, fontSize: 16 }}>{selectedDoc.title}</span>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 36, padding: '6px 12px' }}
                onClick={() => setSelectedDoc(null)}
              >
                Close
              </button>
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12, color: 'var(--fg-muted)' }}>
              {selectedDoc.doc_type && <span>Type: {selectedDoc.doc_type}</span>}
              {selectedDoc.issue_date && <span className="mono">Issued: {selectedDoc.issue_date}</span>}
              {selectedDoc.effective_from && <span className="mono">Effective: {selectedDoc.effective_from}</span>}
              {selectedDoc.issuing_authority && <span>Authority: {selectedDoc.issuing_authority}</span>}
            </div>

            <iframe
              src={`/api/documents/${encodeURIComponent(selectedDoc.doc_id)}/file`}
              title={selectedDoc.title}
              style={{
                flex: 1,
                width: '100%',
                minHeight: 420,
                border: '1px solid var(--hairline-strong)',
                borderRadius: 10,
                background: '#0d111a',
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}
