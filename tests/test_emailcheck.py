"""Unit tests for IMAP receipt verification (app/emailcheck.py) and /verify-email route."""

from __future__ import annotations

import json
from pathlib import Path
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app import emailcheck
from app.api.main import app
from app.config import get_settings
from app.db import create_enquiry, get_enquiry_detail, init_db


def test_verify_email_finds_matching_headers_and_saves_evidence(tmp_path: Path, monkeypatch) -> None:
    db_path = tmp_path / "test_app.sqlite"
    ev_dir = tmp_path / "email_evidence"
    monkeypatch.setenv("APP_DB_PATH", str(db_path))
    monkeypatch.setenv("IMAP_HOST", "imap.test.local")
    monkeypatch.setenv("IMAP_USER", "helpdesk@test.local")
    monkeypatch.setenv("IMAP_PASSWORD", "super-secret-app-pass")
    get_settings.cache_clear()
    monkeypatch.setattr(emailcheck, "EVIDENCE_DIR", ev_dir)

    init_db()
    row = create_enquiry(
        student_name="Test Student",
        student_email="student@test.local",
        question="Attendance rules?",
        channel="n8n",
    )
    ticket_id = row["ticket_id"]

    raw_headers = (
        f"From: helpdesk@test.local\r\n"
        f"To: student@test.local\r\n"
        f"Subject: [GIT Helpdesk {ticket_id}] Response to\r\n"
        f" your =?utf-8?q?enquiry_=E2=80=94_Verified?=\r\n"
        f"Message-ID: <abc-123-{ticket_id}@mail.test.local>\r\n"
        f"Date: Sat, 05 Dec 2026 14:40:00 +0530\r\n\r\n"
    ).encode("utf-8")

    mock_conn = MagicMock()
    mock_conn.select.return_value = ("OK", [b"1"])
    mock_conn.search.return_value = ("OK", [b"1"])
    mock_conn.fetch.return_value = ("OK", [(b"1 (BODY[HEADER] {120})", raw_headers)])

    with patch("app.emailcheck.imaplib.IMAP4_SSL", return_value=mock_conn):
        result = emailcheck.verify_email(ticket_id, wait_seconds=5)

    assert result["found"] is True
    assert result["message_id"] == f"<abc-123-{ticket_id}@mail.test.local>"
    assert result["subject"] == f"[GIT Helpdesk {ticket_id}] Response to your enquiry \u2014 Verified"
    assert result["received_at"] == "2026-12-05T09:10:00+00:00"

    evidence_file = ev_dir / f"{ticket_id}.json"
    assert evidence_file.exists()
    evidence_text = evidence_file.read_text(encoding="utf-8")
    assert "super-secret-app-pass" not in evidence_text
    evidence_json = json.loads(evidence_text)
    assert evidence_json["found"] is True
    assert evidence_json["message_id"] == result["message_id"]

    detail = get_enquiry_detail(ticket_id)
    assert detail is not None
    assert detail["status"] == "EMAIL_VERIFIED"
    assert detail["email_status"]["verified"] is True
    assert detail["email_status"]["message_id"] == result["message_id"]

    get_settings.cache_clear()


def test_verify_email_api_route_wires_to_emailcheck(tmp_path: Path, monkeypatch) -> None:
    db_path = tmp_path / "test_api_app.sqlite"
    ev_dir = tmp_path / "email_evidence_api"
    monkeypatch.setenv("APP_DB_PATH", str(db_path))
    monkeypatch.setenv("GRAPH_DB_PATH", str(tmp_path / "graph.sqlite"))
    monkeypatch.setenv("API_KEY", "unit-test-key")
    monkeypatch.setenv("IMAP_HOST", "imap.test.local")
    monkeypatch.setenv("IMAP_USER", "helpdesk@test.local")
    monkeypatch.setenv("IMAP_PASSWORD", "secret-pass")
    get_settings.cache_clear()
    monkeypatch.setattr(emailcheck, "EVIDENCE_DIR", ev_dir)

    init_db()
    row = create_enquiry(
        student_name="Test Student",
        student_email="student@test.local",
        question="Fee deadline?",
        channel="n8n",
    )
    ticket_id = row["ticket_id"]

    raw_headers = (
        f"From: helpdesk@test.local\r\n"
        f"To: student@test.local\r\n"
        f"Subject: [GIT Helpdesk {ticket_id}] Response to your enquiry\r\n"
        f"Message-ID: <route-{ticket_id}@mail.test.local>\r\n"
        f"Date: Wed, 02 Dec 2026 14:45:00 +0000\r\n\r\n"
    ).encode("utf-8")

    mock_conn = MagicMock()
    mock_conn.select.return_value = ("OK", [b"1"])
    mock_conn.search.return_value = ("OK", [b"1"])
    mock_conn.fetch.return_value = ("OK", [(b"1 (BODY[HEADER] {120})", raw_headers)])

    with patch("app.emailcheck.imaplib.IMAP4_SSL", return_value=mock_conn):
        with TestClient(app) as client:
            resp = client.post(
                f"/enquiries/{ticket_id}/verify-email",
                headers={"X-API-Key": "unit-test-key"},
                json={"wait_seconds": 5},
            )

    assert resp.status_code == 200
    data = resp.json()
    assert data["found"] is True
    assert data["message_id"] == f"<route-{ticket_id}@mail.test.local>"

    get_settings.cache_clear()
