"""IMAP SSL receipt verification for approved helpdesk emails."""

from __future__ import annotations

import email
import email.parser
import email.policy
import email.utils
import imaplib
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.config import get_settings
from app.db import add_event, update_enquiry, upsert_email_status
from app.logging import log_event

EVIDENCE_DIR = Path("data/email_evidence")
POLL_INTERVAL_SECONDS = 5


def _decode_header_bytes(raw_headers: bytes) -> dict[str, Any]:
    """Parse RFC 5322 headers into a sanitized dict (headers only, no secrets)."""
    msg = email.parser.BytesParser(policy=email.policy.default).parsebytes(raw_headers)
    received_raw = msg.get("Date")
    received_iso: str | None = None
    if received_raw:
        try:
            dt = email.utils.parsedate_to_datetime(received_raw)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            received_iso = dt.astimezone(timezone.utc).isoformat()
        except Exception:
            received_iso = str(received_raw)

    return {
        "message_id": str(msg.get("Message-ID") or "").strip() or None,
        "from": str(msg.get("From") or "").strip() or None,
        "to": str(msg.get("To") or "").strip() or None,
        "subject": str(msg.get("Subject") or "").strip() or None,
        "date_header": str(received_raw).strip() if received_raw else None,
        "received_at": received_iso,
    }


def _poll_imap_once(
    conn: imaplib.IMAP4_SSL,
    ticket_id: str,
) -> dict[str, Any] | None:
    """Search INBOX for a message whose Subject contains ``ticket_id``."""
    conn.select("INBOX", readonly=True)
    status, data = conn.search(None, "SUBJECT", f'"{ticket_id}"')
    if status != "OK" or not data or not data[0]:
        return None

    msg_nums = data[0].split()
    if not msg_nums:
        return None

    # Inspect the newest matching message headers only.
    latest_num = msg_nums[-1]
    fetch_status, msg_data = conn.fetch(latest_num, "(BODY.PEEK[HEADER])")
    if fetch_status != "OK" or not msg_data:
        return None

    for item in msg_data:
        if isinstance(item, tuple) and len(item) >= 2 and isinstance(item[1], (bytes, bytearray)):
            parsed = _decode_header_bytes(bytes(item[1]))
            subject = parsed.get("subject") or ""
            if ticket_id in subject:
                return parsed
    return None


def verify_email(ticket_id: str, wait_seconds: int = 90) -> dict[str, Any]:
    """Poll the configured IMAP SSL inbox every 5s for an email mentioning ``ticket_id``.

    Saves headers-only evidence (never credentials) to ``data/email_evidence/<ticket_id>.json``,
    updates the ``emails`` table, and sets enquiry status to ``EMAIL_VERIFIED`` if found.
    """
    settings = get_settings()
    if not settings.IMAP_HOST or not settings.IMAP_USER or not settings.IMAP_PASSWORD:
        raise ValueError("IMAP_HOST, IMAP_USER, and IMAP_PASSWORD must be configured for email verification.")

    deadline = time.monotonic() + max(1, wait_seconds)
    found_headers: dict[str, Any] | None = None

    conn = imaplib.IMAP4_SSL(settings.IMAP_HOST, 993)
    try:
        conn.login(settings.IMAP_USER, settings.IMAP_PASSWORD)
        while True:
            found_headers = _poll_imap_once(conn, ticket_id)
            if found_headers is not None:
                break
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            time.sleep(min(POLL_INTERVAL_SECONDS, remaining))
            conn.noop()
    finally:
        try:
            conn.logout()
        except Exception:
            pass

    checked_at = datetime.now(timezone.utc).isoformat()
    if found_headers is not None:
        result: dict[str, Any] = {
            "found": True,
            "message_id": found_headers.get("message_id"),
            "from": found_headers.get("from"),
            "subject": found_headers.get("subject"),
            "received_at": found_headers.get("received_at") or checked_at,
        }
        evidence_payload = {
            "ticket_id": ticket_id,
            "checked_at": checked_at,
            "imap_host": settings.IMAP_HOST,
            "mailbox": "INBOX",
            **found_headers,
            "found": True,
        }
    else:
        result = {
            "found": False,
            "message_id": None,
            "from": None,
            "subject": None,
            "received_at": None,
        }
        evidence_payload = {
            "ticket_id": ticket_id,
            "checked_at": checked_at,
            "imap_host": settings.IMAP_HOST,
            "mailbox": "INBOX",
            "found": False,
        }

    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    evidence_path = EVIDENCE_DIR / f"{ticket_id}.json"
    evidence_path.write_text(json.dumps(evidence_payload, indent=2), encoding="utf-8")

    upsert_email_status(
        ticket_id,
        verified=bool(result["found"]),
        message_id=result["message_id"],
        received_at=result["received_at"],
        evidence=evidence_payload,
    )

    if result["found"]:
        update_enquiry(ticket_id, status="EMAIL_VERIFIED")
        add_event(
            ticket_id,
            "verify_email",
            f"IMAP verified email receipt (message_id={result['message_id']}).",
        )
    else:
        add_event(
            ticket_id,
            "verify_email",
            f"IMAP verification timed out after {wait_seconds}s without finding ticket email.",
        )

    log_event(
        "email_verification",
        {
            "ticket_id": ticket_id,
            "found": result["found"],
            "message_id": result["message_id"],
            "evidence_path": str(evidence_path),
        },
    )

    return {
        **result,
        "evidence_path": str(evidence_path),
    }
