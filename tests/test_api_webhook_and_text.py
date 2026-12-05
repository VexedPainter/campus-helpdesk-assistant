"""Unit tests for n8n decision webhook X-API-Key header and Unicode hyphen normalization."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from fastapi.testclient import TestClient

from app.api.main import _build_email_content, _post_n8n_decision_webhook, app
from app.config import get_settings
from app.db import create_enquiry, init_db
from app.text import normalize_text


@pytest.mark.asyncio
async def test_n8n_decision_webhook_sends_x_api_key_header(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("APP_DB_PATH", str(tmp_path / "app.sqlite"))
    monkeypatch.setenv("API_KEY", "test-secret-key-123")
    monkeypatch.setenv("N8N_DECISION_WEBHOOK_URL", "http://127.0.0.1:5678/webhook/campus-decision")
    get_settings.cache_clear()

    init_db()
    row = create_enquiry(
        student_name="Aarav Mehta",
        student_email="aarav@git.edu",
        question="Attendance?",
        channel="n8n",
    )
    ticket_id = row["ticket_id"]

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.raise_for_status = MagicMock()

    mock_client = AsyncMock()
    mock_client.post = AsyncMock(return_value=mock_resp)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with patch("app.api.main.httpx.AsyncClient", return_value=mock_client):
        ok, err = await _post_n8n_decision_webhook(ticket_id, {"ticket_id": ticket_id})

    assert ok is True
    assert err is None
    mock_client.post.assert_awaited_once_with(
        "http://127.0.0.1:5678/webhook/campus-decision",
        json={"ticket_id": ticket_id},
        headers={"X-API-Key": "test-secret-key-123"},
    )
    get_settings.cache_clear()


def test_normalize_text_and_email_content_ascii_hyphens() -> None:
    raw = "For academic year 2025\u201126, end\u2011semester exams require 80% attendance (2024\u201325)."
    cleaned = normalize_text(raw)
    assert cleaned == "For academic year 2025-26, end-semester exams require 80% attendance (2024-25)."
    assert "\u2011" not in cleaned
    assert "\u2013" not in cleaned

    subject, text_body, html_body = _build_email_content(
        ticket_id="CH\u20112026\u20110003",
        student_name="Aarav Mehta",
        question="What is the minimum attendance for end\u2011semester exams in 2025\u201126?",
        final_answer=raw,
        citations=["Academic Circular: Attendance Eligibility Requirement for AY 2025-26, §1.1, 1.2, p.1"],
    )
    assert "CH-2026-0003" in subject
    assert "2025-26" in text_body and "end-semester" in text_body
    assert "2025-26" in html_body and "end-semester" in html_body
    for field in (subject, text_body, html_body):
        assert "\u2011" not in field
        assert "\u2013" not in field


def test_startup_warns_when_specialist_url_uses_localhost(tmp_path: Path, monkeypatch, caplog) -> None:
    monkeypatch.setenv("APP_DB_PATH", str(tmp_path / "app.sqlite"))
    monkeypatch.setenv("GRAPH_DB_PATH", str(tmp_path / "graph.sqlite"))
    monkeypatch.setenv("SPECIALIST_URL", "http://localhost:9001")
    get_settings.cache_clear()

    with caplog.at_level("WARNING", logger="uvicorn.error"):
        with TestClient(app):
            pass

    assert any("127.0.0.1" in rec.message and "localhost" in rec.message for rec in caplog.records)
    get_settings.cache_clear()

