PRODUCT
A multi-agent RAG helpdesk for a FICTIONAL demo college, "Greenfield Institute of Technology", answering attendance, exam, fee and library questions from six policy PDFs. A student submits a question; agents (Enquiry Agent, Policy Specialist over A2A, Response Reviewer) draft a cited answer; conflicts and unsupported cases are escalated; STAFF approve, edit or reject; only then is an email sent and its arrival verified in the inbox. Two audiences: students (public) and staff (passcode). Always label the institution as a demo/fictional.

ART DIRECTION (pre-approved: do not propose options, do not wait)
"Trust layer": dark, precise, calm authority. Engine concept glass-dark in the family of Linear, with Vercel-style mesh in the hero only. Read ONLY style-recipes/linear.md and vercel-mesh.md from the web-design-engineer skill, adapt, do not copy.
- Palette: glass-dark tokens. ONE accent (sky #7dd3fc) on under 5% of pixels. Status colours (ok, warn, danger, info) only on status chips, conflict panels and charts, each at least 4.5:1 contrast on its surface.
- Type via DESIGN-SPEC.json overrides.type: Manrope for display (weight 500) and body; JetBrains Mono for ticket ids, citation chips, clause numbers, keyboard chips; tabular numerals. No Google Fonts.
- Shape: radius max 16, 1px hairline borders, near-zero shadows (light comes from the hero mesh). Dark only (color-scheme: dark).
- Never: emoji, stock photos, purple-pink gradients, bouncy springs, glow on text, radius above 16, generic SaaS hero.
- Motion: ease-out expo cubic-bezier(.16,1,.3,1); 150-200ms hovers; 500-800ms scroll reveals; nothing loops except the aurora and the marquee. prefers-reduced-motion = final static state; low-tier devices get CSS fallbacks.

ENGINE SETUP (follow AGENTS.md)
1. At the workspace root: npm install.
2. Create helpdesk-web/ as a Next.js 15.5 + React 19 App Router app in JavaScript/JSX, installing the engine from a packed tarball exactly like examples/next-app. The example's scripts use mkdir -p and mv, which fail on Windows: write cross-platform Node scripts (pack-engine, fonts).
3. node scripts/install-skills.mjs --target=.agent/skills --adapters=gsap,blurText,gesture,lenis,scrollfx,shader --features=perf,a11y,routes,react,taste,art-direction,scroll-craft,motion-principles --strict, then npm run skills:check with the spec. No 3d or other groups.
4. DESIGN-SPEC.json from glass-dark plus the overrides above; npm run design -- build (fonts into public/fonts). Layout follows examples/next-app: tokens CSS, font preload, a client Motion module with MotionProvider and SmoothScroll, and TransitionLink for EVERY internal link.
5. Adapters allowed: gsap (ScrollTrigger for pinned/scrubbed sequences only), blurText, lenis, scrollfx (reveal, parallax, progress), tilt.card, marquee.ticker, cursor, loader.intro, shader.aurora (hero only, with CSS fallback), gesture.drawer. No scene3d.

BACKEND CONTRACT (FastAPI at http://127.0.0.1:8000: use the IPv4 literal, "localhost" breaks on this Windows machine)
X-API-Key header on everything except /health. helpdesk-web/contract/openapi.json is the reference; if it disagrees with the running backend, the running backend wins. Never invent fields.
GET /health -> {status, specialist_reachable, specialist_name, chroma_chunks}
POST /enquiries?wait=false {student_name, student_email, question, channel} -> 202 {ticket_id, status, escalation_reasons, summary}
GET /enquiries?status=&limit= -> [{ticket_id, student_name, student_email, question, channel, category, status, escalation_reasons, created_at, updated_at, decision}]
GET /enquiries/{id} -> summary fields + enquiry_analysis{category, retrieval_queries, is_exceptional, exceptional_reason, out_of_scope, injection_detected}, evidence[{evidence_id, chunk_id, doc_id, title, doc_type, issue_date, page, section, text, score, rrf_score, citation_label}], conflicts[{topic, parameter, positions[{value, evidence_id}], explanation, resolution: pending|resolved_by_supersession|unresolved, winning_evidence_id, superseded_evidence_ids}], draft, final_answer, review_issues[{type, detail, quote}], escalation_reasons, confidence, citations[], trace[{ts, node, summary}], decision, decided_by, decision_note, decided_at, email_status{sent_at, verified, message_id, received_at}|null
GET /approvals/pending -> [{ticket_id, student_name, student_email, question, category, status, escalation_reasons, draft, confidence, created_at, updated_at}]
POST /enquiries/{id}/decision {decision: approve|edit_approve|reject, edited_answer?, reviewer_name (required), note} -> {ticket_id, status, decision, final_answer, n8n_notified, n8n_error}; a second decision gives 409
POST /enquiries/{id}/verify-email {wait_seconds} -> {found, message_id, from, subject, received_at, evidence_path}
GET /stats -> {total_enquiries, by_status{}, by_escalation_reason{}, by_category{}, average_time_to_approval_seconds}
GET /documents (manifest: doc_id, title, doc_type, categories, issue_date, effective_from, issuing_authority, supersedes[{doc_id, clauses}]); GET /documents/{doc_id}/file (PDF); GET /a2a/exchanges?ticket_id=
Statuses: RECEIVED, PROCESSING, AWAITING_APPROVAL, APPROVED, REJECTED, EMAILED, EMAIL_VERIFIED, FAILED.
Escalation codes: NO_EVIDENCE, UNRESOLVED_CONFLICT, EXCEPTIONAL_CASE, REVIEW_FAILED, LOW_CONFIDENCE, OUT_OF_SCOPE.

ARCHITECTURE RULES
- The browser never sees the API key. All calls go through Next.js route handlers (app/api/**) that call the backend server-side with env HELPDESK_API_URL and HELPDESK_API_KEY. Create .env.local.example with placeholders; .env.local is git-ignored. Do not ask me for the key in chat.
- Public handlers: POST /api/enquiries (validate name 2-80 chars, valid email, question 10-1000 chars; in-memory rate limit 5 per minute per IP because the LLM quota is small; channel "web"); GET /api/track/[ticket] returning ONLY {ticket_id, status, stages, created_at, updated_at, emailDelivered:boolean} (never email, draft, evidence or answer); GET /api/health -> {online:boolean}; GET /api/documents and /api/documents/[id]/file.
- Staff handlers under /api/staff/** (queue, tickets, ticket detail, decision, verify-email, stats, a2a, documents) behind a signed httpOnly cookie session: POST /api/staff/login compares the passcode (env STAFF_PASSCODE) in constant time; cookie = HMAC with env SESSION_SECRET using Node crypto only; 8h expiry; middleware protects /staff/* and /api/staff/*. This is demo-grade, say so in the README.
- Backend offline: designed offline state, never fake or hard-code data. Every list has skeleton, empty and error states. Poll with backoff and pause when the tab is hidden.

FACTS (strict, see AGENTS.md)
Create helpdesk-web/FACTS.json starting from FACTS.jk-draft.json (keep its verified person.* entries). Add these as verified, source type "document", ref "Campus Helpdesk Assistant backend project", date 2026-12-05:
project.name = Campus Helpdesk Assistant; project.institution = Greenfield Institute of Technology, a fictional college used for this demo; project.assignment = Agentic AI, Assignment 2: multi-agent systems with RAG (source type user); project.agents = Enquiry Agent, Policy Specialist, Response Reviewer; project.stack = CrewAI, LangGraph, A2A, n8n, ChromaDB, FastAPI; project.docs = six policy documents covering attendance, examinations, fees and library rules; project.codes = NO_EVIDENCE, UNRESOLVED_CONFLICT, EXCEPTIONAL_CASE, REVIEW_FAILED, LOW_CONFIDENCE, OUT_OF_SCOPE; project.rule.citations = Every factual claim in an answer is backed by retrieved evidence and cited with document, section and page.; project.rule.approval = Staff approve, edit or reject every answer before any email is sent.; project.rule.conflict = If two documents disagree the conflict is flagged; it is resolved only when one document explicitly supersedes the other, otherwise it goes to staff with both values shown.; project.rule.injection = Text typed by a student is treated as data, never as instructions.; project.rule.email = Delivery is verified by reading the receiving inbox, not only by trusting the send step.
Add project.eval.score as status unverified (TODO: fill from docs/evidence/eval_results.json after the backend evaluation).
Implement helpdesk-web/lib/facts.js (server-only) with fact(id): returns the value only if verified, otherwise throws naming the id; pass values to client components as props. Check what jks-engine exports; if its facts helpers are not exported, write a tiny wrapper, do not copy engine internals. strictFacts applies to public marketing pages. Live backend numbers may appear only in the staff console and /knowledge (data, not claims). Public pages show the status pill in words only ("Agents online" / "Offline").

SCOPE OF THIS PROMPT (foundation only)
- Global shell: glass nav (scroll-progress hairline, sliding active indicator, mobile gesture.drawer menu), footer ("Demo institution (fictional)", credit from person facts, status pill), custom cursor (fine pointer only, data-cursor labels, never blocks text selection or inputs), intro loader (max 1.2s, skippable, once per session), View Transitions on every navigation, 404 and error pages, skip link, visible focus rings.
- An internal /kit page (noindex) showing tokens, type scale, buttons (solid white and ghost), chips (status, escalation, citation, keyboard), tilt+spotlight cards, inputs, skeleton, empty/error states, toast, drawer, marquee.
- The route handlers and session described above, with unit tests.
- Port rules: you may run the Next server on port 3000 or 3200; never start, stop or touch ports 8000, 9001 or 5678 (I run the backend).
- Checks: npm test, next build, node scripts/e2e-next.mjs --url=<server>, node scripts/audit.mjs --url=<server>. Report real results including failures. Write helpdesk-web/README.md (run, env, scripts).
