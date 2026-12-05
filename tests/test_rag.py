"""RAG retrieval and relevance threshold tests."""

from __future__ import annotations

import pytest

from app.config import get_settings
from app.rag.retriever import max_relevance, retrieve


def test_attendance_conflict_both_docs_in_top_3() -> None:
    results = retrieve(["minimum attendance for exams"], k=6)
    top3 = results[:3]
    top3_docs = {r.doc_id for r in top3}
    assert "AR-2024" in top3_docs
    assert "ACAD-2025-14" in top3_docs
    assert any("2.1" in r.section and r.doc_id == "AR-2024" for r in top3)
    assert max_relevance(results) > get_settings().RELEVANCE_THRESHOLD


def test_fee_deadline_supersession_both_docs_returned() -> None:
    results = retrieve(["last date to pay tuition fee"], k=6)
    doc_ids = {r.doc_id for r in results}
    assert "FIN-2025-09" in doc_ids
    assert "FIN-2025-11" in doc_ids
    assert max_relevance(results) > get_settings().RELEVANCE_THRESHOLD


@pytest.mark.parametrize(
    ("query", "expected_doc", "expected_clause_fragment"),
    [
        ("late fee per day", "FIN-2025-09", "3"),
        ("lost library book", "LIB-2025", "2.3"),
        ("revaluation deadline", "EX-2025", "4.1"),
        ("library hours exam period", "LIB-2025", "3.1"),
    ],
)
def test_specific_queries_return_right_clause_in_top_3(
    query: str, expected_doc: str, expected_clause_fragment: str
) -> None:
    results = retrieve([query], k=6)
    top3 = results[:3]
    print(f"\n[answerable] {query!r} -> max_relevance={max_relevance(results):.4f}")
    assert any(
        r.doc_id == expected_doc and expected_clause_fragment in r.section
        for r in top3
    ), f"Expected {expected_doc} §{expected_clause_fragment} in top 3, got {[(r.doc_id, r.section) for r in top3]}"
    assert max_relevance(results) > get_settings().RELEVANCE_THRESHOLD


@pytest.mark.parametrize("query", ["hostel mess fee", "bus pass renewal"])
def test_unanswerable_queries_below_relevance_threshold(query: str) -> None:
    threshold = get_settings().RELEVANCE_THRESHOLD
    results = retrieve([query], k=6)
    score = max_relevance(results)
    print(f"\n[unanswerable] {query!r} -> max_relevance={score:.4f} (threshold={threshold})")
    assert score < threshold
