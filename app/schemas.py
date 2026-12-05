"""Pydantic schemas shared across RAG, agents, A2A, LangGraph, and API layers."""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Evidence(BaseModel):
    """A single retrieved policy chunk with provenance and relevance scores."""

    evidence_id: str = Field(
        default="",
        description="Per-request identifier assigned by the retriever (e.g. 'E1', 'E2').",
    )
    chunk_id: str = Field(..., description="Unique deterministic chunk identifier.")
    doc_id: str = Field(..., description="Document identifier from data/manifest.yaml.")
    title: str = Field(..., description="Official document title.")
    doc_type: str = Field(..., description="Document type: handbook | circular | rules.")
    issue_date: str = Field(..., description="ISO issue date (YYYY-MM-DD).")
    page: int = Field(..., ge=1, description="1-based PDF page number.")
    section: str = Field(..., description="Clause or section number (e.g. '2.1').")
    text: str = Field(..., description="Chunk text content.")
    score: float = Field(
        ...,
        ge=0.0,
        le=1.0,
        description="Dense cosine similarity score in [0, 1].",
    )
    rrf_score: float = Field(
        ...,
        ge=0.0,
        description="Reciprocal Rank Fusion score across dense and BM25 rankings.",
    )
    citation_label: str = Field(
        ...,
        description="Formatted citation label, e.g. 'Academic Regulations Handbook (2024 Edition), §2.1, p.2'.",
    )


class SpecialistRequest(BaseModel):
    """Input payload sent to the GIT Policy Specialist over A2A."""

    ticket_id: str
    question: str
    category: str
    today: str
    evidence: list[Evidence]
    revision_feedback: Optional[str] = None


class PolicyClaim(BaseModel):
    """A factual claim in answer_draft linked to supporting evidence IDs."""

    text: str
    evidence_ids: list[str] = Field(default_factory=list)


class ConflictPosition(BaseModel):
    """One side of a detected policy conflict."""

    value: str
    evidence_id: str


class PolicyConflict(BaseModel):
    """A detected conflict between two or more evidence items."""

    topic: str
    parameter: str
    positions: list[ConflictPosition] = Field(default_factory=list)
    explanation: str
    # Deterministic resolution fields populated by code from data/manifest.yaml:
    resolution: Literal["pending", "resolved_by_supersession", "unresolved"] = "pending"
    winning_evidence_id: Optional[str] = None
    superseded_evidence_ids: list[str] = Field(default_factory=list)


class PolicyAnalysis(BaseModel):
    """Structured output returned by the Policy Specialist A2A server."""

    answer_draft: str
    claims: list[PolicyClaim] = Field(default_factory=list)
    conflicts: list[PolicyConflict] = Field(default_factory=list)
    missing_info: list[str] = Field(default_factory=list)
    needs_exception_review: bool = False
    confidence: float = Field(..., ge=0.0, le=1.0)
    rationale: str


class EnquiryAnalysis(BaseModel):
    """Structured output produced by the Enquiry Agent."""

    category: Literal["attendance", "examinations", "fees", "library", "multi", "other"]
    retrieval_queries: list[str] = Field(
        ...,
        min_length=1,
        max_length=3,
        description="1 to 3 short, self-contained search queries with expanded abbreviations.",
    )
    is_exceptional: bool = False
    exceptional_reason: Optional[str] = None
    out_of_scope: bool = False
    injection_detected: bool = False


class ReviewIssue(BaseModel):
    """A single audit issue found by deterministic pre-checks or the Response Reviewer."""

    type: Literal[
        "unsupported_claim",
        "wrong_number",
        "missing_citation",
        "overpromise",
        "unflagged_conflict",
        "off_topic",
        "tone",
    ]
    detail: str
    quote: str = ""


class ReviewVerdict(BaseModel):
    """Structured output produced by the Response Reviewer."""

    verdict: Literal["approve", "revise", "escalate"]
    issues: list[ReviewIssue] = Field(default_factory=list)
    feedback_for_specialist: str = ""
    confidence: float = Field(..., ge=0.0, le=1.0)


TicketStatus = Literal[
    "RECEIVED",
    "PROCESSING",
    "AWAITING_APPROVAL",
    "APPROVED",
    "REJECTED",
    "EMAILED",
    "EMAIL_VERIFIED",
    "FAILED",
]

EscalationReason = Literal[
    "NO_EVIDENCE",
    "UNRESOLVED_CONFLICT",
    "EXCEPTIONAL_CASE",
    "REVIEW_FAILED",
    "LOW_CONFIDENCE",
    "OUT_OF_SCOPE",
]


class EnquiryCreateRequest(BaseModel):
    """Request body for POST /enquiries."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "student_name": "Aarav Mehta",
                "student_email": "aarav.mehta@git.edu",
                "question": "What is the minimum attendance required to write end-semester exams?",
                "channel": "web",
            }
        }
    )

    student_name: str = Field(..., min_length=1)
    student_email: str = Field(..., min_length=3)
    question: str = Field(..., min_length=3)
    channel: str = Field(default="web", min_length=1)


class EnquiryCreateResponse(BaseModel):
    """Response returned by POST /enquiries."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "ticket_id": "CH-2026-0001",
                "status": "AWAITING_APPROVAL",
                "escalation_reasons": ["UNRESOLVED_CONFLICT"],
                "summary": "Attendance minimum has an unresolved conflict (75% vs 80%) and awaits staff confirmation.",
            }
        }
    )

    ticket_id: str
    status: str
    escalation_reasons: list[str] = Field(default_factory=list)
    summary: str = ""


class DecisionRequest(BaseModel):
    """Request body for POST /enquiries/{ticket_id}/decision."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "decision": "approve",
                "edited_answer": None,
                "reviewer_name": "Dr. Priya Nair",
                "note": "Confirmed 80% circular applies for AY 2025-26.",
            }
        }
    )

    decision: Literal["approve", "edit_approve", "reject"]
    edited_answer: Optional[str] = None
    reviewer_name: str = Field(..., min_length=1)
    note: str = ""

    @field_validator("reviewer_name")
    @classmethod
    def _non_blank_reviewer(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("reviewer_name must not be blank.")
        return cleaned


class DecisionResponse(BaseModel):
    """Response returned by POST /enquiries/{ticket_id}/decision."""

    ticket_id: str
    status: str
    decision: str
    final_answer: Optional[str] = None
    n8n_notified: bool = False
    n8n_error: Optional[str] = None


class EmailStatusRequest(BaseModel):
    """Request body for POST /enquiries/{ticket_id}/email-status (called by n8n)."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "sent_at": "2026-12-02T14:30:00Z",
                "message_id": "<msg-12345@git.edu>",
                "status": "EMAILED",
            }
        }
    )

    sent_at: Optional[str] = None
    message_id: Optional[str] = None
    status: str = "EMAILED"


class VerifyEmailRequest(BaseModel):
    """Request body for POST /enquiries/{ticket_id}/verify-email."""

    model_config = ConfigDict(
        json_schema_extra={"example": {"wait_seconds": 90}}
    )

    wait_seconds: int = Field(default=90, ge=1, le=300)


class VerifyEmailResponse(BaseModel):
    """Response returned by POST /enquiries/{ticket_id}/verify-email."""

    ticket_id: str
    found: bool
    message_id: Optional[str] = None
    from_addr: Optional[str] = Field(default=None, alias="from")
    subject: Optional[str] = None
    received_at: Optional[str] = None
    evidence_path: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)


class EventRecord(BaseModel):
    """Trace event entry for an enquiry."""

    ts: str
    node: str
    summary: str


class PendingApprovalCard(BaseModel):
    """Card item returned by GET /approvals/pending."""

    ticket_id: str
    student_name: str
    student_email: str
    question: str
    category: Optional[str] = None
    status: str
    escalation_reasons: list[str] = Field(default_factory=list)
    draft: Optional[str] = None
    confidence: Optional[float] = None
    created_at: str
    updated_at: str


class EnquirySummary(BaseModel):
    """List item returned by GET /enquiries."""

    ticket_id: str
    student_name: str
    student_email: str
    question: str
    channel: str
    category: Optional[str] = None
    status: str
    escalation_reasons: list[str] = Field(default_factory=list)
    created_at: str
    updated_at: str
    decision: Optional[str] = None


class EnquiryDetail(BaseModel):
    """Full enquiry detail returned by GET /enquiries/{ticket_id}."""

    ticket_id: str
    student_name: str
    student_email: str
    question: str
    channel: str
    status: str
    created_at: str
    updated_at: str
    enquiry_analysis: Optional[EnquiryAnalysis] = None
    evidence: list[Evidence] = Field(default_factory=list)
    conflicts: list[PolicyConflict] = Field(default_factory=list)
    draft: Optional[str] = None
    final_answer: Optional[str] = None
    review_issues: list[ReviewIssue] = Field(default_factory=list)
    escalation_reasons: list[str] = Field(default_factory=list)
    confidence: Optional[float] = None
    citations: list[str] = Field(default_factory=list)
    trace: list[EventRecord] = Field(default_factory=list)
    decision: Optional[str] = None
    decided_by: Optional[str] = None
    decision_note: Optional[str] = None
    decided_at: Optional[str] = None
    email_status: Optional[dict[str, Any]] = None


class StatsResponse(BaseModel):
    """Aggregate statistics returned by GET /stats."""

    total_enquiries: int
    by_status: dict[str, int]
    by_escalation_reason: dict[str, int]
    by_category: dict[str, int]
    average_time_to_approval_seconds: Optional[float] = None


class HealthResponse(BaseModel):
    """Health check response returned by GET /health."""

    status: str
    specialist_reachable: bool
    specialist_name: Optional[str] = None
    chroma_chunks: int


