"""SQLite persistence layer for enquiries, events, emails, and ticket artifacts."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator, Optional

from app.config import get_settings


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _db_path() -> Path:
    path = Path(get_settings().APP_DB_PATH)
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


@contextmanager
def _connect(*, write: bool = False) -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(_db_path()), timeout=30.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        if write:
            conn.execute("BEGIN IMMEDIATE")
        yield conn
        if write:
            conn.commit()
    except Exception:
        if write:
            conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    """Create application tables if they do not already exist."""
    with _connect(write=True) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS enquiries (
                ticket_id TEXT PRIMARY KEY,
                student_name TEXT NOT NULL,
                student_email TEXT NOT NULL,
                question TEXT NOT NULL,
                channel TEXT NOT NULL,
                status TEXT NOT NULL,
                escalation_reasons TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                final_answer TEXT,
                decision TEXT,
                decided_by TEXT,
                decision_note TEXT,
                decided_at TEXT
            );

            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ticket_id TEXT NOT NULL,
                ts TEXT NOT NULL,
                node TEXT NOT NULL,
                summary TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_events_ticket_id ON events(ticket_id);

            CREATE TABLE IF NOT EXISTS emails (
                ticket_id TEXT PRIMARY KEY,
                sent_at TEXT,
                verified INTEGER NOT NULL DEFAULT 0,
                message_id TEXT,
                received_at TEXT,
                evidence TEXT
            );

            CREATE TABLE IF NOT EXISTS ticket_artifacts (
                ticket_id TEXT PRIMARY KEY,
                category TEXT,
                summary TEXT,
                payload_json TEXT NOT NULL DEFAULT '{}'
            );

            CREATE TABLE IF NOT EXISTS ticket_counters (
                year INTEGER PRIMARY KEY,
                last_seq INTEGER NOT NULL
            );
            """
        )


def create_enquiry(
    *,
    student_name: str,
    student_email: str,
    question: str,
    channel: str,
) -> dict[str, Any]:
    """Insert a new enquiry with sequential ticket_id like CH-2026-0001."""
    init_db()
    now = _utc_now()
    year = datetime.now(timezone.utc).year

    with _connect(write=True) as conn:
        row = conn.execute(
            "SELECT last_seq FROM ticket_counters WHERE year = ?", (year,)
        ).fetchone()
        next_seq = (int(row["last_seq"]) + 1) if row else 1
        conn.execute(
            """
            INSERT INTO ticket_counters (year, last_seq) VALUES (?, ?)
            ON CONFLICT(year) DO UPDATE SET last_seq = excluded.last_seq
            """,
            (year, next_seq),
        )
        ticket_id = f"CH-{year}-{next_seq:04d}"

        conn.execute(
            """
            INSERT INTO enquiries (
                ticket_id, student_name, student_email, question, channel,
                status, escalation_reasons, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ticket_id,
                student_name,
                student_email,
                question,
                channel,
                "RECEIVED",
                "[]",
                now,
                now,
            ),
        )
        conn.execute(
            "INSERT INTO events (ticket_id, ts, node, summary) VALUES (?, ?, ?, ?)",
            (ticket_id, now, "api", f"Enquiry received via channel '{channel}'."),
        )

    return {
        "ticket_id": ticket_id,
        "student_name": student_name,
        "student_email": student_email,
        "question": question,
        "channel": channel,
        "status": "RECEIVED",
        "escalation_reasons": [],
        "created_at": now,
        "updated_at": now,
    }


def add_event(ticket_id: str, node: str, summary: str) -> None:
    """Append a trace event for ``ticket_id``."""
    now = _utc_now()
    with _connect(write=True) as conn:
        conn.execute(
            "INSERT INTO events (ticket_id, ts, node, summary) VALUES (?, ?, ?, ?)",
            (ticket_id, now, node, summary),
        )


def update_enquiry(
    ticket_id: str,
    *,
    status: Optional[str] = None,
    escalation_reasons: Optional[list[str]] = None,
    final_answer: Optional[str] = None,
    clear_final_answer: bool = False,
    decision: Optional[str] = None,
    decided_by: Optional[str] = None,
    decision_note: Optional[str] = None,
    decided_at: Optional[str] = None,
) -> None:
    """Update fields on an enquiry row."""
    now = _utc_now()
    updates: list[str] = ["updated_at = ?"]
    params: list[Any] = [now]

    if status is not None:
        updates.append("status = ?")
        params.append(status)
    if escalation_reasons is not None:
        updates.append("escalation_reasons = ?")
        params.append(json.dumps(escalation_reasons))
    if clear_final_answer:
        updates.append("final_answer = NULL")
    elif final_answer is not None:
        updates.append("final_answer = ?")
        params.append(final_answer)
    if decision is not None:
        updates.append("decision = ?")
        params.append(decision)
    if decided_by is not None:
        updates.append("decided_by = ?")
        params.append(decided_by)
    if decision_note is not None:
        updates.append("decision_note = ?")
        params.append(decision_note)
    if decided_at is not None:
        updates.append("decided_at = ?")
        params.append(decided_at)

    params.append(ticket_id)
    sql = f"UPDATE enquiries SET {', '.join(updates)} WHERE ticket_id = ?"
    with _connect(write=True) as conn:
        conn.execute(sql, params)


def save_ticket_artifacts(
    ticket_id: str,
    *,
    category: Optional[str],
    summary: str,
    payload: dict[str, Any],
) -> None:
    """Persist structured workflow outputs (analysis, evidence, review, citations) for API reads."""
    with _connect(write=True) as conn:
        conn.execute(
            """
            INSERT INTO ticket_artifacts (ticket_id, category, summary, payload_json)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(ticket_id) DO UPDATE SET
                category = excluded.category,
                summary = excluded.summary,
                payload_json = excluded.payload_json
            """,
            (ticket_id, category, summary, json.dumps(payload, default=str)),
        )


def upsert_email_status(
    ticket_id: str,
    *,
    sent_at: Optional[str] = None,
    verified: Optional[bool] = None,
    message_id: Optional[str] = None,
    received_at: Optional[str] = None,
    evidence: Optional[dict[str, Any]] = None,
) -> None:
    """Insert or update the email delivery/verification record for ``ticket_id``."""
    with _connect(write=True) as conn:
        existing = conn.execute(
            "SELECT * FROM emails WHERE ticket_id = ?", (ticket_id,)
        ).fetchone()
        cur_sent = sent_at if sent_at is not None else (existing["sent_at"] if existing else None)
        cur_ver = (
            int(verified)
            if verified is not None
            else (int(existing["verified"]) if existing else 0)
        )
        cur_msg = (
            message_id if message_id is not None else (existing["message_id"] if existing else None)
        )
        cur_rec = (
            received_at if received_at is not None else (existing["received_at"] if existing else None)
        )
        cur_ev = (
            json.dumps(evidence, default=str)
            if evidence is not None
            else (existing["evidence"] if existing else None)
        )
        conn.execute(
            """
            INSERT INTO emails (ticket_id, sent_at, verified, message_id, received_at, evidence)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(ticket_id) DO UPDATE SET
                sent_at = excluded.sent_at,
                verified = excluded.verified,
                message_id = excluded.message_id,
                received_at = excluded.received_at,
                evidence = excluded.evidence
            """,
            (ticket_id, cur_sent, cur_ver, cur_msg, cur_rec, cur_ev),
        )


def _decode_row(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["escalation_reasons"] = json.loads(d.get("escalation_reasons") or "[]")
    return d


def get_enquiry_detail(ticket_id: str) -> Optional[dict[str, Any]]:
    """Return full combined enquiry, artifact, trace, and email detail for ``ticket_id``."""
    init_db()
    with _connect(write=False) as conn:
        row = conn.execute(
            "SELECT * FROM enquiries WHERE ticket_id = ?", (ticket_id,)
        ).fetchone()
        if not row:
            return None

        enq = _decode_row(row)
        art_row = conn.execute(
            "SELECT category, summary, payload_json FROM ticket_artifacts WHERE ticket_id = ?",
            (ticket_id,),
        ).fetchone()
        artifacts = json.loads(art_row["payload_json"]) if art_row else {}
        summary = art_row["summary"] if art_row else ""
        category = art_row["category"] if art_row else None

        event_rows = conn.execute(
            "SELECT ts, node, summary FROM events WHERE ticket_id = ? ORDER BY id ASC",
            (ticket_id,),
        ).fetchall()
        trace = [dict(r) for r in event_rows]

        email_row = conn.execute(
            "SELECT * FROM emails WHERE ticket_id = ?", (ticket_id,)
        ).fetchone()
        email_status = None
        if email_row:
            email_status = dict(email_row)
            email_status["verified"] = bool(email_status["verified"])
            if email_status.get("evidence"):
                email_status["evidence"] = json.loads(email_status["evidence"])

    policy_analysis = artifacts.get("policy_analysis") or {}
    review_verdict = artifacts.get("review_verdict") or {}

    return {
        **enq,
        "category": category,
        "summary": summary,
        "enquiry_analysis": artifacts.get("enquiry_analysis"),
        "evidence": artifacts.get("evidence") or [],
        "conflicts": policy_analysis.get("conflicts") or [],
        "draft": artifacts.get("draft") or policy_analysis.get("answer_draft"),
        "review_issues": review_verdict.get("issues") or [],
        "confidence": policy_analysis.get("confidence"),
        "citations": artifacts.get("citations") or [],
        "trace": trace,
        "email_status": email_status,
    }


def list_enquiries(
    *,
    status: Optional[str] = None,
    limit: int = 50,
) -> list[dict[str, Any]]:
    """List enquiries filtered by optional status, newest first."""
    init_db()
    params: list[Any] = []
    where = ""
    if status:
        where = "WHERE e.status = ?"
        params.append(status)
    params.append(limit)

    sql = f"""
        SELECT e.*, a.category
        FROM enquiries e
        LEFT JOIN ticket_artifacts a ON e.ticket_id = a.ticket_id
        {where}
        ORDER BY e.created_at DESC
        LIMIT ?
    """
    with _connect(write=False) as conn:
        rows = conn.execute(sql, params).fetchall()
    return [_decode_row(r) for r in rows]


def list_pending_approvals() -> list[dict[str, Any]]:
    """Return pending approval cards (newest first)."""
    init_db()
    sql = """
        SELECT e.*, a.category, a.payload_json
        FROM enquiries e
        LEFT JOIN ticket_artifacts a ON e.ticket_id = a.ticket_id
        WHERE e.status = 'AWAITING_APPROVAL'
        ORDER BY e.created_at DESC
    """
    with _connect(write=False) as conn:
        rows = conn.execute(sql).fetchall()

    cards: list[dict[str, Any]] = []
    for row in rows:
        d = _decode_row(row)
        payload = json.loads(d.pop("payload_json", None) or "{}")
        policy_analysis = payload.get("policy_analysis") or {}
        cards.append(
            {
                "ticket_id": d["ticket_id"],
                "student_name": d["student_name"],
                "student_email": d["student_email"],
                "question": d["question"],
                "category": d.get("category"),
                "status": d["status"],
                "escalation_reasons": d["escalation_reasons"],
                "draft": payload.get("draft") or policy_analysis.get("answer_draft"),
                "confidence": policy_analysis.get("confidence"),
                "created_at": d["created_at"],
                "updated_at": d["updated_at"],
            }
        )
    return cards


def get_stats() -> dict[str, Any]:
    """Compute counts by status, escalation reason, category, and average time-to-approval."""
    init_db()
    with _connect(write=False) as conn:
        rows = conn.execute(
            """
            SELECT e.status, e.escalation_reasons, e.created_at, e.decided_at, a.category
            FROM enquiries e
            LEFT JOIN ticket_artifacts a ON e.ticket_id = a.ticket_id
            """
        ).fetchall()

    by_status: dict[str, int] = {}
    by_reason: dict[str, int] = {}
    by_category: dict[str, int] = {}
    approval_durations: list[float] = []

    for row in rows:
        st = row["status"]
        by_status[st] = by_status.get(st, 0) + 1

        cat = row["category"] or "unclassified"
        by_category[cat] = by_category.get(cat, 0) + 1

        for reason in json.loads(row["escalation_reasons"] or "[]"):
            by_reason[reason] = by_reason.get(reason, 0) + 1

        if row["decided_at"] and row["created_at"]:
            try:
                t_created = datetime.fromisoformat(row["created_at"])
                t_decided = datetime.fromisoformat(row["decided_at"])
                approval_durations.append(max(0.0, (t_decided - t_created).total_seconds()))
            except ValueError:
                pass

    avg_approval = (
        round(sum(approval_durations) / len(approval_durations), 3)
        if approval_durations
        else None
    )
    return {
        "total_enquiries": len(rows),
        "by_status": by_status,
        "by_escalation_reason": by_reason,
        "by_category": by_category,
        "average_time_to_approval_seconds": avg_approval,
    }
