"""LangGraph workflow assembly with routing, revision loop, and SqliteSaver checkpointing."""

from __future__ import annotations

from typing import Any

from langgraph.graph import END, START, StateGraph

from app.config import get_settings
from app.graph.nodes import (
    escalate_no_evidence_node,
    evaluate_escalation_node,
    human_approval_node,
    retrieve_node,
    reviewer_node,
    specialist_node,
    triage_node,
)
from app.graph.state import HelpdeskState


def _route_after_retrieve(state: HelpdeskState) -> str:
    reasons = set(state.get("escalation_reasons") or [])
    if "OUT_OF_SCOPE" in reasons or "NO_EVIDENCE" in reasons:
        return "escalate_no_evidence"
    return "specialist"


def _route_after_reviewer(state: HelpdeskState) -> str:
    settings = get_settings()
    verdict = (state.get("review_verdict") or {}).get("verdict")
    rev_count = int(state.get("revision_count") or 0)
    # revision_count was already incremented in reviewer_node when verdict == "revise"
    if verdict == "revise" and rev_count <= settings.MAX_REVISIONS:
        return "specialist"
    return "evaluate_escalation"


def build_workflow(checkpointer: Any) -> Any:
    """Compile the Helpdesk StateGraph with the provided LangGraph checkpointer."""
    builder = StateGraph(HelpdeskState)

    builder.add_node("triage", triage_node)
    builder.add_node("retrieve", retrieve_node)
    builder.add_node("escalate_no_evidence", escalate_no_evidence_node)
    builder.add_node("specialist", specialist_node)
    builder.add_node("reviewer", reviewer_node)
    builder.add_node("evaluate_escalation", evaluate_escalation_node)
    builder.add_node("human_approval", human_approval_node)

    builder.add_edge(START, "triage")
    builder.add_edge("triage", "retrieve")
    builder.add_conditional_edges(
        "retrieve",
        _route_after_retrieve,
        {
            "escalate_no_evidence": "escalate_no_evidence",
            "specialist": "specialist",
        },
    )
    builder.add_edge("escalate_no_evidence", "human_approval")
    builder.add_edge("specialist", "reviewer")
    builder.add_conditional_edges(
        "reviewer",
        _route_after_reviewer,
        {
            "specialist": "specialist",
            "evaluate_escalation": "evaluate_escalation",
        },
    )
    builder.add_edge("evaluate_escalation", "human_approval")
    builder.add_edge("human_approval", END)

    return builder.compile(checkpointer=checkpointer)
