"""Live end-to-end demo runner through n8n intake -> backend decision -> Gmail IMAP verification."""

from __future__ import annotations

import json
import shutil
import sys
import time
from pathlib import Path
from typing import Any

import httpx

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.config import get_settings  # noqa: E402

N8N_INTAKE_URL = "http://localhost:5678/webhook/campus-enquiry"
BACKEND_BASE = "http://127.0.0.1:8000"
DEMO_EVIDENCE_DIR = PROJECT_ROOT / "docs" / "evidence" / "demo"


def _copy_matching_a2a(ticket_id: str, dest: Path) -> None:
    src = Path(get_settings().A2A_LOG_PATH)
    if not src.exists():
        dest.write_text("", encoding="utf-8")
        return
    matched: list[str] = []
    for line in src.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        try:
            if json.loads(line).get("ticket_id") == ticket_id:
                matched.append(line)
        except json.JSONDecodeError:
            continue
    dest.write_text("\n".join(matched) + ("\n" if matched else ""), encoding="utf-8")


def main() -> int:
    settings = get_settings()
    headers = {"X-API-Key": settings.API_KEY, "Content-Type": "application/json"}
    student_email = settings.TEST_INBOX_ADDRESS

    scenarios: list[dict[str, Any]] = [
        {
            "key": "a",
            "label": "Routine library question",
            "question": "How many books can a UG student borrow and for how long?",
            "decision": "approve",
            "edited_answer": None,
            "note": "Routine library rule approved.",
        },
        {
            "key": "b",
            "label": "Attendance conflict (edit_approve)",
            "question": "What is the minimum attendance required to write end-semester exams?",
            "decision": "edit_approve",
            "edited_answer": (
                "Staff confirmed: Per Academic Circular ACAD-2025-14, students must secure at "
                "least 80% attendance in each course for AY 2025-26 "
                "[Academic Circular: Attendance Eligibility Requirement for AY 2025-26, §1.1, 1.2, p.1]."
            ),
            "note": "Staff clarified 80% circular applies for AY 2025-26.",
        },
        {
            "key": "c",
            "label": "Hostel mess fee (reject)",
            "question": "What is the hostel mess fee?",
            "decision": "reject",
            "edited_answer": None,
            "note": "Out-of-scope / no policy evidence; send neutral referral.",
        },
        {
            "key": "d",
            "label": "Fee deadline supersession",
            "question": "Is the last date to pay fees 15 October?",
            "decision": "approve",
            "edited_answer": None,
            "note": "Supersession verified (31 Oct 2025).",
        },
    ]

    summary_rows: list[dict[str, Any]] = []
    with httpx.Client(timeout=140.0) as client:
        for sc in scenarios:
            print(f"\n=== Running scenario {sc['key']}: {sc['label']} ===")
            intake_payload = {
                "student_name": f"Demo Student {sc['key'].upper()}",
                "student_email": student_email,
                "question": sc["question"],
                "channel": "n8n",
            }
            intake_resp = client.post(N8N_INTAKE_URL, headers=headers, json=intake_payload)
            intake_resp.raise_for_status()
            intake_data = intake_resp.json()
            ticket_id = intake_data["ticket_id"]
            print(f"  Intake -> ticket_id={ticket_id}, status={intake_data.get('status')}")

            dec_payload = {
                "decision": sc["decision"],
                "edited_answer": sc["edited_answer"],
                "reviewer_name": "Dr. Priya Nair",
                "note": sc["note"],
            }
            dec_resp = client.post(
                f"{BACKEND_BASE}/enquiries/{ticket_id}/decision",
                headers=headers,
                json=dec_payload,
            )
            dec_resp.raise_for_status()
            dec_data = dec_resp.json()
            print(f"  Decision -> status={dec_data.get('status')}, n8n_notified={dec_data.get('n8n_notified')}")

            # Wait up to 150s for EMAIL_VERIFIED
            deadline = time.monotonic() + 150.0
            enq_data: dict[str, Any] = {}
            while time.monotonic() < deadline:
                try:
                    r = client.get(f"{BACKEND_BASE}/enquiries/{ticket_id}", headers=headers)
                    r.raise_for_status()
                    enq_data = r.json()
                    em = enq_data.get("email_status") or {}
                    if enq_data.get("status") == "EMAIL_VERIFIED" or em.get("verified") is True:
                        break
                except httpx.HTTPError:
                    pass
                time.sleep(5.0)

            sc_dir = DEMO_EVIDENCE_DIR / sc["key"]
            sc_dir.mkdir(parents=True, exist_ok=True)
            (sc_dir / "enquiry.json").write_text(json.dumps(enq_data, indent=2), encoding="utf-8")
            (sc_dir / "decision.json").write_text(
                json.dumps({"request": dec_payload, "response": dec_data}, indent=2),
                encoding="utf-8",
            )
            _copy_matching_a2a(ticket_id, sc_dir / "a2a_exchange.jsonl")

            ev_src = PROJECT_ROOT / "data" / "email_evidence" / f"{ticket_id}.json"
            ev_data: dict[str, Any] = {}
            if ev_src.exists():
                shutil.copy2(ev_src, sc_dir / "email_evidence.json")
                ev_data = json.loads(ev_src.read_text(encoding="utf-8"))

            em_status = enq_data.get("email_status") or {}
            verified = bool(em_status.get("verified"))
            msg_id = em_status.get("message_id") or ev_data.get("message_id") or ""
            reasons = enq_data.get("escalation_reasons") or []

            # Extra checks for b (edited text) and c (neutral referral subject)
            if sc["key"] == "b":
                assert "Staff confirmed:" in (enq_data.get("final_answer") or "")
            if sc["key"] == "c":
                subj = ev_data.get("subject") or ""
                assert "Referred to Staff" in subj, f"Expected neutral referral subject, got {subj!r}"

            summary_rows.append(
                {
                    "scenario": sc["key"],
                    "ticket": ticket_id,
                    "escalation_reasons": ", ".join(reasons) or "none",
                    "decision": sc["decision"],
                    "final_status": enq_data.get("status"),
                    "verified": verified,
                    "message_id": msg_id,
                }
            )

    md_lines = [
        "# Live Demo Summary",
        "",
        "| Scenario | Ticket | Escalation Reasons | Decision | Final Status | Verified | IMAP Message-ID |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    print("\n=== DEMO SUMMARY ===")
    for r in summary_rows:
        print(
            f"{r['scenario']} | {r['ticket']} | {r['escalation_reasons']} | "
            f"{r['decision']} | {r['final_status']} | {r['verified']} | {r['message_id']}"
        )
        md_lines.append(
            f"| {r['scenario']} | {r['ticket']} | {r['escalation_reasons']} | "
            f"{r['decision']} | {r['final_status']} | {r['verified']} | `{r['message_id']}` |"
        )

    summary_path = PROJECT_ROOT / "docs" / "evidence" / "demo_summary.md"
    summary_path.parent.mkdir(parents=True, exist_ok=True)
    summary_path.write_text("\n".join(md_lines) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
