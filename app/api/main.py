"""FastAPI backend for the Greenfield Institute of Technology Campus Helpdesk Assistant."""

from __future__ import annotations

import asyncio
import html
import json
import logging
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, AsyncIterator, Optional

import chromadb
import httpx
from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver
from langgraph.types import Command

from app.config import get_settings
from app.db import (
    add_event,
    create_enquiry,
    get_enquiry_detail,
    get_stats,
    init_db,
    list_enquiries,
    list_pending_approvals,
    update_enquiry,
    upsert_email_status,
)
from app.emailcheck import verify_email
from app.graph.workflow import build_workflow
from app.logging import log_event
from app.rag.ingest import COLLECTION_NAME, DOCS_DIR, load_manifest
from app.text import normalize_text
from app.schemas import (
    DecisionRequest,
    DecisionResponse,
    EmailStatusRequest,
    EnquiryCreateRequest,
    EnquiryCreateResponse,
    EnquiryDetail,
    EnquirySummary,
    HealthResponse,
    PendingApprovalCard,
    StatsResponse,
    VerifyEmailRequest,
    VerifyEmailResponse,
)


def require_api_key(
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
) -> str:
    """Validate X-API-Key against configured API_KEY on all protected endpoints."""
    expected = get_settings().API_KEY
    if not expected or x_api_key != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-API-Key header.",
        )
    return x_api_key


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite DB, LangGraph AsyncSqliteSaver checkpointer, and runtime state."""
    settings = get_settings()
    if "localhost" in settings.SPECIALIST_URL.lower():
        msg = (
            "SPECIALIST_URL uses 'localhost' (%s), which on Windows can resolve to IPv6 (::1) "
            "and break A2A calls. Use 'http://127.0.0.1:9001' instead, and restart the "
            "specialist server after any .env change (it advertises SPECIALIST_URL in its agent card)."
        )
        logging.getLogger("uvicorn.error").warning(msg, settings.SPECIALIST_URL)
        log_event("startup_warning", {"warning": msg % settings.SPECIALIST_URL})

    init_db()
    Path(settings.GRAPH_DB_PATH).parent.mkdir(parents=True, exist_ok=True)

    app.state.ticket_events = {}
    app.state.bg_tasks = set()

    async with AsyncSqliteSaver.from_conn_string(settings.GRAPH_DB_PATH) as checkpointer:
        app.state.graph = build_workflow(checkpointer)
        yield


def _build_email_content(
    ticket_id: str,
    student_name: str,
    question: str,
    final_answer: str,
    citations: list[str],
) -> tuple[str, str, str]:
    clean_ticket_id = normalize_text(ticket_id)
    clean_name = normalize_text(student_name)
    clean_question = normalize_text(question)
    clean_answer = normalize_text(final_answer)
    clean_citations = [normalize_text(c) for c in citations]

    subject = f"[GIT Helpdesk {clean_ticket_id}] Response to your enquiry"
    cit_lines = "\n".join(f"- {c}" for c in clean_citations) if clean_citations else "- None"
    text_body = (
        f"Dear {clean_name},\n\n"
        f"Regarding your enquiry ({clean_ticket_id}):\n"
        f"{clean_question}\n\n"
        f"{clean_answer}\n\n"
        f"Citations:\n{cit_lines}\n\n"
        "Regards,\nGreenfield Institute of Technology Helpdesk"
    )
    cit_html = "".join(f"<li>{html.escape(c)}</li>" for c in clean_citations)
    html_body = (
        f"<p>Dear {html.escape(clean_name)},</p>"
        f"<p><strong>Ticket:</strong> {html.escape(clean_ticket_id)}</p>"
        f"<p>{html.escape(clean_answer).replace(chr(10), '<br/>')}</p>"
        + (f"<p><strong>Citations:</strong></p><ul>{cit_html}</ul>" if clean_citations else "")
        + "<p>Regards,<br/>Greenfield Institute of Technology Helpdesk</p>"
    )
    return subject, text_body, html_body


async def _post_n8n_decision_webhook(
    ticket_id: str,
    payload: dict[str, Any],
) -> tuple[bool, Optional[str]]:
    """POST decision payload to N8N_DECISION_WEBHOOK_URL with X-API-Key, 3 retries, and backoff."""
    cfg = get_settings()
    url = cfg.N8N_DECISION_WEBHOOK_URL.strip()
    if not url:
        return False, "N8N_DECISION_WEBHOOK_URL is not configured."

    headers = {"X-API-Key": cfg.API_KEY}
    last_error: Optional[str] = None
    backoffs = (1.0, 2.0, 4.0)
    for attempt in range(1, 4):
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload, headers=headers)
                resp.raise_for_status()
            log_event(
                "n8n_webhook_sent",
                {"ticket_id": ticket_id, "attempt": attempt, "status_code": resp.status_code},
            )
            add_event(ticket_id, "n8n_webhook", f"Delivered decision webhook on attempt {attempt}.")
            return True, None
        except Exception as exc:
            last_error = f"{type(exc).__name__}: {exc}"
            log_event(
                "n8n_webhook_retry",
                {"ticket_id": ticket_id, "attempt": attempt, "error": last_error},
            )
            if attempt < 3:
                await asyncio.sleep(backoffs[attempt - 1])

    add_event(ticket_id, "n8n_webhook", f"Webhook delivery failed after 3 attempts: {last_error}")
    return False, last_error


async def _run_enquiry_graph(
    app: FastAPI,
    ticket_id: str,
    initial_state: dict[str, Any],
    done_event: asyncio.Event,
) -> None:
    """Execute the LangGraph workflow in the background until interrupt or END."""
    config = {"configurable": {"thread_id": ticket_id}}
    try:
        await app.state.graph.ainvoke(initial_state, config=config)
    except Exception as exc:
        err = f"{type(exc).__name__}: {exc}"
        update_enquiry(ticket_id, status="FAILED")
        add_event(ticket_id, "workflow_error", err)
        log_event("workflow_failed", {"ticket_id": ticket_id, "error": err})
    finally:
        done_event.set()


app = FastAPI(
    title="GIT Campus Helpdesk Assistant API",
    version="1.0.0",
    description="Multi-agent RAG backend for Greenfield Institute of Technology (GIT).",
    lifespan=lifespan,
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse, tags=["System"])
async def health() -> HealthResponse:
    """Health check: pings the Policy Specialist A2A card and counts Chroma chunks."""
    cfg = get_settings()
    specialist_reachable = False
    specialist_name: Optional[str] = None
    card_url = f"{cfg.SPECIALIST_URL.rstrip('/')}/.well-known/agent-card.json"

    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(card_url)
            if resp.status_code == 200:
                specialist_reachable = True
                specialist_name = resp.json().get("name")
    except Exception:
        specialist_reachable = False

    chroma_chunks = 0
    try:
        chroma_client = chromadb.PersistentClient(path=cfg.CHROMA_DIR)
        col = chroma_client.get_collection(COLLECTION_NAME)
        chroma_chunks = col.count()
    except Exception:
        chroma_chunks = 0

    return HealthResponse(
        status="ok",
        specialist_reachable=specialist_reachable,
        specialist_name=specialist_name,
        chroma_chunks=chroma_chunks,
    )


protected = APIRouter(dependencies=[Depends(require_api_key)])


@protected.post(
    "/enquiries",
    response_model=EnquiryCreateResponse,
    status_code=status.HTTP_202_ACCEPTED,
    tags=["Enquiries"],
)
async def submit_enquiry(
    body: EnquiryCreateRequest,
    wait: bool = Query(default=False, description="Wait up to 120s for AWAITING_APPROVAL or terminal status."),
) -> EnquiryCreateResponse:
    """Submit a student enquiry and launch the LangGraph workflow in the background."""
    cfg = get_settings()
    row = create_enquiry(
        student_name=body.student_name,
        student_email=body.student_email,
        question=body.question,
        channel=body.channel,
    )
    ticket_id = row["ticket_id"]
    today_str = (cfg.TODAY_OVERRIDE or date.today()).isoformat()

    initial_state = {
        "ticket_id": ticket_id,
        "student_name": body.student_name,
        "student_email": body.student_email,
        "question": body.question,
        "channel": body.channel,
        "today": today_str,
        "escalation_reasons": [],
    }

    done_event = asyncio.Event()
    app.state.ticket_events[ticket_id] = done_event
    task = asyncio.create_task(_run_enquiry_graph(app, ticket_id, initial_state, done_event))
    app.state.bg_tasks.add(task)
    task.add_done_callback(app.state.bg_tasks.discard)

    if wait:
        try:
            await asyncio.wait_for(done_event.wait(), timeout=120.0)
        except asyncio.TimeoutError:
            pass

    detail = get_enquiry_detail(ticket_id) or row
    return EnquiryCreateResponse(
        ticket_id=ticket_id,
        status=detail["status"],
        escalation_reasons=detail.get("escalation_reasons") or [],
        summary=detail.get("summary") or "",
    )


@protected.get("/enquiries", response_model=list[EnquirySummary], tags=["Enquiries"])
async def get_enquiries(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=500),
) -> list[EnquirySummary]:
    """List enquiries, optionally filtered by status."""
    rows = list_enquiries(status=status_filter, limit=limit)
    return [EnquirySummary(**r) for r in rows]


@protected.get("/enquiries/{ticket_id}", response_model=EnquiryDetail, tags=["Enquiries"])
async def get_enquiry(ticket_id: str) -> EnquiryDetail:
    """Get full enquiry details including evidence, conflicts, citations, trace, and email status."""
    detail = get_enquiry_detail(ticket_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Ticket '{ticket_id}' not found.")
    return EnquiryDetail(**detail)


@protected.get("/approvals/pending", response_model=list[PendingApprovalCard], tags=["Approvals"])
async def get_pending_approvals() -> list[PendingApprovalCard]:
    """Return pending staff approval cards ordered newest first."""
    return [PendingApprovalCard(**card) for card in list_pending_approvals()]


@protected.post(
    "/enquiries/{ticket_id}/decision",
    response_model=DecisionResponse,
    tags=["Approvals"],
)
async def post_decision(ticket_id: str, body: DecisionRequest) -> DecisionResponse:
    """Record a staff approval/edit/rejection, resume the graph, and notify n8n."""
    detail = get_enquiry_detail(ticket_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Ticket '{ticket_id}' not found.")

    if detail.get("decision") is not None or detail["status"] in (
        "APPROVED",
        "REJECTED",
        "EMAILED",
        "EMAIL_VERIFIED",
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Decision already recorded for ticket '{ticket_id}' (status={detail['status']}).",
        )

    if detail["status"] != "AWAITING_APPROVAL":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ticket '{ticket_id}' is not awaiting approval (status={detail['status']}).",
        )

    if body.decision == "edit_approve" and not (body.edited_answer and body.edited_answer.strip()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="edited_answer is required when decision is 'edit_approve'.",
        )

    decided_at = datetime.now(timezone.utc).isoformat()
    resume_payload = {
        "decision": body.decision,
        "edited_answer": body.edited_answer,
        "reviewer_name": body.reviewer_name,
        "note": body.note,
        "decided_at": decided_at,
    }
    config = {"configurable": {"thread_id": ticket_id}}
    await app.state.graph.ainvoke(Command(resume=resume_payload), config=config)

    updated = get_enquiry_detail(ticket_id)
    assert updated is not None
    final_answer = updated.get("final_answer") or ""
    citations = updated.get("citations") or []
    subject, text_body, html_body = _build_email_content(
        ticket_id=ticket_id,
        student_name=updated["student_name"],
        question=updated["question"],
        final_answer=final_answer,
        citations=citations,
    )

    webhook_payload = {
        "ticket_id": ticket_id,
        "decision": body.decision,
        "student_name": updated["student_name"],
        "student_email": updated["student_email"],
        "email_subject": subject,
        "email_body_text": text_body if body.decision != "reject" else "",
        "email_body_html": html_body if body.decision != "reject" else "",
        "citations": citations,
    }
    n8n_ok, n8n_err = await _post_n8n_decision_webhook(ticket_id, webhook_payload)

    return DecisionResponse(
        ticket_id=ticket_id,
        status=updated["status"],
        decision=body.decision,
        final_answer=updated.get("final_answer"),
        n8n_notified=n8n_ok,
        n8n_error=n8n_err,
    )


@protected.post("/enquiries/{ticket_id}/email-status", tags=["Email"])
async def post_email_status(ticket_id: str, body: EmailStatusRequest) -> dict[str, Any]:
    """Update email delivery status (called by n8n after sending)."""
    detail = get_enquiry_detail(ticket_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Ticket '{ticket_id}' not found.")

    sent_at = body.sent_at or datetime.now(timezone.utc).isoformat()
    upsert_email_status(ticket_id, sent_at=sent_at, message_id=body.message_id)
    update_enquiry(ticket_id, status=body.status)
    add_event(ticket_id, "email_status", f"Email status updated to {body.status} (message_id={body.message_id}).")
    return {"ok": True, "ticket_id": ticket_id, "status": body.status}


@protected.post(
    "/enquiries/{ticket_id}/verify-email",
    response_model=VerifyEmailResponse,
    tags=["Email"],
)
async def verify_email_route(ticket_id: str, body: VerifyEmailRequest) -> VerifyEmailResponse:
    """Poll the configured IMAP SSL inbox for delivery confirmation of ``ticket_id``."""
    detail = get_enquiry_detail(ticket_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Ticket '{ticket_id}' not found.")

    try:
        result = await asyncio.to_thread(verify_email, ticket_id, body.wait_seconds)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"IMAP verification failed: {type(exc).__name__}: {exc}",
        ) from exc

    return VerifyEmailResponse(ticket_id=ticket_id, **result)


@protected.get("/stats", response_model=StatsResponse, tags=["System"])
async def stats() -> StatsResponse:
    """Return aggregate counts by status, escalation reason, category, and approval time."""
    return StatsResponse(**get_stats())


@protected.get("/documents", tags=["Documents"])
async def get_documents() -> dict[str, Any]:
    """Return the GIT document manifest."""
    return {"documents": load_manifest()}


@protected.get("/documents/{doc_id}/file", tags=["Documents"])
async def get_document_file(doc_id: str) -> FileResponse:
    """Serve the PDF file for ``doc_id``."""
    manifest = {doc["doc_id"]: doc for doc in load_manifest()}
    entry = manifest.get(doc_id)
    if entry is None:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
    pdf_path = DOCS_DIR / entry["file"]
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail=f"PDF file for '{doc_id}' missing.")
    return FileResponse(path=pdf_path, media_type="application/pdf", filename=entry["file"])


@protected.get("/a2a/exchanges", tags=["Observability"])
async def get_a2a_exchanges(
    ticket_id: Optional[str] = Query(default=None),
) -> dict[str, Any]:
    """Read logs/a2a_exchange.jsonl, optionally filtered by ticket_id."""
    log_path = Path(get_settings().A2A_LOG_PATH)
    if not log_path.exists():
        return {"exchanges": []}

    items: list[dict[str, Any]] = []
    for line in log_path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        record = json.loads(line)
        if ticket_id and record.get("ticket_id") != ticket_id:
            continue
        items.append(record)
    return {"exchanges": items}


app.include_router(protected)
