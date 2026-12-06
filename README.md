<!-- Top Wavy Glowing Animated Header -->
<img width="100%" src="https://capsule-render.vercel.app/api?type=waving&color=0:0F172A,50:0EA5E9,100:6366F1&height=120&section=header&animation=twinkling" alt="Top Wavy Header" />

<div align="center">

<!-- Animated Typing Hero Banner -->
<a href="https://github.com/<your-username>/campus-helpdesk-assistant">
  <img src="https://readme-typing-svg.demolab.com?font=Inter&weight=700&size=28&duration=3200&pause=900&color=38BDF8&center=true&vCenter=true&multiline=true&repeat=true&width=820&height=95&lines=Campus+Helpdesk+Assistant+%E2%80%94+GIT;Multi-Agent+RAG+%E2%80%A2+A2A+%E2%80%A2+LangGraph+HITL+%E2%80%A2+n8n" alt="Campus Helpdesk Assistant Animated Banner" />
</a>

<p align="center">
  <strong>Citation-grounded, human-approved multi-agent helpdesk backend for Greenfield Institute of Technology (GIT).</strong>
</p>

<!-- Tech & Status Badges -->
<p align="center">
  <img src="https://img.shields.io/badge/Python-3.11-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.11" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/LangGraph-HITL-1C3C3C?style=for-the-badge&logo=langchain&logoColor=white" alt="LangGraph" />
  <img src="https://img.shields.io/badge/CrewAI-Multi--Agent-FF6B6B?style=for-the-badge" alt="CrewAI" />
  <img src="https://img.shields.io/badge/A2A_SDK-v1.4-6366F1?style=for-the-badge" alt="A2A SDK" />
  <img src="https://img.shields.io/badge/ChromaDB-Hybrid_RAG-F59E0B?style=for-the-badge" alt="ChromaDB" />
  <img src="https://img.shields.io/badge/n8n-Automation-EA4B71?style=for-the-badge&logo=n8n&logoColor=white" alt="n8n" />
  <img src="https://img.shields.io/badge/Eval-16%2F16_PASS-22C55E?style=for-the-badge" alt="Eval 16/16 Pass" />
</p>

<p align="center">
  <a href="#-problem-statement">Problem</a> •
  <a href="#-architecture--agent-roles">Architecture</a> •
  <a href="#-workflow-diagrams">Diagrams</a> •
  <a href="#-rag--conflict-handling">RAG & Conflicts</a> •
  <a href="#-windows-setup--run-order">Setup & Run</a> •
  <a href="#-evidence-checklist">Evidence</a> •
  <a href="#-troubleshooting">Troubleshooting</a>
</p>

</div>

---

## 🎯 Problem Statement

University helpdesks handle high volumes of repetitive policy questions alongside nuanced, conflicting, or exceptional requests (attendance condonation, missed-exam medical re-tests, superseded fee circulars). Answering without strict grounding risks fabricating deadlines or fees, while sending unreviewed automated emails creates academic and compliance risk.

**Campus Helpdesk Assistant** solves this with four non-negotiable guarantees:

> [!IMPORTANT]
> 1. **Zero-Hallucination Grounding**: Every factual claim is backed by retrieved GIT policy PDFs and cited as `[Doc title, section, p.N]`.
> 2. **Deterministic Conflict Resolution**: LLMs may *detect* conflicts, but **code** decides resolution from `data/manifest.yaml` (`resolved_by_supersession` vs `UNRESOLVED_CONFLICT`).
> 3. **Human-in-the-Loop Gate**: LangGraph `interrupt()` pauses every ticket for staff approval (`approve`, `edit_approve`, or `reject`) before any email is dispatched.
> 4. **IMAP Receipt Proof**: SMTP send status is never treated as proof—delivery is verified by polling the recipient inbox over `IMAP4_SSL` and saving headers-only evidence.

---

## 🧠 Architecture & Agent Roles

| Component | Port / Module | Responsibility |
| --- | --- | --- |
| **Enquiry Agent** | `app/agents/enquiry.py` | CrewAI triage agent. Delimits student input inside `<student_enquiry>` as untrusted data, detects prompt-injection attempts, classifies `category`, flags `is_exceptional` / `out_of_scope`, and expands abbreviations (`SEE`, `IA`, `DD`) into 1–3 search queries. |
| **Policy Specialist** | `specialist/server.py` (`:9001`) | Runs as a **standalone A2A Python SDK (`a2a-sdk`) server**. Serves Agent Card at `/.well-known/agent-card.json`, drafts grounded `PolicyAnalysis` with `[E#]` tags via CrewAI, and resolves conflicts deterministically against `data/manifest.yaml`. |
| **Response Reviewer** | `app/agents/reviewer.py` | Runs deterministic pre-checks (valid `[E#]` tags, every numeric/date/currency sentence cited, every number grounded in cited evidence/question, unresolved conflicts surfaced) followed by a sceptical CrewAI auditor checking overpromises and tone. |
| **LangGraph Coordinator** | `app/graph/workflow.py` | Orchestrates `triage → retrieve → specialist ↔ reviewer → evaluate_escalation → human_approval` with `AsyncSqliteSaver` persistence and `interrupt()` / `Command(resume=...)`. |
| **FastAPI Backend** | `app/api/main.py` (`:8000`) | Authenticated REST API (`X-API-Key`), SQLite persistence (`app/db.py`), background workflow execution, 409 duplicate-decision guard, and 3-retry n8n webhook dispatch. |
| **n8n Orchestrator** | `n8n/` (`:5678`, Docker) | Intake webhook (`/webhook/campus-enquiry`), decision dispatch (`/webhook/campus-decision`), Gmail SMTP sending, and `campus_helpdesk_log` Data Table logging. |
| **IMAP Receipt Verifier** | `app/emailcheck.py` | Polls `INBOX` over `IMAP4_SSL` every 5s for `ticket_id` in `Subject`, saves headers-only JSON to `data/email_evidence/<ticket_id>.json`, and sets status `EMAIL_VERIFIED`. |

---

## 🔄 Workflow Diagrams

> Saved standalone in [`docs/workflow_diagram.md`](docs/workflow_diagram.md).

### 1. LangGraph Routing, Revision Loop & Escalation Flowchart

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

### 2. End-to-End Sequence Diagram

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

---

## 📚 RAG & Conflict Handling

### Hybrid RAG & Citation Format
- **Ingestion (`app/rag/ingest.py`)**: Extracts text per page from `data/docs/*.pdf` using PyMuPDF, strips page-1 letterheads and `"Page X of Y"` footers, chunks by numbered clause (`^\d+\.\d+...` / `^[1-9]\s+[A-Z]...`), merges short same-page neighbours (`< 35` words), splits chunks over `220` words with `30`-word overlap, and embeds with `BAAI/bge-small-en-v1.5` (normalized, cosine space) into persistent ChromaDB (`data/chroma`).
- **Retrieval (`app/rag/retriever.py`)**: Per query, fetches **dense top-12** (with BGE query prefix) and **BM25 top-12**, fuses via **Reciprocal Rank Fusion (`RRF_K=60`)**, deduplicates across queries, and returns top `k=6` `Evidence` items (`[E1]`..`[E6]`).
- **Two-Signal `NO_EVIDENCE` Gate**: Triggered if `max_relevance < RELEVANCE_THRESHOLD` (`0.65`) **or** if `max_relevance < 0.72` and key question content words are absent from the top 3 evidence chunks.
- **Citation Expansion**: Specialist drafts use `[E#]` tags; `evaluate_escalation_node` expands them into `[Doc title, section, p.N]` (e.g., `[Academic Regulations Handbook (2024 Edition), §2.1, 2.2, p.2]`).

### Conflict Handling Rules
1. **LLM Detection**: The Policy Specialist flags any pair of evidence chunks giving different values for the same rule in `PolicyAnalysis.conflicts`.
2. **Code Resolution (`specialist/agent.py`)**: `resolve_conflicts()` inspects `data/manifest.yaml` `supersedes` metadata:
   - **Explicit Supersession** → `resolved_by_supersession` + `winning_evidence_id`. The draft states the winning rule and notes the superseded one (e.g., `FIN-2025-11` extending `FIN-2025-09` clause 2 to `31 Oct 2025`).
   - **No Supersession Declared** → `unresolved` + `UNRESOLVED_CONFLICT` escalation. The draft presents both values neutrally and states staff confirmation is underway (e.g., `AR-2024` `75%` vs `ACAD-2025-14` `80%`).

---

## 💻 Windows Setup & Run Order

### 1. Environment & Dependencies
```powershell
pip install uv
uv python install 3.11
uv venv --python 3.11 .venv
uv pip install -r requirements.txt --python .venv\Scripts\python.exe
```

### 2. Configure `.env` & Build Index
```powershell
Copy-Item .env.example .env
# Edit .env with your API key, API_KEY, SPECIALIST_URL=http://127.0.0.1:9001, and Gmail IMAP/App Password
.\.venv\Scripts\python.exe -m app.rag.ingest --rebuild
```
*(If `data/docs/*.pdf` are absent, regenerate them with `.\.venv\Scripts\python.exe scripts\generate_docs.py`.)*

### 3. Docker Desktop & n8n Setup
1. Start **Docker Desktop** on Windows.
2. Launch n8n:
   ```powershell
   docker compose --env-file .env -f n8n/docker-compose.yml up -d
   ```
3. Open `http://localhost:5678`, create **`GIT Helpdesk X-API-Key`** (Header Auth), **`GIT Helpdesk Gmail SMTP`** (SMTP, `smtp.gmail.com:465`, App Password), and Data Table **`campus_helpdesk_log`**, import `n8n/workflows/*.json`, bind credentials + **all five Data Table nodes**, and click **Publish** on both workflows. Full guide: [`docs/n8n_setup.md`](docs/n8n_setup.md).

### 4. Three-Terminal Run Order

> [!CAUTION]
> Always restart the **Policy Specialist** window after any `.env` change (`LLM_MODEL`, `SPECIALIST_URL`, etc.), because it reads `.env` at startup and advertises `SPECIALIST_URL` in its A2A Agent Card.

Launch Terminals 1 & 2 together with [`scripts/run_all.ps1`](scripts/run_all.ps1) or [`scripts/run_all.bat`](scripts/run_all.bat), or run manually:

```powershell
# Terminal 1 — Policy Specialist (:9001)
.\.venv\Scripts\python.exe -m specialist.server

# Terminal 2 — FastAPI Backend (:8000, bound to 0.0.0.0 for Docker n8n)
.\.venv\Scripts\python.exe -m uvicorn app.api.main:app --host 0.0.0.0 --port 8000

# Terminal 3 — n8n (:5678)
docker compose --env-file .env -f n8n/docker-compose.yml up -d
```

Health check: `curl.exe -s http://127.0.0.1:8000/health`

---

## ⚙️ Configuration Reference

<details>
<summary><strong>Click to expand all 22 environment variables (.env)</strong></summary>

| Variable | Default / Example | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | `your-gemini-api-key-here` | Google Gemini API key |
| `GROQ_API_KEY` | `your-groq-api-key-here` | Optional Groq API key (`LLM_MODEL=groq/...`) |
| `LLM_MODEL` | `gemini/gemini-2.5-flash` | CrewAI/LiteLLM model identifier |
| `EMBED_MODEL` | `BAAI/bge-small-en-v1.5` | SentenceTransformers embedding model |
| `CHROMA_DIR` | `data/chroma` | Persistent ChromaDB directory |
| `GRAPH_DB_PATH` | `data/graph_checkpoints.sqlite` | LangGraph `AsyncSqliteSaver` database |
| `APP_DB_PATH` | `data/app.sqlite` | Application enquiries, events, and emails DB |
| `A2A_LOG_PATH` | `logs/a2a_exchange.jsonl` | JSONL log of A2A specialist exchanges |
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

</details>

---

## 📄 Sample Documents & Planted Scenarios

<details>
<summary><strong>Click to expand the 6 GIT policy PDFs and planted test scenarios (data/manifest.yaml)</strong></summary>

| `doc_id` | File | Scenario / Contents |
| --- | --- | --- |
| `AR-2024` | `academic_regulations_handbook_2024.pdf` | 5 pages. Clause `2.1`: **75%** minimum attendance; `2.3`: 65%–74.99% condonation (HoD within 5 working days, Rs 1,000, Principal); `2.4`: <65% detained; IA & SGPA. |
| `ACAD-2025-14` | `circular_ACAD_2025_14.pdf` | 1 page. Clause `1.1`: **80%** minimum attendance for AY 2025-26, **without** superseding `AR-2024` → **planted `UNRESOLVED_CONFLICT`**. |
| `EX-2025` | `examination_rules_2025.pdf` | 4 pages. Hall tickets, ID + non-programmable calculator, revaluation (7 days, Rs 500), supplementary (Rs 800, max 4), `6.x` missed exam due to illness (3 days, medical cert, discretionary) → **planted `EXCEPTIONAL_CASE`**. |
| `FIN-2025-09` | `fee_circular_FIN_2025_09.pdf` | 2 pages. Clause `2`: original tuition due date `15 Oct 2025`; `3`: late fee Rs 100/day capped at Rs 3,000; `4`: online/DD only; `5`: 2 instalments >Rs 50,000 by `30 Nov 2025`. |
| `FIN-2025-11` | `fee_circular_FIN_2025_11.pdf` | 1 page. Explicitly **supersedes `FIN-2025-09` clause 2**, extending deadline to `31 Oct 2025` → **planted `resolved_by_supersession`**. |
| `LIB-2025` | `library_rules_2025.pdf` | 3 pages. UG 4 books/14 days, PG 6/21, Faculty 10/60; Rs 2/day overdue; lost book = replace or 2x cost + Rs 100; reading room 8:30–19:00 (exam period 8:00–22:00). |

Hostel, mess, bus/transport, and scholarships are deliberately absent to test `NO_EVIDENCE` / `OUT_OF_SCOPE`.

</details>

---

## ✅ Evidence Checklist

| Requirement | Artifact / Evidence File |
| --- | --- |
| RAG citations (`[Doc title, section, p.N]`) | [`docs/evidence/eval_results.json`](docs/evidence/eval_results.json), `docs/evidence/demo/{a,d}/enquiry.json` |
| Real A2A exchange | `docs/evidence/demo/*/a2a_exchange.jsonl` |
| Conflict handling (unresolved vs supersession) | `docs/evidence/demo/{b,d}/enquiry.json`, [`docs/evidence/eval_report.md`](docs/evidence/eval_report.md) |
| Staff approval (`approve` / `edit_approve`) | `docs/evidence/demo/{a,b}/decision.json` |
| Staff rejection (neutral referral email) | `docs/evidence/demo/c/decision.json`, `docs/evidence/demo/c/email_evidence.json` |
| Received email (IMAP `Message-ID`) | [`docs/evidence/demo_summary.md`](docs/evidence/demo_summary.md), `docs/evidence/demo/*/email_evidence.json` |
| OpenAPI contract | [`docs/openapi.json`](docs/openapi.json) |
| Screenshots checklist | [`docs/evidence/README.md`](docs/evidence/README.md) |

---

## 🛠️ Troubleshooting

| Issue Encountered | Cause | Resolution |
| --- | --- | --- |
| `open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified` | Docker Desktop is not running | Start **Docker Desktop** on Windows before `docker compose up -d`. |
| A2A timeout or connection refused when `SPECIALIST_URL=http://localhost:9001` | Windows resolves `localhost` to IPv6 `::1` while server binds IPv4 | Set `SPECIALIST_URL=http://127.0.0.1:9001` in `.env` and restart the specialist server. |
| `403 Forbidden` from n8n decision webhook | `_post_n8n_decision_webhook` omitted `X-API-Key` header | Fixed in `app/api/main.py` to send `headers={"X-API-Key": cfg.API_KEY}`; verify n8n Header Auth matches `.env`. |
| `IMAP` verification fails or hangs | `IMAP_HOST` left as placeholder or regular Gmail password used | Set `IMAP_HOST=imap.gmail.com` and use a 16-character Gmail **App Password** with 2FA + IMAP enabled. |
| `AttributeError: module 'email' has no attribute 'parser'` | Missing `import email.parser` / `import email.utils` in `app/emailcheck.py` | Both submodules are explicitly imported in `app/emailcheck.py` and covered by `tests/test_emailcheck.py`. |
| `uvicorn` on `:8000` unreachable from n8n container | Backend bound to `127.0.0.1` instead of `0.0.0.0` | Start backend with `--host 0.0.0.0 --port 8000` so `host.docker.internal:8000` reaches it. |

---

## Frontend (Staff and Student Web UI)

Next.js 15 + React 19 App Router application in `Frontend/`. It proxies all backend requests through server-side Next.js route handlers (`app/api/**`), keeping `X-API-Key` strictly on the server and never exposing it to the browser.

- **Pages:** Student **Ask** page (`/ask`), ticket **Track** page (`/track` and `/track/[ticket]`), **Policy Library** (`/knowledge`), and password-protected **Staff Console** (`/staff`: approval queue, approve/edit/reject, email delivery verification, A2A exchange viewer, PDF documents, tickets table, and insights charts).
- **Run steps (Windows PowerShell):**
  ```powershell
  cd Frontend
  copy .env.local.example .env.local
  # Fill HELPDESK_API_URL=http://127.0.0.1:8000, HELPDESK_API_KEY (same as backend API_KEY), STAFF_PASSCODE, SESSION_SECRET
  npm install
  npm run dev   # -> http://localhost:3000
  ```
  Note: the backend (`:8000`), specialist (`:9001`), and n8n (`:5678`) must already be running.
- **Screenshots (`Frontend/docs/screens/`):**

| Landing (`/`) | Student Ask (`/ask`) | Ticket Tracker (`/track`) |
| :---: | :---: | :---: |
| ![Landing](Frontend/docs/screens/home-1440.png) | ![Ask](Frontend/docs/screens/ask-1440.png) | ![Track](Frontend/docs/screens/track-1440.png) |

| Policy Library (`/knowledge`) | Staff Queue (`/staff`) | Staff Insights (`/staff/insights`) |
| :---: | :---: | :---: |
| ![Knowledge](Frontend/docs/screens/knowledge-1440.png) | ![Staff Queue](Frontend/docs/screens/staff-queue-1440.png) | ![Staff Insights](Frontend/docs/screens/staff-insights-1440.png) |

- **Security note:** Demo-grade single-passcode staff auth (`httpOnly` HMAC-SHA256 cookie), with a 5 req/min per-IP rate limit on public enquiries.

---

## 📌 Known Limitations

- **Free-tier LLM quotas**: Gemini free tier and Groq on-demand (`200,000` TPD per model) can hit rate limits during batch evaluation; `scripts/run_eval.py` supports `--resume`, `--only`, and `--max-cases` with immediate TPD stop.
- **Single-node SQLite**: `APP_DB_PATH` and `GRAPH_DB_PATH` use SQLite (`check_same_thread=False`), suitable for single-instance deployment and local demos rather than multi-worker horizontal scaling.

---

<div align="center">
  <sub>Built for <strong>Greenfield Institute of Technology (GIT)</strong> • Multi-Agent RAG + A2A + LangGraph + n8n</sub>
</div>

<!-- Bottom Wavy Glowing Animated Footer -->
<img width="100%" src="https://capsule-render.vercel.app/api?type=waving&color=0:6366F1,50:0EA5E9,100:0F172A&height=120&section=footer&animation=twinkling" alt="Bottom Wavy Footer" />
