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
| Live `n8n` + Gmail IMAP acceptance | **PENDING (env gap)** | Docker Desktop daemon not running; Gmail App Password not yet set |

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

## 4. Open Action Items Before Full Production / Submission Run

1. **Free Port `8000`:** Stop the unrelated Python 3.14 process (`PID 6088`, `uvicorn app:app --host 127.0.0.1 --port 8000`) before starting `uvicorn app.api.main:app --host 0.0.0.0 --port 8000`.
2. **LLM Provider Selection:** In `.env`, `LLM_MODEL` is currently `groq/openai/gpt-oss-20b` because Gemini models returned `404`/`503`/`429` during testing. Switch back to a Gemini model whenever quota/capacity is available.
3. **n8n & Gmail Setup:** Start Docker Desktop, configure Gmail App Password + IMAP settings in `.env`, run `docker compose --env-file .env -f n8n/docker-compose.yml up -d`, bind credentials & `campus_helpdesk_log` Data Table in n8n UI, activate both workflows (see `docs/n8n_setup.md`), and run the live n8n + IMAP acceptance flow.
4. **Standalone `scripts/a2a_smoke.py`:** Re-run `python -m specialist.server` + `python scripts/a2a_smoke.py` if you want a standalone smoke capture in addition to the `CH-2026-0005` A2A exchange already recorded in `logs/a2a_exchange.jsonl`.
