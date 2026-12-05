"""Smoke test for the standalone Policy Specialist A2A server and client."""

from __future__ import annotations

import asyncio
import json
import sys
from datetime import date
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.a2a.client import A2A_LOG_PATH, consult_specialist, fetch_agent_card
from app.config import get_settings
from app.rag.retriever import retrieve
from app.schemas import SpecialistRequest


async def main() -> int:
    settings = get_settings()
    today_str = (settings.TODAY_OVERRIDE or date.today()).isoformat()

    print("=== 1. Fetching Agent Card ===")
    card = await fetch_agent_card()
    print(json.dumps(card, indent=2))

    print("\n=== 2. Retrieving Evidence ===")
    question = "What is the minimum attendance required for end-semester exams?"
    evidence = retrieve(["minimum attendance for exams"], k=6)
    print(f"Retrieved {len(evidence)} evidence chunks:")
    for item in evidence:
        print(f"  [{item.evidence_id}] {item.doc_id} | {item.citation_label} (score={item.score:.4f})")

    print("\n=== 3. Consulting Policy Specialist via A2A ===")
    req = SpecialistRequest(
        ticket_id="SMOKE-001",
        question=question,
        category="attendance",
        today=today_str,
        evidence=evidence,
        revision_feedback=None,
    )
    analysis = await consult_specialist(req)

    print("\n=== 4. Latest Raw Exchange (logs/a2a_exchange.jsonl) ===")
    if A2A_LOG_PATH.exists():
        last_line = A2A_LOG_PATH.read_text(encoding="utf-8").strip().splitlines()[-1]
        print(json.dumps(json.loads(last_line), indent=2))

    print("\n=== 5. Parsed PolicyAnalysis ===")
    print(analysis.model_dump_json(indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
