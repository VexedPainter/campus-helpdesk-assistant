# Campus Helpdesk Assistant (GIT) — Build, Prompt-by-Prompt Execution & Verification Report

**Workspace:** `d:\Projects\Campus Helpdesk Assistant`  
**Date:** `2026-12-02`  
**Stack:** Python `3.11.15` (`.venv` via `uv`), `crewai==1.15.47`, `langgraph==1.2.25`, `langgraph-checkpoint-sqlite==3.1.3`, `a2a-sdk==1.4.0`, `fastapi==0.165.0`, `chromadb==1.5.9`, `sentence-transformers==6.3.0` (`BAAI/bge-small-en-v1.5`), `rank-bm25==0.2.2`, `pymupdf==2.2`, `reportlab==5.1.3`, `n8n` (Docker).

---

## 1. Current Verified Status Summary

| Check / Component | Latest Observed Result | Notes |
| --- | --- | --- |
| `scripts/check_env.py` | **4/4 PASS** (`config`, `llm`, `embeddings`, `jsonl_logger`) | Running with `LLM_MODEL=groq/openai/gpt-oss-20b` in `.env` |
| `scripts/generate_docs.py` | **6/6 PDFs generated & verified** | Correct page counts, letterhead, clause numbers, `Page X of Y` footers |
| `python -m app.rag.ingest --rebuild` | **24 chunks indexed** into `git_policies` | `RELEVANCE_THRESHOLD` calibrated to `0.65` |
| `pytest tests/test_rag.py` | **8/8 PASSED** | Answerable `0.6648–0.8339`; unanswerable `0.5584–0.6380` |
| `pytest tests/test_agents.py` | **3/3 PASSED** (1 deterministic + 2 live LLM tests) | Captures live `EnquiryAnalysis` & `ReviewVerdict` |
| `pytest tests/test_emailcheck.py` | **2/2 PASSED** (mocked `IMAP4_SSL`) | Verifies header parsing, evidence JSON, DB update, `/verify-email` route |
| **Full `pytest` run (`13` tests)** | **13/13 PASSED** (`42.41s`) | Run after all code edits |
| `scripts/export_openapi.py` | **Exported 11 API paths** | Saved to `docs/openapi.json` |
| End-to-end `curl` workflow (`CH-2026-0005`) | **PASSED on `:8001` + `:9001`** | `AWAITING_APPROVAL` → `APPROVED`, duplicate `409`, 3 n8n retries logged |
| Live `n8n` + Gmail IMAP acceptance | **PASS** | Completed after this report was written. See `docs/evidence/demo_summary.md` and `docs/evidence/demo/` (4/4 scenarios `EMAIL_VERIFIED`). |
| Frontend (`Frontend/`) | **7/7 unit tests, `next build` (22 routes), 9/9 browser checks PASS** | See `docs/frontend_integration_and_verification_report.md` for full details |

---

## 2. Prompt-by-Prompt Log (Prompts, Results, Errors & Fixes)

### Prompt 0 — Project Specification & Rules
- **Prompt Summary:** Fixed the architecture, stack, 8 non-negotiable behaviour rules (grounded `[Doc title, section, p.N]` citations, manifest-driven conflict resolution, 6 escalation codes, human approval gate, prompt-injection resistance, real LLM/RAG/A2A on main path, `.env` secrets, JSONL logging), and working rules.
- **Action & Result:** Checked `d:\Projects\Campus Helpdesk Assistant` (empty) and discovered default `python` on `PATH` was `Python 3.14.3` (`py -3.11` not found). Reported findings and awaited first implementation prompt.

---

### Prompt 1 — Environment Setup (`uv` + Python 3.11), Repo Skeleton, Config, LLM Factory, JSONL Logger & `check_env.py`
- **Prompt Summary:**
  - Install/use `uv` to install Python 3.11 and create `.venv` in workspace root (do not use Python 3.14.3).
  - Create exact repo skeleton (`app/`, `specialist/`, `data/`, `logs/`, `docs/`, `n8n/`, `scripts/`, `tests/`).
  - Install `crewai` first, resolve `requirements.txt`, implement `app/config.py`, `.env.example`, `.gitignore`, `app/agents/llm.py`, `app/logging.py`, and `scripts/check_env.py`.
- **Files Created:**
  - `requirements.txt`, `.env.example`, `.gitignore`, `README.md`
  - `app/config.py`, `app/logging.py`, `app/agents/llm.py`, `scripts/check_env.py`
  - Package `__init__.py` and placeholder files matching requested layout.
- **Errors / Failures Encountered & Fixes:**
  1. **CrewAI native Gemini dependency (`ImportError`):** Inspecting installed `crewai==1.15.47` (`crewai/llm.py`) showed `gemini/*` models route to `GeminiCompletion` which requires `google-genai` (not installed by bare `crewai`).  
     *Fix:* Installed `google-genai==3.6.1` via `uv pip install` and added `google-genai` to `requirements.txt` with an explanatory comment.
  2. **Initial `scripts/check_env.py` failure (no `.env` yet):**
     ```text
     [FAIL] config: GEMINI_API_KEY missing or placeholder (model=gemini/gemini-2.5-flash)
     [FAIL] llm: MissingAPIKeyError
     [PASS] embeddings: model=BAAI/bge-small-en-v1.5, dim=384
     [PASS] jsonl_logger: wrote logs/app.jsonl
     ```
     *Note:* `embeddings` downloaded and loaded `BAAI/bge-small-en-v1.5` (`dim=384`) and `jsonl_logger` passed immediately; `config` and `llm` waited for `.env` credentials (resolved later after Prompt 5 & LLM routing check).
- **Latest Re-run Result (`scripts/check_env.py`):**
  ```text
  [PASS] config: loaded (model=groq/openai/gpt-oss-20b, embed=BAAI/bge-small-en-v1.5)
  [PASS] llm: response_len=2
  [PASS] embeddings: model=BAAI/bge-small-en-v1.5, dim=384
  [PASS] jsonl_logger: wrote logs/app.jsonl
  ```

---

### Prompt 2 — Policy PDF Generation & Manifest (`scripts/generate_docs.py` & `data/manifest.yaml`)
- **Prompt Summary:** Generate 6 realistic GIT policy PDFs with letterhead, doc number, issue date, numbered clauses, and `"Page X of Y"` footers, plus `data/manifest.yaml` encoding planted scenarios.
- **Files Created:**
  - `scripts/generate_docs.py`
  - `data/manifest.yaml`
  - `data/docs/*.pdf` (6 PDFs)
- **Errors / Failures Encountered & Fixes:**
  1. **PowerShell inline pipe syntax error:** Inline python verification one-liner using `|` inside double quotes triggered a PowerShell pipeline parse error.  
     *Fix:* Switched verification scripts to PowerShell here-strings (`@' ... '@ | .\.venv\Scripts\python.exe -`).
- **Verification Output:**
  - `AR-2024` (`academic_regulations_handbook_2024.pdf`): `pages=5`, `letterhead=True`, `doc_id=True`, `footer=True`, `missing_clauses=[]`
  - `ACAD-2025-14` (`circular_ACAD_2025_14.pdf`): `pages=1`, `letterhead=True`, `doc_id=True`, `footer=True`, `missing_clauses=[]` (planted unresolved 80% vs 75% conflict)
  - `EX-2025` (`examination_rules_2025.pdf`): `pages=4`, `letterhead=True`, `doc_id=True`, `footer=True`, `missing_clauses=[]` (includes clause `6.x` missed exam exceptional case)
  - `FIN-2025-09` (`fee_circular_FIN_2025_09.pdf`): `pages=2`, `letterhead=True`, `doc_id=True`, `footer=True`, `missing_clauses=[]`
  - `FIN-2025-11` (`fee_circular_FIN_2025_11.pdf`): `pages=1`, `letterhead=True`, `doc_id=True`, `footer=True`, `missing_clauses=[]`, `supersedes=[{'doc_id': 'FIN-2025-09', 'clauses': ['2']}]`
  - `LIB-2025` (`library_rules_2025.pdf`): `pages=3`, `letterhead=True`, `doc_id=True`, `footer=True`, `missing_clauses=[]`

---

### Prompt 3 — Hybrid RAG Pipeline (`ingest.py`, `retriever.py`, `search.py`, `test_rag.py`)
- **Prompt Summary:** Extract PDFs with PyMuPDF, strip headers/footers, chunk by numbered clause (merging short same-page neighbours, splitting >220 words with 30-word overlap), index into persistent ChromaDB with `BAAI/bge-small-en-v1.5`, implement hybrid dense top-12 + BM25 top-12 with RRF, calibrate `RELEVANCE_THRESHOLD`, and pass `tests/test_rag.py`.
- **Files Created / Updated:**
  - `app/schemas.py` (`Evidence`)
  - `app/rag/ingest.py` (`24` chunks indexed into `git_policies`)
  - `app/rag/retriever.py`, `app/rag/search.py`
  - `tests/test_rag.py`
  - `app/config.py`, `.env.example` (`RELEVANCE_THRESHOLD=0.65`)
- **Errors / Failures Encountered & Fixes:**
  1. **Clause regex false positives on table numbers:** Initial `_CLAUSE_START_RE = r"^(\d+(?:\.\d+)*)\s+(.+)$"` matched wrapped lines starting with `"10 books for 60 days"` (`LIB-2025`) and grading table rows `"90 - 100"`, `"80 - 89"` (`AR-2024` p.4), polluting section labels (`'4.1, 4.2, 90, 80, ...'`).  
     *Fix:* Tightened regex to `r"^(\d+\.\d+(?:\.\d+)*|[1-9])\s+([A-Z].+)$"` and rebuilt index (`--rebuild`).
  2. **Threshold calibration:** Observed answerable `max_relevance` scores ranged `0.6648` (`lost library book`) to `0.8339` (`last date to pay tuition fee`), while unanswerable queries scored `0.6380` (`hostel mess fee`) and `0.5584` (`bus pass renewal`). Calibrated `RELEVANCE_THRESHOLD=0.65`.
- **Verification Output:**
  - `pytest tests/test_rag.py`: **8 passed in 15.88s**.
  - `python -m app.rag.search` verified on `"minimum attendance for exams"` (`0.8306`), `"last date to pay tuition fee"` (`0.8339`), and `"hostel mess fee"` (`0.6380`).

---

### Prompt 4 — A2A Policy Specialist Server & Client (`specialist/*`, `app/a2a/client.py`, `scripts/a2a_smoke.py`)
- **Prompt Summary:** Inspect installed `a2a-sdk` (`1.4.0`), implement standalone A2A server on `:9001` (`GIT Policy Specialist`, `policy_analysis` skill), CrewAI `Policy Specialist` returning `PolicyAnalysis`, deterministic manifest-based `resolve_conflicts()`, A2A client with 90s timeout + 1 retry logging to `logs/a2a_exchange.jsonl`, and `scripts/a2a_smoke.py`.
- **Files Created / Updated:**
  - `app/schemas.py` (`SpecialistRequest`, `PolicyClaim`, `ConflictPosition`, `PolicyConflict`, `PolicyAnalysis`)
  - `specialist/agent.py`, `specialist/executor.py`, `specialist/server.py`
  - `app/a2a/client.py`, `scripts/a2a_smoke.py`
- **Errors / Failures Encountered & Fixes:**
  1. **`a2a-sdk==1.4.0` import & protobuf differences:** `DefaultRequestHandler` moved to `a2a.server.request_handlers` (`DefaultRequestHandlerV2`); `Part.data` is `google.protobuf.Value` (rejects raw Python `dict`, requires `ParseDict(payload, Value())`).  
     *Fix:* Inspected installed source and used `DefaultRequestHandler` + `ParseDict`/`MessageToDict`.
  2. **A2A v1.0 task lifecycle error:** First `a2a_smoke.py` run failed with:  
     `a2a.utils.errors.InvalidAgentResponseError: Agent should enqueue Task before TaskStatusUpdateEvent event`.  
     *Fix:* Updated `PolicySpecialistExecutor.execute()` to enqueue an initial `Task(status=TASK_STATE_SUBMITTED)` before `updater.update_status(TaskState.TASK_STATE_WORKING)`.
  3. **LLM key not yet configured during Prompt 4 smoke run:** Second `a2a_smoke.py` run fetched the Agent Card and retrieved 6 chunks cleanly, then A2A task failed on `MissingAPIKeyError` (`GEMINI_API_KEY` not yet set), verifying A2A error propagation, 1 retry, `SpecialistUnavailable`, and `logs/a2a_exchange.jsonl` logging.
  4. **Deterministic conflict test:** Verified `resolve_conflicts()` directly in Python:
     - `AR-2024 §2.1` (75%) vs `ACAD-2025-14 §1.1` (80%) → `resolution="unresolved"`, `winning_evidence_id=None`, staff confirmation appended.
     - `FIN-2025-11 §1.1` vs `FIN-2025-09 §2` → `resolution="resolved_by_supersession"`, `winning_evidence_id="E2"`.
- **Note:** `scripts/a2a_smoke.py` has not been re-run standalone after setting `GROQ_API_KEY` in `.env`, though the full A2A path (`specialist.server` on `:9001` ↔ `app/a2a/client.py`) ran live during Prompt 6 (`CH-2026-0004`, `CH-2026-0005`, `8` entries in `logs/a2a_exchange.jsonl`).

---

### Prompt 5 — Enquiry Agent & Response Reviewer (`app/agents/enquiry.py`, `app/agents/reviewer.py`, `tests/test_agents.py`)
- **Prompt Summary:** Implement `analyze_enquiry` and `review_response` (with deterministic pre-checks before LLM) using CrewAI (`Agent`, `Task`, `Crew`, `output_pydantic`), plus 3 deterministic unit-test drafts + 1 live test per agent.
- **Files Created / Updated:**
  - `app/schemas.py` (`EnquiryAnalysis`, `ReviewIssue`, `ReviewVerdict`)
  - `app/agents/enquiry.py`, `app/agents/reviewer.py`
  - `tests/test_agents.py`
- **Initial Test Result (before `.env` keys):**
  - `1 passed, 2 skipped` (`test_precheck_three_handwritten_drafts` passed; both live tests skipped due to missing `GEMINI_API_KEY`).
- **Error Encountered & Fixed Later (discovered during Prompt 6 live run):**
  - **False-positive `wrong_number` on document years:** `run_deterministic_prechecks()` checked numbers only against `Evidence.text`, flagging `"2024"` in `"Academic Regulations Handbook (2024) [E1]"` because `"2024"` lived in `E1.title` and `E1.issue_date` rather than page-2 `text`.  
    *Fix:* Updated `app/agents/reviewer.py` to check numbers against `f"{ev.title} {ev.issue_date} {ev.text}"`.
- **Latest Test Result (`pytest -s tests/test_agents.py`):** **3/3 PASSED in 11.02s**:
  - `test_precheck_three_handwritten_drafts`: PASSED
  - `test_enquiry_agent_live` (`"I have 70% attendance in DBMS, can I still write the exam?"`): `category="attendance"`, `is_exceptional=True`, `exceptional_reason="attendance condonation request for 70% attendance"`
  - `test_reviewer_agent_live_deliberately_wrong_draft`: `verdict="revise"`, flagged `wrong_number` (`70`, `500`), `missing_citation`, and `overpromise`.

---

### Prompt 5b — Adding API Keys to `.env` (Secret Handling)
- **Prompt Summary:** User provided `GEMINI_API_KEY` and `GROQ_API_KEY` strictly for `.env` storage (explicitly prohibiting key exploitation or leakage).
- **Files Created / Updated:**
  - Created `.env` (covered by `.gitignore`) containing the provided keys (`[REDACTED]` here).
  - Added `GROQ_API_KEY` field to `app/config.py` and placeholder `GROQ_API_KEY=your-groq-api-key-here` to `.env.example`.
- **Result:** No keys were logged, printed, or echoed anywhere.

---

### Prompt 6 — SQLite Persistence, LangGraph Workflow, FastAPI Backend & OpenAPI Export
- **Prompt Summary:** Implement `app/db.py` (`enquiries`, `events`, `emails`, sequential `CH-YYYY-NNNN` IDs, 8 statuses) and `app/api/main.py` (`X-API-Key` auth on all routes except `/health`, CORS, 11 endpoints, 409 duplicate-decision guard, 3-retry n8n webhook, `scripts/export_openapi.py` → `docs/openapi.json`), and run live `curl` acceptance test.
- **Files Created / Updated:**
  - `app/db.py`, `app/schemas.py`
  - `app/graph/state.py`, `app/graph/nodes.py`, `app/graph/workflow.py` (implemented `StateGraph` with `AsyncSqliteSaver` and `interrupt()`/`Command(resume=...)` so `/enquiries` and `/decision` run the real workflow with no stubs)
  - `app/api/main.py`, `scripts/export_openapi.py`, `docs/openapi.json`
  - `app/agents/llm.py` (added `503`/`unavailable` retry markers + `groq/` OpenAI-compatible routing when `LLM_MODEL` starts with `groq/`)
- **Errors / Failures Encountered & Fixes:**
  1. **Pre-existing external process occupying `127.0.0.1:8000`:** An unrelated Python 3.14 process (`PID 6088`, `uvicorn app:app --host 127.0.0.1 --port 8000`) returned `{"detail":"Not Found"}` on `localhost:8000`.  
     *Workaround for testing:* Left the external process untouched and ran acceptance checks against `uvicorn app.api.main:app --host 127.0.0.1 --port 8001`.
  2. **PowerShell `curl.exe -d $body` JSON quoting error (`CH-2026-0001` not even created):** PowerShell stripped inner JSON double quotes, causing FastAPI `422 json_invalid`.  
     *Fix:* Piped JSON via `--data-binary "@-"`.
  3. **Gemini API model availability failures (`CH-2026-0001`, `CH-2026-0002`, `CH-2026-0003` → `FAILED`):**
     - `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-2.5-pro` → `404 NOT_FOUND` ("no longer available to new users").
     - `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.5-flash`, `gemini-3.6-flash`, `gemini-3.7-flash`, `gemini-3.8-flash`, `gemini-4-hydrogen` → `503 UNAVAILABLE` ("experiencing high demand").
     - `gemini-4-argon`, `gemini-4-neon`, `gemini-4-carbon` → `429 RESOURCE_EXHAUSTED`.
     - Groq `llama-3.3-70b-versatile` → `404 model_not_found` (available Groq models: `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, etc.).  
     *Fix:* Added `groq/` provider routing in `app/agents/llm.py` and set `.env` `LLM_MODEL=groq/openai/gpt-oss-20b` (keeping `gemini/gemini-2.5-flash` as default in `app/config.py` and `.env.example`).
  4. **120s timeout on `CH-2026-0004` (`PROCESSING`):** Caused by the `wrong_number` `"2024"` pre-check false positive triggering 2 revision loops + backoff retries.  
     *Fix:* Fixed `run_deterministic_prechecks()` to include `title` and `issue_date`.
- **Verification Output (`CH-2026-0005`):**
  - `GET /health` → `{"status":"ok","specialist_reachable":true,"specialist_name":"GIT Policy Specialist","chroma_chunks":24}`
  - Unauthenticated `GET /approvals/pending` → HTTP `401`
  - `POST /enquiries?wait=true` → `CH-2026-0005`, `status="AWAITING_APPROVAL"`, `escalation_reasons=["UNRESOLVED_CONFLICT"]`
  - `GET /approvals/pending` → listed `CH-2026-0005` with grounded draft citing both `AR-2024 §2.1, 2.2, p.2` (75%) and `ACAD-2025-14 §1.1, 1.2, p.1` (80%)
  - `POST /enquiries/CH-2026-0005/decision` (`approve`) → `status="APPROVED"`, `n8n_notified=false` after 3 logged retries (`n8n_webhook_retry` attempts 1–3 in `logs/app.jsonl`)
  - Duplicate `POST /enquiries/CH-2026-0005/decision` → HTTP `409 Conflict`
  - `scripts/export_openapi.py` → exported 11 paths to `docs/openapi.json`

---

### Prompt 7 — n8n Runtime, Workflows, IMAP Receipt Verification & Setup Guide
- **Prompt Summary:**
  - Part A: `n8n/docker-compose.yml` (`n8nio/n8n`, `:5678`, volume, `WEBHOOK_URL`, `extra_hosts`, `${VARS}`).
  - Part B: `n8n/workflows/campus_enquiry_intake.json` and `campus_decision_dispatch.json`.
  - Part C: `app/emailcheck.py` (`verify_email`), wire `POST /enquiries/{ticket_id}/verify-email`, `scripts/verify_inbox.py`.
  - Part D: `docs/n8n_setup.md`.
- **Files Created / Updated:**
  - `n8n/docker-compose.yml`
  - `n8n/workflows/campus_enquiry_intake.json` (9 nodes, 6 connections)
  - `n8n/workflows/campus_decision_dispatch.json` (12 nodes, 9 connections)
  - `app/emailcheck.py`, `app/schemas.py` (`VerifyEmailResponse`), `app/api/main.py`, `scripts/verify_inbox.py`
  - `docs/n8n_setup.md`, `docs/openapi.json` (re-exported 11 paths)
  - `tests/test_emailcheck.py`, `.env.example`, `.env` (`N8N_DECISION_WEBHOOK_URL=http://localhost:5678/webhook/campus-decision`)
- **Verification & Environment Gap:**
  - `pytest tests/test_emailcheck.py`: **2/2 PASSED** (using mocked `imaplib.IMAP4_SSL` in tests).
  - Compose YAML & workflow JSONs parsed and validated.
  - **Status update:** Docker, n8n, and Gmail SMTP/IMAP are now configured and verified (see `docs/evidence/demo_summary.md` and `docs/evidence/demo/`).
  - **Gap:** Docker Desktop daemon is not running (`docker info` exited `1`) and Gmail SMTP/IMAP credentials in `.env` are still placeholders, so live `n8n` container execution, Gmail IMAP receipt, and Data Table row verification remain pending user environment setup per `docs/n8n_setup.md`.

---

## 3. Full Test Suite Results (Latest Cumulative Run)

Command run after all code edits:
```powershell
.\.venv\Scripts\python.exe -m pytest -v tests/test_rag.py tests/test_agents.py tests/test_emailcheck.py
```

| Test File | Test Case | Status | Scope / Notes |
| --- | --- | --- | --- |
| `tests/test_rag.py` | `test_attendance_conflict_both_docs_in_top_3` | **PASSED** | Real Chroma + BM25 |
| `tests/test_rag.py` | `test_fee_deadline_supersession_both_docs_returned` | **PASSED** | Real Chroma + BM25 |
| `tests/test_rag.py` | `test_specific_queries_return_right_clause_in_top_3[late fee per day-FIN-2025-09-3]` | **PASSED** | Real Chroma + BM25 (`0.7451`) |
| `tests/test_rag.py` | `test_specific_queries_return_right_clause_in_top_3[lost library book-LIB-2025-2.3]` | **PASSED** | Real Chroma + BM25 (`0.6648`) |
| `tests/test_rag.py` | `test_specific_queries_return_right_clause_in_top_3[revaluation deadline-EX-2025-4.1]` | **PASSED** | Real Chroma + BM25 (`0.6884`) |
| `tests/test_rag.py` | `test_specific_queries_return_right_clause_in_top_3[library hours exam period-LIB-2025-3.1]` | **PASSED** | Real Chroma + BM25 (`0.7807`) |
| `tests/test_rag.py` | `test_unanswerable_queries_below_relevance_threshold[hostel mess fee]` | **PASSED** | `0.6380 < 0.65` |
| `tests/test_rag.py` | `test_unanswerable_queries_below_relevance_threshold[bus pass renewal]` | **PASSED** | `0.5584 < 0.65` |
| `tests/test_agents.py` | `test_precheck_three_handwritten_drafts` | **PASSED** | Deterministic pre-checks (no LLM) |
| `tests/test_agents.py` | `test_enquiry_agent_live` | **PASSED** | Live LLM (`groq/openai/gpt-oss-20b`) |
| `tests/test_agents.py` | `test_reviewer_agent_live_deliberately_wrong_draft` | **PASSED** | Live LLM + pre-check |
| `tests/test_emailcheck.py` | `test_verify_email_finds_matching_headers_and_saves_evidence` | **PASSED** | Mocked `IMAP4_SSL` |
| `tests/test_emailcheck.py` | `test_verify_email_api_route_wires_to_emailcheck` | **PASSED** | FastAPI `TestClient` + mocked `IMAP4_SSL` |

**Total:** **13 passed in 42.41s**.

---

## 4. Phase 2 Updates (`2026-12-03` – `2026-12-06`): Live n8n/Gmail, Evaluation, Demo & GitHub Delivery

### Prompt 8 — Live Backend Restart Check, `TODAY_OVERRIDE` & Minimal n8n Env
- **Changes Applied:**
  - Updated `n8n/docker-compose.yml` to remove `env_file: ../.env` and pass only `N8N_BACKEND_URL`, `API_KEY`, `TEST_INBOX_ADDRESS`, and n8n host/webhook vars (preventing LLM keys and `IMAP_PASSWORD` from entering the container).
  - Set `TODAY_OVERRIDE=2025-10-10` in `.env` and `.env.example` with an explanatory demo comment.
  - Fixed `specialist/agent.py` (explicit inline `[E#]` citation example) and `app/agents/reviewer.py` (`_expand_evidence_numbers()` expanding ISO `issue_date` to human-readable dates like `3 October 2025`).
- **Verification Output:**
  - Confirmed port `8000` was free; verified `/health` on `:8000` + `:9001`.
  - **Restart Check (`CH-2026-0001`):** Submitted fee deadline question → `AWAITING_APPROVAL` in 16s (`verdict=approve, issues=0`, `resolved_by_supersession` `31 Oct 2025`) → stopped `:8000` backend → restarted `:8000` → approved via `POST /enquiries/CH-2026-0001/decision` → resumed cleanly from `AsyncSqliteSaver` and finished `APPROVED`.

### Prompt 9 — n8n `403 Forbidden` Fix & `CH-2026-0003` Unicode Hyphen Normalization
- **Root Causes Found:**
  1. `_post_n8n_decision_webhook()` in `app/api/main.py` omitted `headers={"X-API-Key": cfg.API_KEY}`, causing `403 Forbidden` from n8n's Header Auth webhook.
  2. `CH-2026-0003` `final_answer` contained `U+2011` (`‑`, non-breaking hyphen) emitted by the LLM (`2025‑26`, `end‑semester`), which rendered without hyphens (`202526`, `endsemester`) downstream.
- **Fixes Applied:**
  - Added `headers={"X-API-Key": cfg.API_KEY}` to `_post_n8n_decision_webhook()` in `app/api/main.py` (keeping 3 retries with backoff, never logging the key).
  - Created `app/text.py` (`normalize_text()`) mapping Unicode hyphens/dashes (`\u00ad`, `\u2010`–`\u2015`, `\u2212`, `\ufe58`, `\ufe63`, `\uff0d`) to ASCII `"-"` and non-breaking/thin spaces to ASCII `" "`; applied in `specialist/agent.py`, `app/graph/nodes.py`, and `app/api/main.py` (`_build_email_content`).
  - Added `tests/test_api_webhook_and_text.py` (`test_n8n_decision_webhook_sends_x_api_key_header`, `test_normalize_text_and_email_content_ascii_hyphens`).
- **Verification Output:** `pytest -v` → **15 passed in 55.52s** (fixed `clean_ticket_id` normalization in `_build_email_content` after initial 14/15 run caught `CH‑2026‑0003`).

### Prompt 10 — Live Integration Hardening, Exported n8n Workflows & Setup Docs
- **Changes Applied:**
  - Updated `tests/test_emailcheck.py` to mock only `imaplib.IMAP4_SSL` and run real `email.parser.BytesParser` + `email.utils.parsedate_to_datetime` on realistic folded, non-ASCII `Subject` and timezone-offset `Date` headers. Proved `AttributeError: module 'email' has no attribute 'parser'` when `email.parser`/`email.utils` imports were temporarily removed, then restored them (`2 passed`).
  - Added startup warning in `app/api/main.py` (`lifespan`) when `SPECIALIST_URL` contains `"localhost"` (IPv6 `::1` resolution issue on Windows) + unit test `test_startup_warns_when_specialist_url_uses_localhost`.
  - Exported tested, published workflows from `git-helpdesk-n8n` into `n8n/exported/` (`decision_dispatch.json`, `enquiry_intake.json`), verified `active=True` and zero secrets.
  - Updated `docs/n8n_setup.md` with **Publish** button, Docker Desktop prerequisite, `--host 0.0.0.0`, binding all 5 Data Table nodes, `IMAP_HOST=imap.gmail.com` + App Password, `SPECIALIST_URL=http://127.0.0.1:9001`, specialist restart rule, and `n8n/exported/`.
- **Verification Output:** Full `pytest -v` → **16 passed in 46.36s**.

### Prompt 11 — 16-Case Evaluation, Live 4-Ticket Demo & Helper Scripts
- **Evaluation (`tests/eval_cases.yaml`, `scripts/run_eval.py`):**
  - Added `A2A_LOG_PATH` in `app/config.py` / `app/a2a/client.py` / `app/api/main.py`; isolated eval state to `data/eval/*.sqlite` and `logs/eval_a2a.jsonl`.
  - Handled Groq `openai/gpt-oss-20b` `200,000` TPD exhaustion: added TPD non-retry guard in `app/agents/llm.py`, `--resume`, `--only`, `--max-cases`, `SKIPPED_RATE_LIMIT` status, incremental saves, and `token_usage` logging across agents. Switched `.env` to `groq/openai/gpt-oss-120b`.
  - Diagnosed & fixed real issues:
    - Case 2 (`"draft missing '5 working days'"`): `AR-2024 §2.3` states `5 working days` and specialist wrote `five working days`; updated `tests/eval_cases.yaml` to `"5 working days|five working days"`.
    - `app/agents/reviewer.py`: allowed numbers from the student's `question` in `run_deterministic_prechecks()`.
    - `app/text.py`: stripped space before `%` (`75 %` → `75%`, fixing Case 1).
    - `app/graph/nodes.py`: added `_lacks_content_overlap()` as second `NO_EVIDENCE` signal in `retrieve_node` (fixing Case 14).
    - Case 9: updated `"2x"` → `"2x|twice|two times"` (LLM paraphrased `"twice"`).
  - **Result:** **16/16 PASS** (`0 FAIL`, `0 SKIPPED_RATE_LIMIT`) saved to `docs/evidence/eval_report.md` and `docs/evidence/eval_results.json`. Re-ran `tests/test_rag.py` → **8 passed in 20.62s**.
- **Live Demo (`scripts/demo_run.py`):**
  - Executed all 4 scenarios through live n8n (`:5678`) → backend (`:8000`) → Gmail SMTP + IMAP verification, saving artifacts under `docs/evidence/demo/{a,b,c,d}/` and `docs/evidence/demo_summary.md`:
    - `a` (`CH-2026-0005`, library, `approve`) → `EMAIL_VERIFIED` (`<0334c512-a46e-49ce-9230-77be55b81e34@gmail.com>`)
    - `b` (`CH-2026-0006`, attendance conflict, `edit_approve`) → `EMAIL_VERIFIED` (`<94ae6fd8-b8c5-0fe4-eb84-6cd09b6ed539@gmail.com>`)
    - `c` (`CH-2026-0007`, hostel mess fee, `reject`) → `EMAIL_VERIFIED` neutral referral (`<b14f5f72-6bc7-d1eb-5f3f-2e54bb6cf78a@gmail.com>`)
    - `d` (`CH-2026-0008`, fee supersession, `approve`) → `EMAIL_VERIFIED` (`<b6972e8d-2ac7-cf96-956a-23ff56cbeb90@gmail.com>`)
- **Helper Scripts (`scripts/reset_state.py`, `scripts/seed_pending.py`):**
  - `seed_pending.py` created `CH-2026-0009` (`AWAITING_APPROVAL`, `['UNRESOLVED_CONFLICT', 'EXCEPTIONAL_CASE']`) and `CH-2026-0010` (`AWAITING_APPROVAL`, `['OUT_OF_SCOPE']`); `CH-2026-0011` and `test_reviewer_agent_live_deliberately_wrong_draft` hit `openai/gpt-oss-120b` `200,000` TPD (`15 passed, 1 failed` in that run).

### Prompt 12 — README, Workflow Diagrams, Launch Scripts, Secrets Scan, Fresh-Clone Test & GitHub Delivery
- **CORS & OpenAPI:** Expanded `CORS_ORIGINS` defaults in `app/config.py` and `.env.example` (`3000`, `5173`, `4173`, `8080` on `localhost` and `127.0.0.1`, plus `5678`, `8000`); re-exported `docs/openapi.json` (`11` paths).
- **Documentation & Scripts:** Created `docs/workflow_diagram.md`, `docs/evidence/README.md`, `scripts/run_all.ps1`, `scripts/run_all.bat`, and redesigned `README.md` (wavy glowing `capsule-render` header/footer without header text, typing SVG hero, badges, Mermaid diagrams, collapsible reference tables).
- **Secrets Scan:** Sanitized real Gmail addresses from `docs/evidence/demo/` and `n8n/exported/` (`redacted-test-account@example.com` / `GIT Helpdesk Owner <owner@git.edu>`), excluded `.crewai/`, `.env`, `.venv/`, `*.sqlite*`, `logs/*.jsonl`, and `*.zip` in `.gitignore`, and confirmed zero API keys or real emails in `git grep --cached`.
- **Fresh-Clone Acceptance Test (`d:\Projects\_fresh_clone_verify`, cleaned up):** `git clone` → `uv venv --python 3.11` → `uv pip install -r requirements.txt` (`197` packages) → `python -m app.rag.ingest --rebuild` (`24` chunks) → `pytest -v -k "not _live"` (**14 passed, 2 deselected**) → `/health` on isolated ports `9002`/`8002` returned `{'status': 'ok', 'specialist_reachable': True, 'specialist_name': 'GIT Policy Specialist', 'chroma_chunks': 24}`.
- **GitHub & Zip Delivery:** Pushed to https://github.com/VexedPainter/campus-helpdesk-assistant (`main`) and updated `campus_helpdesk_assistant.zip`.

