"""LangGraph workflow nodes orchestrating triage, RAG, A2A specialist, review, and HITL."""

from __future__ import annotations

import asyncio
import re
from datetime import datetime, timezone
from typing import Any

from langgraph.types import interrupt

from app.a2a.client import consult_specialist
from app.agents.enquiry import analyze_enquiry
from app.agents.reviewer import review_response
from app.config import get_settings
from app.db import add_event, save_ticket_artifacts, update_enquiry
from app.graph.state import HelpdeskState
from app.logging import log_event
from app.rag.retriever import max_relevance, retrieve
from app.schemas import (
    EnquiryAnalysis,
    Evidence,
    PolicyAnalysis,
    ReviewVerdict,
    SpecialistRequest,
)
from app.text import normalize_text

_TAG_RE = re.compile(r"\[E(\d+)\]")


def _format_citations_in_text(draft: str, evidence: list[Evidence]) -> tuple[str, list[str]]:
    """Replace [E#] tags with [Doc title, section, p.N] and return ordered unique citations."""
    ev_by_id = {e.evidence_id: e for e in evidence}
    citations: list[str] = []
    seen: set[str] = set()

    def _replace(match: re.Match[str]) -> str:
        eid = f"E{match.group(1)}"
        ev = ev_by_id.get(eid)
        if ev is None:
            return match.group(0)
        if ev.citation_label not in seen:
            seen.add(ev.citation_label)
            citations.append(ev.citation_label)
        return f"[{ev.citation_label}]"

    formatted = _TAG_RE.sub(_replace, draft)
    return formatted, citations


def _dedupe_reasons(reasons: list[str]) -> list[str]:
    ordered: list[str] = []
    for r in reasons:
        if r and r not in ordered:
            ordered.append(r)
    return ordered


async def triage_node(state: HelpdeskState) -> dict[str, Any]:
    """Run Enquiry Agent to classify question and generate search queries."""
    ticket_id = state["ticket_id"]
    update_enquiry(ticket_id, status="PROCESSING")
    add_event(ticket_id, "triage", "Running Enquiry Agent classification.")

    student_ctx = {
        "name": state["student_name"],
        "email": state["student_email"],
        "channel": state["channel"],
    }
    enquiry = await asyncio.to_thread(analyze_enquiry, state["question"], student_ctx)
    reasons = list(state.get("escalation_reasons") or [])
    if enquiry.out_of_scope:
        reasons.append("OUT_OF_SCOPE")

    add_event(
        ticket_id,
        "triage",
        (
            f"category={enquiry.category}, out_of_scope={enquiry.out_of_scope}, "
            f"is_exceptional={enquiry.is_exceptional}, injection={enquiry.injection_detected}"
        ),
    )
    return {
        "enquiry_analysis": enquiry.model_dump(mode="json"),
        "escalation_reasons": _dedupe_reasons(reasons),
        "revision_count": 0,
        "revision_feedback": None,
        "status": "PROCESSING",
    }


_STOPWORDS = {
    "what", "when", "where", "which", "who", "how", "is", "are", "the", "a", "an",
    "to", "for", "of", "in", "on", "at", "by", "can", "i", "my", "do", "does",
    "and", "or", "if", "me", "there", "any", "get", "from", "with", "during",
}


def _lacks_content_overlap(question: str, evidence: list[Evidence]) -> bool:
    """Second NO_EVIDENCE signal: true when key question content words are absent from top evidence."""
    words = [
        w for w in re.findall(r"[a-z0-9]+", question.lower())
        if len(w) >= 3 and w not in _STOPWORDS
    ]
    if not words or not evidence:
        return True
    top_text = " ".join(e.text.lower() for e in evidence[:3])
    hits = sum(1 for w in words if w in top_text)
    return hits < max(1, (len(words) + 1) // 2)


async def retrieve_node(state: HelpdeskState) -> dict[str, Any]:
    """Run hybrid RAG retrieval using Enquiry Agent queries."""
    ticket_id = state["ticket_id"]
    settings = get_settings()
    enquiry = EnquiryAnalysis.model_validate(state["enquiry_analysis"])

    add_event(ticket_id, "retrieve", f"Searching policies with {len(enquiry.retrieval_queries)} queries.")
    evidence = await asyncio.to_thread(retrieve, enquiry.retrieval_queries, 6, None)
    top_score = max_relevance(evidence)

    reasons = list(state.get("escalation_reasons") or [])
    if (
        not evidence
        or top_score < settings.RELEVANCE_THRESHOLD
        or (top_score < 0.72 and _lacks_content_overlap(state["question"], evidence))
    ):
        reasons.append("NO_EVIDENCE")

    add_event(
        ticket_id,
        "retrieve",
        f"Retrieved {len(evidence)} chunks (max_score={top_score:.4f}, threshold={settings.RELEVANCE_THRESHOLD}).",
    )
    return {
        "evidence": [e.model_dump(mode="json") for e in evidence],
        "max_relevance_score": top_score,
        "escalation_reasons": _dedupe_reasons(reasons),
    }


async def escalate_no_evidence_node(state: HelpdeskState) -> dict[str, Any]:
    """Prepare a grounded escalation draft when enquiry is out of scope or lacks evidence."""
    ticket_id = state["ticket_id"]
    enquiry = EnquiryAnalysis.model_validate(state["enquiry_analysis"])
    reasons = _dedupe_reasons(list(state.get("escalation_reasons") or []))

    if "OUT_OF_SCOPE" in reasons:
        draft = (
            "Thank you for contacting the Greenfield Institute of Technology Helpdesk. "
            "Your enquiry falls outside the covered academic policy areas (attendance, "
            "examinations, tuition fees, and library rules), so it has been forwarded to "
            "a staff member who will review and respond directly."
        )
        summary = "Out-of-scope enquiry escalated to staff."
    else:
        draft = (
            "Thank you for contacting the Greenfield Institute of Technology Helpdesk. "
            "We could not find an authoritative policy document covering your enquiry in "
            "the current GIT knowledge base, so it has been escalated to a staff member "
            "for verification before a response is sent."
        )
        summary = "Insufficient policy evidence; escalated to staff."

    save_ticket_artifacts(
        ticket_id,
        category=enquiry.category,
        summary=summary,
        payload={
            "enquiry_analysis": state.get("enquiry_analysis"),
            "evidence": state.get("evidence") or [],
            "policy_analysis": None,
            "review_verdict": None,
            "draft": draft,
            "citations": [],
        },
    )
    update_enquiry(ticket_id, status="AWAITING_APPROVAL", escalation_reasons=reasons)
    add_event(ticket_id, "escalate_no_evidence", f"Escalated with reasons={reasons}; awaiting approval.")

    return {
        "draft": draft,
        "summary": summary,
        "citations": [],
        "escalation_reasons": reasons,
        "needs_human_approval": True,
        "status": "AWAITING_APPROVAL",
    }


async def specialist_node(state: HelpdeskState) -> dict[str, Any]:
    """Consult the standalone A2A Policy Specialist server."""
    ticket_id = state["ticket_id"]
    enquiry = EnquiryAnalysis.model_validate(state["enquiry_analysis"])
    evidence = [Evidence.model_validate(e) for e in (state.get("evidence") or [])]
    rev_feedback = state.get("revision_feedback")

    add_event(
        ticket_id,
        "specialist",
        f"Consulting A2A Policy Specialist (revision_count={state.get('revision_count', 0)}).",
    )
    req = SpecialistRequest(
        ticket_id=ticket_id,
        question=state["question"],
        category=enquiry.category,
        today=state["today"],
        evidence=evidence,
        revision_feedback=rev_feedback,
    )
    analysis = await consult_specialist(req)
    add_event(
        ticket_id,
        "specialist",
        f"Received PolicyAnalysis (conflicts={len(analysis.conflicts)}, confidence={analysis.confidence:.2f}).",
    )
    return {"policy_analysis": analysis.model_dump(mode="json")}


async def reviewer_node(state: HelpdeskState) -> dict[str, Any]:
    """Audit the Policy Specialist draft via deterministic pre-checks + CrewAI Reviewer."""
    ticket_id = state["ticket_id"]
    evidence = [Evidence.model_validate(e) for e in (state.get("evidence") or [])]
    analysis = PolicyAnalysis.model_validate(state["policy_analysis"])

    add_event(ticket_id, "reviewer", "Auditing specialist draft.")
    verdict = await asyncio.to_thread(
        review_response,
        state["question"],
        evidence,
        analysis,
        state["today"],
    )

    rev_count = int(state.get("revision_count") or 0)
    next_rev_count = rev_count + 1 if verdict.verdict == "revise" else rev_count
    next_feedback = verdict.feedback_for_specialist if verdict.verdict == "revise" else None

    add_event(
        ticket_id,
        "reviewer",
        f"verdict={verdict.verdict}, issues={len(verdict.issues)}, confidence={verdict.confidence:.2f}",
    )
    return {
        "review_verdict": verdict.model_dump(mode="json"),
        "revision_count": next_rev_count,
        "revision_feedback": next_feedback,
    }


async def evaluate_escalation_node(state: HelpdeskState) -> dict[str, Any]:
    """Compute final escalation codes, format citations, and decide approval gate."""
    ticket_id = state["ticket_id"]
    settings = get_settings()

    enquiry = EnquiryAnalysis.model_validate(state["enquiry_analysis"])
    evidence = [Evidence.model_validate(e) for e in (state.get("evidence") or [])]
    analysis = PolicyAnalysis.model_validate(state["policy_analysis"])
    verdict = ReviewVerdict.model_validate(state["review_verdict"])

    reasons = list(state.get("escalation_reasons") or [])
    if any(c.resolution == "unresolved" for c in analysis.conflicts):
        reasons.append("UNRESOLVED_CONFLICT")
    if enquiry.is_exceptional or analysis.needs_exception_review:
        reasons.append("EXCEPTIONAL_CASE")
    if verdict.verdict != "approve":
        reasons.append("REVIEW_FAILED")
    if (
        analysis.confidence < settings.LOW_CONFIDENCE_THRESHOLD
        or verdict.confidence < settings.LOW_CONFIDENCE_THRESHOLD
    ):
        reasons.append("LOW_CONFIDENCE")

    reasons = _dedupe_reasons(reasons)
    formatted_draft, citations = _format_citations_in_text(analysis.answer_draft, evidence)
    formatted_draft = normalize_text(formatted_draft)
    needs_approval = settings.REQUIRE_APPROVAL_FOR_ALL or bool(reasons)
    next_status = "AWAITING_APPROVAL" if needs_approval else "APPROVED"

    summary = (
        f"Escalated ({', '.join(reasons)})" if reasons else "Grounded draft ready for approval"
    )

    save_ticket_artifacts(
        ticket_id,
        category=enquiry.category,
        summary=summary,
        payload={
            "enquiry_analysis": state.get("enquiry_analysis"),
            "evidence": state.get("evidence") or [],
            "policy_analysis": state.get("policy_analysis"),
            "review_verdict": state.get("review_verdict"),
            "draft": formatted_draft,
            "citations": citations,
        },
    )
    update_enquiry(
        ticket_id,
        status=next_status,
        escalation_reasons=reasons,
        final_answer=None if needs_approval else formatted_draft,
    )
    add_event(
        ticket_id,
        "evaluate_escalation",
        f"status={next_status}, escalation_reasons={reasons}, citations={len(citations)}",
    )
    log_event(
        "graph_escalation_evaluated",
        {
            "ticket_id": ticket_id,
            "status": next_status,
            "escalation_reasons": reasons,
            "needs_human_approval": needs_approval,
        },
    )

    return {
        "escalation_reasons": reasons,
        "needs_human_approval": needs_approval,
        "draft": formatted_draft,
        "summary": summary,
        "citations": citations,
        "status": next_status,
    }


async def human_approval_node(state: HelpdeskState) -> dict[str, Any]:
    """Pause for human approval via LangGraph interrupt() unless auto-approved."""
    ticket_id = state["ticket_id"]
    if not state.get("needs_human_approval", True):
        return {
            "final_answer": state.get("draft", ""),
            "status": "APPROVED",
        }

    decision_payload = interrupt(
        {
            "ticket_id": ticket_id,
            "question": state["question"],
            "draft": state.get("draft", ""),
            "escalation_reasons": state.get("escalation_reasons") or [],
        }
    )

    decision = str(decision_payload.get("decision", "approve"))
    reviewer_name = str(decision_payload.get("reviewer_name", ""))
    note = str(decision_payload.get("note", ""))
    decided_at = str(
        decision_payload.get("decided_at") or datetime.now(timezone.utc).isoformat()
    )

    if decision == "reject":
        final_answer = None
        new_status = "REJECTED"
    elif decision == "edit_approve":
        final_answer = normalize_text(str(decision_payload.get("edited_answer") or state.get("draft", "")))
        new_status = "APPROVED"
    else:
        final_answer = normalize_text(state.get("draft", ""))
        new_status = "APPROVED"

    update_enquiry(
        ticket_id,
        status=new_status,
        final_answer=final_answer,
        clear_final_answer=(final_answer is None),
        decision=decision,
        decided_by=reviewer_name,
        decision_note=note,
        decided_at=decided_at,
    )
    add_event(
        ticket_id,
        "human_approval",
        f"decision={decision}, reviewer={reviewer_name}, status={new_status}",
    )
    log_event(
        "human_decision_recorded",
        {
            "ticket_id": ticket_id,
            "decision": decision,
            "reviewer_name": reviewer_name,
            "status": new_status,
        },
    )

    return {
        "human_decision": decision_payload,
        "final_answer": final_answer,
        "status": new_status,
    }
