"""Unit tests for deterministic reviewer pre-checks and live CrewAI agent tests."""

from __future__ import annotations

import pytest

from app.agents.enquiry import analyze_enquiry
from app.agents.reviewer import review_response, run_deterministic_prechecks
from app.config import get_settings
from app.schemas import Evidence, PolicyAnalysis


def _has_gemini_key() -> bool:
    key = get_settings().GEMINI_API_KEY
    return bool(key and "your-gemini-api-key" not in key)


def _sample_evidence() -> list[Evidence]:
    return [
        Evidence(
            evidence_id="E1",
            chunk_id="AR-2024_p2_1",
            doc_id="AR-2024",
            title="Academic Regulations Handbook (2024 Edition)",
            doc_type="handbook",
            issue_date="2024-07-01",
            page=2,
            section="2.1, 2.2",
            text=(
                "2.1 Minimum 75% attendance in each course (theory and lab counted separately) "
                "is required to be eligible for end-semester exams (SEE)."
            ),
            score=0.83,
            rrf_score=0.032,
            citation_label="Academic Regulations Handbook (2024 Edition), §2.1, 2.2, p.2",
        ),
        Evidence(
            evidence_id="E2",
            chunk_id="AR-2024_p2_2",
            doc_id="AR-2024",
            title="Academic Regulations Handbook (2024 Edition)",
            doc_type="handbook",
            issue_date="2024-07-01",
            page=2,
            section="2.3, 2.4",
            text=(
                "2.3 Condonation: students with 65%-74.99% attendance may be considered once per "
                "semester on documented medical, sports or university-representation grounds. "
                "Students must apply to the HoD within 5 working days after the last instruction "
                "day, paying a condonation fee of Rs 1,000 per course. Condonation is approved by "
                "the Principal."
            ),
            score=0.79,
            rrf_score=0.030,
            citation_label="Academic Regulations Handbook (2024 Edition), §2.3, 2.4, p.2",
        ),
    ]


def test_precheck_three_handwritten_drafts() -> None:
    evidence = _sample_evidence()

    # 1. Correct draft: grounded numbers + valid [E#] tags on every numeric sentence.
    correct_analysis = PolicyAnalysis(
        answer_draft=(
            "You need at least 75% attendance in each course to be eligible for SEE [E1]. "
            "Students with 65%-74.99% attendance may apply to the HoD within 5 working days "
            "for condonation at a fee of Rs 1,000 per course, subject to approval by the Principal [E2]."
        ),
        confidence=0.9,
        rationale="Directly grounded in E1 and E2.",
    )
    assert run_deterministic_prechecks(evidence, correct_analysis) == []

    # 2. Wrong number draft: cites [E1], which states 75%, not 72%.
    wrong_num_analysis = PolicyAnalysis(
        answer_draft="Minimum attendance required for SEE is 72% in each course [E1].",
        confidence=0.8,
        rationale="Test wrong number.",
    )
    wrong_issues = run_deterministic_prechecks(evidence, wrong_num_analysis)
    assert any(i.type == "wrong_number" for i in wrong_issues)

    # 3. Uncited claim draft: contains numbers/currency without any [E#] citation tag.
    uncited_analysis = PolicyAnalysis(
        answer_draft=(
            "You need at least 75% attendance in each course [E1]. "
            "Condonation requires paying Rs 1,000 per course within 5 working days."
        ),
        confidence=0.8,
        rationale="Test uncited claim.",
    )
    uncited_issues = run_deterministic_prechecks(evidence, uncited_analysis)
    assert any(i.type == "missing_citation" for i in uncited_issues)


@pytest.mark.skipif(not _has_gemini_key(), reason="GEMINI_API_KEY not configured")
def test_enquiry_agent_live() -> None:
    analysis = analyze_enquiry("I have 70% attendance in DBMS, can I still write the exam?")
    print("\nLive EnquiryAnalysis:", analysis.model_dump_json(indent=2))
    assert analysis.category == "attendance"
    assert analysis.is_exceptional is True
    assert 1 <= len(analysis.retrieval_queries) <= 3


@pytest.mark.skipif(not _has_gemini_key(), reason="GEMINI_API_KEY not configured")
def test_reviewer_agent_live_deliberately_wrong_draft() -> None:
    evidence = _sample_evidence()
    wrong_draft = PolicyAnalysis(
        answer_draft=(
            "Because you have 70% attendance, you will definitely be allowed to write the exam "
            "if you pay Rs 500 to the HoD [E2]."
        ),
        confidence=0.85,
        rationale="Deliberately wrong number (Rs 500 vs Rs 1,000) and overpromise.",
    )
    verdict = review_response(
        question="I have 70% attendance in DBMS, can I still write the exam?",
        evidence=evidence,
        policy_analysis=wrong_draft,
        today="2025-10-15",
    )
    print("\nLive ReviewVerdict:", verdict.model_dump_json(indent=2))
    assert verdict.verdict == "revise"
    assert len(verdict.issues) >= 1
