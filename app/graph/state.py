"""LangGraph shared state definition for the Campus Helpdesk workflow."""

from __future__ import annotations

from typing import Any, Optional, TypedDict


class HelpdeskState(TypedDict, total=False):
    """State persisted across nodes and human-in-the-loop interrupts."""

    ticket_id: str
    student_name: str
    student_email: str
    question: str
    channel: str
    today: str

    enquiry_analysis: dict[str, Any]
    evidence: list[dict[str, Any]]
    max_relevance_score: float

    policy_analysis: dict[str, Any]
    review_verdict: dict[str, Any]
    revision_count: int
    revision_feedback: Optional[str]

    escalation_reasons: list[str]
    needs_human_approval: bool
    draft: str
    summary: str
    citations: list[str]

    human_decision: Optional[dict[str, Any]]
    final_answer: Optional[str]
    status: str
