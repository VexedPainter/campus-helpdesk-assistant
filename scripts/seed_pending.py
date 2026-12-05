"""Seed 3 pending AWAITING_APPROVAL tickets via the running backend for staff UI demos."""

from __future__ import annotations

import sys
from pathlib import Path

import httpx

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.config import get_settings  # noqa: E402

BACKEND_BASE = "http://127.0.0.1:8000"


def main() -> int:
    settings = get_settings()
    headers = {"X-API-Key": settings.API_KEY, "Content-Type": "application/json"}
    tickets = [
        {
            "student_name": "Ananya Rao",
            "student_email": settings.TEST_INBOX_ADDRESS or "ananya.rao@git.edu",
            "question": "What is the minimum attendance required to write end-semester exams?",
            "channel": "web",
        },
        {
            "student_name": "Rohan Kulkarni",
            "student_email": settings.TEST_INBOX_ADDRESS or "rohan.kulkarni@git.edu",
            "question": "What is the hostel mess fee?",
            "channel": "web",
        },
        {
            "student_name": "Meera Iyer",
            "student_email": settings.TEST_INBOX_ADDRESS or "meera.iyer@git.edu",
            "question": "I missed my exam due to fever, can I get a re-exam?",
            "channel": "web",
        },
    ]

    with httpx.Client(timeout=130.0) as client:
        for item in tickets:
            resp = client.post(
                f"{BACKEND_BASE}/enquiries?wait=true",
                headers=headers,
                json=item,
            )
            resp.raise_for_status()
            data = resp.json()
            print(
                f"Seeded {data['ticket_id']} | status={data['status']} | "
                f"escalation_reasons={data.get('escalation_reasons')}"
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
