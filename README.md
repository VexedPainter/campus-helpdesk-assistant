# Campus Helpdesk Assistant (Greenfield Institute of Technology)

A multi-agent, citation-grounded RAG backend for **Greenfield Institute of Technology (GIT)** handling student enquiries on **attendance, examinations, tuition fees, and library rules**, with deterministic policy conflict resolution, remote A2A specialist delegation, LangGraph human-in-the-loop approval, n8n orchestration, and IMAP email delivery verification.

---

## 1. Problem Statement

University helpdesks receive high volumes of repetitive policy questions alongside ambiguous, conflicting, or exceptional requests (e.g., attendance condonation, missed-exam medical re-tests, superseded circulars). Answering without strict grounding risks fabricating fees or deadlines, while sending unreviewed automated emails risks legal and academic compliance errors.

This backend ensures:
- Every factual claim is grounded in official GIT policy PDFs and cited as `[Doc title, section, p.N]`.
- Conflicting regulations are resolved deterministically from `data/manifest.yaml` (never guessed by an LLM), or escalated to staff when unresolved.
- No email is ever sent without explicit human staff approval, and delivery is verified via IMAP headers rather than trusting SMTP send status alone.

---

## 2. Agent Roles

| Component | Role & Responsibility |
| --- | --- |
| **Enquiry Agent** (`app/agents/enquiry.py`) | CrewAI triage agent. Delimits student text inside `<student_enquiry>` as untrusted data, detects prompt-injection attempts, classifies `category`, flags `is_exceptional` / `out_of_scope`, and expands abbreviations (`SEE`, `IA`, `DD`) into 1–3 self-contained retrieval queries. |
| **Policy Specialist** (`specialist/server.py`, `:9001`) | Runs as a **separate A2A Python SDK (`a2a-sdk`) server**. Receives `{ticket_id, question, category, today, evidence, revision_feedback}`, drafts a grounded `PolicyAnalysis` with `[E#]` tags via CrewAI, and runs deterministic manifest-based conflict resolution in code. |
| **Response Reviewer** (`app/agents/reviewer.py`) | Runs deterministic pre-checks (valid `[E#]` tags, every numeric/date/currency sentence cited, every number grounded in cited evidence/question, unresolved conflicts surfaced) followed by a sceptical CrewAI auditor checking overpromises, tone, and completeness. |
| **LangGraph Coordinator** (`app/graph/workflow.py`) | Orchestrates state across `triage → retrieve → specialist ↔ reviewer → evaluate_escalation → human_approval` with `AsyncSqliteSaver` persistence and `interrupt()` / `Command(resume=...)` human-in-the-loop gating. |

---

## 3. Architecture

- **FastAPI Backend (`:8000`, `app/api/main.py`)**: Authenticated REST API (`X-API-Key`), SQLite persistence (`app/db.py`), LangGraph runtime, and n8n webhook dispatcher.
- **Standalone A2A Specialist (`:9001`, `specialist/server.py`)**: Serves Agent Card at `/.well-known/agent-card.json` and JSON-RPC at `/`; exchanges logged to `logs/a2a_exchange.jsonl`.
- **Hybrid RAG (`app/rag/`)**: PyMuPDF clause chunking + persistent ChromaDB (`BAAI/bge-small-en-v1.5`) + BM25 fused via Reciprocal Rank Fusion (RRF).
- **n8n (`:5678`, Docker)**: Intake webhook (`/webhook/campus-enquiry`), decision dispatch webhook (`/webhook/campus-decision`), Gmail SMTP sending, and `campus_helpdesk_log` Data Table logging.
- **IMAP Receipt Verifier (`app/emailcheck.py`)**: Polls the test inbox over `IMAP4_SSL`, extracts headers only (never storing passwords), writes `data/email_evidence/<ticket_id>.json`, and marks `EMAIL_VERIFIED`.

---

## 4. LangGraph Workflow Flowchart

```mermaid
flowchart TD
    START(["START"]) --> triage["triage_node (CrewAI Enquiry Agent)"]
    triage --> retrieve["retrieve_node (Hybrid RAG: Dense + BM25 + RRF)"]
    retrieve --> route_ret{"OUT_OF_SCOPE or NO_EVIDENCE?"}

    route_ret -- "Yes" --> esc_no_ev["escalate_no_evidence_node"]
    esc_no_ev --> hitl["human_approval_node (LangGraph interrupt)"]

    route_ret -- "No" --> specialist["specialist_node (A2A :9001 Policy Specialist + Manifest Resolver)"]
    specialist --> reviewer["reviewer_node (Deterministic Pre-checks + CrewAI Reviewer)"]
    reviewer --> route_rev{"verdict == revise AND revisions <= MAX_REVISIONS?"}

    route_rev -- "Yes" --> specialist
    route_rev -- "No" --> eval_esc["evaluate_escalation_node (Assign 6 Escalation Codes)"]

    eval_esc --> codes["Codes: NO_EVIDENCE, UNRESOLVED_CONFLICT, EXCEPTIONAL_CASE, REVIEW_FAILED, LOW_CONFIDENCE, OUT_OF_SCOPE"]
    codes --> hitl
    hitl -- "Command(resume=approve | edit_approve | reject)" --> DONE(["END"])
```

---

## 5. End-to-End Sequence Diagram

```mermaid
sequenceDiagram
    actor Student
    participant n8n_Intake as "n8n Intake (:5678)"
    participant Backend as "FastAPI Backend (:8000)"
    participant LangGraph as "LangGraph + SqliteSaver"
    participant Enquiry as "CrewAI Enquiry Agent"
    participant RAG as "Hybrid RAG (Chroma + BM25)"
    participant Specialist as "A2A Policy Specialist (:9001)"
    participant Reviewer as "Response Reviewer"
    actor Staff as "Staff Reviewer"
    participant n8n_Dispatch as "n8n Dispatch (:5678)"
    participant SMTP as "Gmail SMTP"
    participant IMAP as "IMAP SSL Verifier"

    Student->>n8n_Intake: POST /webhook/campus-enquiry (X-API-Key)
    n8n_Intake->>Backend: POST /enquiries?wait=true (X-API-Key)
    Backend->>LangGraph: ainvoke(initial_state, thread_id=ticket_id)
    LangGraph->>Enquiry: analyze_enquiry(question)
    Enquiry-->>LangGraph: EnquiryAnalysis (category, queries, flags)
    LangGraph->>RAG: retrieve(queries, k=6)
    RAG-->>LangGraph: Evidence [E1..E6] + max_relevance
    LangGraph->>Specialist: A2A JSON-RPC send_message(SpecialistRequest)
    Specialist-->>LangGraph: PolicyAnalysis + manifest conflict resolution
    LangGraph->>Reviewer: review_response(question, evidence, analysis)
    Reviewer-->>LangGraph: ReviewVerdict (approve / revise / escalate)
    LangGraph-->>Backend: interrupt() -> AWAITING_APPROVAL
    Backend-->>n8n_Intake: {ticket_id, status: AWAITING_APPROVAL}
    n8n_Intake-->>Student: {ticket_id, status}

    Staff->>Backend: GET /approvals/pending
    Staff->>Backend: POST /enquiries/{ticket_id}/decision
    Backend->>LangGraph: ainvoke(Command(resume=decision))
    LangGraph-->>Backend: APPROVED / REJECTED + final_answer
    Backend->>n8n_Dispatch: POST N8N_DECISION_WEBHOOK_URL (X-API-Key, 3 retries)
    n8n_Dispatch->>SMTP: Send approved / edited / neutral referral email
    n8n_Dispatch->>Backend: POST /enquiries/{ticket_id}/email-status (EMAILED)
    n8n_Dispatch->>Backend: POST /enquiries/{ticket_id}/verify-email (wait_seconds=90)
    Backend->>IMAP: Poll INBOX every 5s for ticket_id in Subject
    IMAP-->>Backend: Headers-only match + Message-ID -> EMAIL_VERIFIED
    Backend-->>n8n_Dispatch: {found: true, message_id}
    n8n_Dispatch->>n8n_Dispatch: Update campus_helpdesk_log Data Table
```

(Both diagrams are also saved in [docs/workflow_diagram.md](docs/workflow_diagram.md).)

---

## 6. RAG Design & Citation Format

- **Ingestion (`app/rag/ingest.py`)**: Reads `data/manifest.yaml`, extracts page text via PyMuPDF, strips page-1 letterheads and repeating `"Page X of Y"` footers, chunks by numbered clause (`^\d+\.\d+...` / `^[1-9]\s+[A-Z]...`), merges short same-page neighbours (`< 35` words), splits chunks over `220` words with `30`-word overlap, and embeds with `BAAI/bge-small-en-v1.5` (normalized, cosine space) into persistent ChromaDB (`data/chroma`).
- **Retrieval (`app/rag/retriever.py`)**: Per query, fetches **dense top-12** (with BGE query prefix) and **BM25 top-12**, fuses rankings via **Reciprocal Rank Fusion (`RRF_K=60`)**, deduplicates across queries, and returns top `k=6` `Evidence` items (`[E1]`..`[E6]`).
- **Two-Signal `NO_EVIDENCE` Gate**: Triggered if `max_relevance < RELEVANCE_THRESHOLD` (`0.65`) **or** if `max_relevance < 0.72` and key question content words are absent from the top 3 evidence chunks.
- **Citation Format**: Specialist drafts use `[E#]` tags audited by deterministic pre-checks; `evaluate_escalation_node` expands every `[E#]` into `[Doc title, section, p.N]` (e.g., `[Academic Regulations Handbook (2024 Edition), §2.1, 2.2, p.2]`).

---

## 7. Conflict Handling Rules

1. **Detection**: The Policy Specialist LLM flags any pair of evidence chunks giving different values for the same rule in `PolicyAnalysis.conflicts`.
2. **Deterministic Resolution (`specialist/agent.py`, `resolve_conflicts`)**: Code inspects `data/manifest.yaml` `supersedes` entries (never LLM guessing):
   - If one document's manifest entry explicitly supersedes the other's document (and matching clause), resolution is **`resolved_by_supersession`** with `winning_evidence_id`. The answer states the winning value and mentions the superseded rule.
   - Otherwise, resolution is **`unresolved`**, the draft states both values neutrally and notes staff confirmation, and **`UNRESOLVED_CONFLICT`** is added to `escalation_reasons`.

---

## 8. Setup on Windows

1. **Install `uv` and Python 3.11**:
   ```powershell
   pip install uv
   uv python install 3.11
   uv venv --python 3.11 .venv
   .\.venv\Scripts\python.exe --version
   ```
2. **Install dependencies**:
   ```powershell
   uv pip install -r requirements.txt --python .venv\Scripts\python.exe
   ```
3. **Configure `.env`**:
   ```powershell
   Copy-Item .env.example .env
   ```
   Fill in your LLM key (`GEMINI_API_KEY` or `GROQ_API_KEY`), `API_KEY`, `SPECIALIST_URL=http://127.0.0.1:9001`, and dedicated test Gmail `IMAP_HOST=imap.gmail.com`, `IMAP_USER`, `IMAP_PASSWORD` (16-character Gmail App Password), and `TEST_INBOX_ADDRESS`.
4. **Build the ChromaDB vector index**:
   ```powershell
   .\.venv\Scripts\python.exe -m app.rag.ingest --rebuild
   ```
   *(If `data/docs/*.pdf` are missing, generate them first with `.\.venv\Scripts\python.exe scripts\generate_docs.py`.)*
5. **Start Docker Desktop & n8n**:
   - Ensure **Docker Desktop** is running.
   - Start n8n:
     ```powershell
     docker compose --env-file .env -f n8n/docker-compose.yml up -d
     ```
6. **Configure n8n UI (`http://localhost:5678`)**:
   - Create Header Auth credential **`GIT Helpdesk X-API-Key`** (`Name: X-API-Key`, `Value: <API_KEY>`).
   - Create SMTP credential **`GIT Helpdesk Gmail SMTP`** (`smtp.gmail.com`, port `465` SSL/TLS, Gmail address + App Password).
   - Create Data Table **`campus_helpdesk_log`** (`ticket_id`, `time`, `student_email`, `category`, `status`, `escalation_reasons`, `alert_note`).
   - Import `n8n/workflows/campus_enquiry_intake.json` and `n8n/workflows/campus_decision_dispatch.json` (tested exported copies are in `n8n/exported/`), bind credentials and **all five Data Table nodes** by hand, and click **Publish** on both workflows. See [docs/n8n_setup.md](docs/n8n_setup.md) for full details.

---

## 9. Run Order (Three Terminals)

> [!IMPORTANT]
> Always restart the **Policy Specialist** terminal after any `.env` change (such as `LLM_MODEL` or `SPECIALIST_URL`), because it reads `.env` at startup and advertises `SPECIALIST_URL` in its A2A Agent Card.

Run in this order (or launch Terminals 1 & 2 together using `scripts\run_all.ps1` or `scripts\run_all.bat`):

1. **Terminal 1 — Policy Specialist (`:9001`)**:
   ```powershell
   .\.venv\Scripts\python.exe -m specialist.server
   ```
2. **Terminal 2 — FastAPI Backend (`:8000`, bound to `0.0.0.0` so Docker n8n can reach it)**:
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn app.api.main:app --host 0.0.0.0 --port 8000
   ```
3. **Terminal 3 — n8n (`:5678`)**:
   ```powershell
   docker compose --env-file .env -f n8n/docker-compose.yml up -d
   ```

Verify health: `curl.exe -s http://127.0.0.1:8000/health`

---

## 10. Configuration Reference (`.env`)

| Variable | Default / Example | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | `your-gemini-api-key-here` | Google Gemini API key |
| `GROQ_API_KEY` | `your-groq-api-key-here` | Optional Groq API key (when `LLM_MODEL=groq/...`) |
| `LLM_MODEL` | `gemini/gemini-2.5-flash` | CrewAI/LiteLLM model ID |
| `EMBED_MODEL` | `BAAI/bge-small-en-v1.5` | SentenceTransformers embedding model |
| `CHROMA_DIR` | `data/chroma` | Persistent ChromaDB directory |
| `GRAPH_DB_PATH` | `data/graph_checkpoints.sqlite` | LangGraph `AsyncSqliteSaver` database |
| `APP_DB_PATH` | `data/app.sqlite` | Application enquiries, events, and emails DB |
| `A2A_LOG_PATH` | `logs/a2a_exchange.jsonl` | JSONL log of A2A requests/responses |
| `BACKEND_URL` | `http://localhost:8000` | Backend base URL |
| `SPECIALIST_URL` | `http://127.0.0.1:9001` | A2A specialist URL (use `127.0.0.1` on Windows) |
| `API_KEY` | `replace-with-shared-api-key` | Shared secret for `X-API-Key` header |
| `CORS_ORIGINS` | `http://localhost:3000,...,http://localhost:8000` | Allowed frontend/n8n CORS origins |
| `N8N_DECISION_WEBHOOK_URL` | `http://localhost:5678/webhook/campus-decision` | Production n8n decision webhook URL |
| `IMAP_HOST` | `imap.gmail.com` | IMAP SSL host for email verification |
| `IMAP_USER` | `your-test-account@gmail.com` | Dedicated test Gmail address |
| `IMAP_PASSWORD` | `your-16-char-app-password` | Gmail 16-char App Password |
| `TEST_INBOX_ADDRESS` | `your-test-account@gmail.com` | Monitored test recipient address |
| `REQUIRE_APPROVAL_FOR_ALL` | `true` | Require staff approval for every ticket |
| `RELEVANCE_THRESHOLD` | `0.65` | Minimum cosine score for `NO_EVIDENCE` check |
| `LOW_CONFIDENCE_THRESHOLD` | `0.6` | Triggers `LOW_CONFIDENCE` escalation |
| `MAX_REVISIONS` | `2` | Max specialist–reviewer revision loops |
| `TODAY_OVERRIDE` | `2025-10-10` | Fixed ISO date used as "today" for demo deadlines |

---

## 11. Sample Documents & Planted Scenarios (`data/manifest.yaml`)

| `doc_id` | File | Scenario / Contents |
| --- | --- | --- |
| `AR-2024` | `academic_regulations_handbook_2024.pdf` | 5 pages. Clause `2.1`: **75%** minimum attendance; `2.3`: 65%–74.99% condonation (HoD within 5 working days, Rs 1,000, Principal); `2.4`: <65% detained; IA & SGPA. |
| `ACAD-2025-14` | `circular_ACAD_2025_14.pdf` | 1 page. Clause `1.1`: **80%** minimum attendance for AY 2025-26, **without** superseding `AR-2024` → **planted `UNRESOLVED_CONFLICT`**. |
| `EX-2025` | `examination_rules_2025.pdf` | 4 pages. Hall tickets, ID + non-programmable calculator, revaluation (7 days, Rs 500), supplementary (Rs 800, max 4), `6.x` missed exam due to illness (3 days, medical cert, discretionary) → **planted `EXCEPTIONAL_CASE`**. |
| `FIN-2025-09` | `fee_circular_FIN_2025_09.pdf` | 2 pages. Clause `2`: original tuition due date `15 Oct 2025`; `3`: late fee Rs 100/day capped at Rs 3,000; `4`: online/DD only; `5`: 2 instalments >Rs 50,000 by `30 Nov 2025`. |
| `FIN-2025-11` | `fee_circular_FIN_2025_11.pdf` | 1 page. Explicitly **supersedes `FIN-2025-09` clause 2**, extending deadline to `31 Oct 2025` → **planted `resolved_by_supersession`**. |
| `LIB-2025` | `library_rules_2025.pdf` | 3 pages. UG 4 books/14 days, PG 6/21, Faculty 10/60; Rs 2/day overdue; lost book = replace or 2x cost + Rs 100; reading room 8:30–19:00 (exam period 8:00–22:00). |

Hostel, mess, bus/transport, and scholarships are deliberately absent to test `NO_EVIDENCE` / `OUT_OF_SCOPE`.

---

## 12. Evidence Checklist

| Requirement | Artifact / Evidence File |
| --- | --- |
| RAG citations (`[Doc title, section, p.N]`) | `docs/evidence/eval_results.json`, `docs/evidence/demo/a/enquiry.json`, `docs/evidence/demo/d/enquiry.json` |
| Real A2A exchange | `docs/evidence/demo/*/a2a_exchange.jsonl`, `logs/a2a_exchange.jsonl` |
| Conflict handling (unresolved vs supersession) | `docs/evidence/demo/b/enquiry.json`, `docs/evidence/demo/d/enquiry.json`, `docs/evidence/eval_report.md` |
| Staff approval (`approve` / `edit_approve`) | `docs/evidence/demo/a/decision.json`, `docs/evidence/demo/b/decision.json` |
| Staff rejection (neutral referral email) | `docs/evidence/demo/c/decision.json`, `docs/evidence/demo/c/email_evidence.json` |
| Received email (IMAP `Message-ID`) | `docs/evidence/demo_summary.md`, `docs/evidence/demo/*/email_evidence.json` |
| OpenAPI contract | `docs/openapi.json` |
| Screenshots checklist | See [docs/evidence/README.md](docs/evidence/README.md) |

---

## 13. Troubleshooting

| Issue Encountered | Cause | Resolution |
| --- | --- | --- |
| `open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified` | Docker Desktop is not running | Start **Docker Desktop** on Windows before `docker compose up -d`. |
| A2A timeout or connection refused when `SPECIALIST_URL=http://localhost:9001` | Windows resolves `localhost` to IPv6 `::1` while server binds IPv4 | Set `SPECIALIST_URL=http://127.0.0.1:9001` in `.env` and restart the specialist server. |
| `403 Forbidden` from n8n decision webhook | `_post_n8n_decision_webhook` omitted `X-API-Key` header | Fixed in `app/api/main.py` to send `headers={"X-API-Key": cfg.API_KEY}` and verify n8n Header Auth matches `.env`. |
| `IMAP` verification fails or hangs | `IMAP_HOST` left as placeholder or regular Gmail password used | Set `IMAP_HOST=imap.gmail.com` and use a 16-character Gmail **App Password** with 2FA + IMAP enabled. |
| `AttributeError: module 'email' has no attribute 'parser'` | Missing `import email.parser` / `import email.utils` in `app/emailcheck.py` | Both submodules are explicitly imported in `app/emailcheck.py` and covered by `tests/test_emailcheck.py`. |
| `uvicorn` on `:8000` unreachable from n8n container | Backend bound to `127.0.0.1` instead of `0.0.0.0` | Start backend with `--host 0.0.0.0 --port 8000` so `host.docker.internal:8000` reaches it. |

---

## 14. Known Limitations

- **Free-tier LLM quotas**: Both Gemini free tier and Groq on-demand (`200,000` TPD per model) can hit rate limits under heavy batch evaluation; `scripts/run_eval.py` supports `--resume`, `--only`, and `--max-cases` with immediate TPD stop.
- **No frontend UI in this phase**: Staff approvals and enquiry submission are currently exercised via FastAPI endpoints, `scripts/seed_pending.py`, and n8n webhooks (`CORS_ORIGINS` is pre-configured for upcoming frontend ports).
- **Single-node SQLite**: `APP_DB_PATH` and `GRAPH_DB_PATH` use SQLite (`check_same_thread=False`), suitable for single-instance deployment and local demos rather than multi-worker horizontal scaling.
