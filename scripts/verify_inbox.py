"""Manual IMAP inbox verification CLI: python scripts/verify_inbox.py <ticket_id>."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.emailcheck import verify_email


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify email receipt via IMAP SSL.")
    parser.add_argument("ticket_id", help="Ticket ID to search in subject (e.g. CH-2026-0001).")
    parser.add_argument("--wait", type=int, default=30, help="Max wait time in seconds (default 30).")
    args = parser.parse_args()

    result = verify_email(args.ticket_id, wait_seconds=args.wait)
    print(json.dumps(result, indent=2))
    return 0 if result.get("found") else 1


if __name__ == "__main__":
    raise SystemExit(main())
