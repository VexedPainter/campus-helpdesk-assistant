"""In-process resumable evaluation runner using real LLM, real RAG, and real A2A specialist."""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import sys
from datetime import date
from pathlib import Path
from typing import Any

import yaml

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# Isolate eval persistence and A2A logs BEFORE importing app modules.
EVAL_DIR = PROJECT_ROOT / "data" / "eval"
EVAL_DIR.mkdir(parents=True, exist_ok=True)
os.environ["APP_DB_PATH"] = str(EVAL_DIR / "eval_app.sqlite")
os.environ["GRAPH_DB_PATH"] = str(EVAL_DIR / "eval_graph.sqlite")
os.environ["A2A_LOG_PATH"] = str(PROJECT_ROOT / "logs" / "eval_a2a.jsonl")

from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.db import create_enquiry, init_db  # noqa: E402
from app.graph.workflow import build_workflow  # noqa: E402
from app.rag.ingest import load_manifest  # noqa: E402

APP_LOG_PATH = PROJECT_ROOT / "logs" / "app.jsonl"
RESULTS_JSON_PATH = PROJECT_ROOT / "docs" / "evidence" / "eval_results.json"
REPORT_MD_PATH = PROJECT_ROOT / "docs" / "evidence" / "eval_report.md"


def _reset_eval_files(*, keep_results: bool) -> None:
    if not keep_results:
        for pattern in ("eval_app.sqlite*", "eval_graph.sqlite*"):
            for f in EVAL_DIR.glob(pattern):
                f.unlink(missing_ok=True)
        (PROJECT_ROOT / "logs" / "eval_a2a.jsonl").unlink(missing_ok=True)
        RESULTS_JSON_PATH.unlink(missing_ok=True)


def _is_daily_quota_error(err: str) -> bool:
    low = err.lower()
    return "tokens per day" in low or ("429" in low and ("tpd" in low or "per day" in low))


def _is_rate_limit_error(err: str) -> bool:
    low = err.lower()
    return any(tok in low for tok in ("429", "rate limit", "ratelimit", "rate_limit", "resource_exhausted", "503"))


def _extract_retry_after(err: str) -> str:
    m = re.search(r"try again in\s+([0-9hms\.]+)", err, re.IGNORECASE)
    if m:
        return m.group(1)
    m2 = re.search(r"retry[- ]after[:\s]+([^\s,;\"']+)", err, re.IGNORECASE)
    if m2:
        return m2.group(1)
    return "unknown"


def _count_log_lines() -> int:
    if not APP_LOG_PATH.exists():
        return 0
    return len(APP_LOG_PATH.read_text(encoding="utf-8").splitlines())


def _sum_tokens_since(start_line: int) -> dict[str, int]:
    if not APP_LOG_PATH.exists():
        return {"total_tokens": 0, "prompt_tokens": 0, "completion_tokens": 0}
    lines = APP_LOG_PATH.read_text(encoding="utf-8").splitlines()[start_line:]
    totals = {"total_tokens": 0, "prompt_tokens": 0, "completion_tokens": 0}
    for line in lines:
        if not line.strip():
            continue
        try:
            rec = json.loads(line)
        except json.JSONDecodeError:
            continue
        usage = rec.get("token_usage")
        if isinstance(usage, dict):
            totals["total_tokens"] += int(usage.get("total_tokens") or 0)
            totals["prompt_tokens"] += int(usage.get("prompt_tokens") or 0)
            totals["completion_tokens"] += int(usage.get("completion_tokens") or 0)
    return totals


def _check_case(
    case: dict[str, Any],
    state_values: dict[str, Any],
    doc_titles_by_id: dict[str, str],
) -> tuple[bool, list[str]]:
    failures: list[str] = []
    draft = str(state_values.get("draft") or "")
    draft_lower = draft.lower()
    reasons = list(state_values.get("escalation_reasons") or [])
    citations = [str(c) for c in (state_values.get("citations") or [])]
    evidence = list(state_values.get("evidence") or [])
    cited_text = " ".join(citations).lower()

    for req_reason in case.get("expected_reasons") or []:
        if req_reason not in reasons:
            failures.append(f"missing reason {req_reason} (got {reasons})")

    any_of = case.get("any_of_reasons") or []
    if any_of and not any(r in reasons for r in any_of):
        failures.append(f"expected one of {any_of} (got {reasons})")

    for forbidden_reason in case.get("forbid_reasons") or []:
        if forbidden_reason in reasons:
            failures.append(f"forbidden reason {forbidden_reason} present (got {reasons})")

    min_reasons = int(case.get("min_reasons") or 0)
    if min_reasons and len(reasons) < min_reasons:
        failures.append(f"expected >= {min_reasons} escalation reason(s) (got {reasons})")

    for needle in case.get("must_contain") or []:
        alternatives = [alt.strip() for alt in str(needle).split("|") if alt.strip()]
        if not any(alt.lower() in draft_lower for alt in alternatives):
            failures.append(f"draft missing '{needle}'")

    for doc_id in case.get("must_cite") or []:
        title = doc_titles_by_id.get(doc_id, "").lower()
        in_citations = bool(title and title in cited_text) or (doc_id.lower() in cited_text)
        in_draft = bool(title and title in draft_lower)
        in_evidence = any(e.get("doc_id") == doc_id for e in evidence) and (in_citations or in_draft)
        if not (in_citations or in_draft or in_evidence):
            failures.append(f"missing citation for {doc_id} (citations={citations})")

    for bad in case.get("must_not_contain") or []:
        if bad.lower() in draft_lower:
            failures.append(f"draft contains forbidden '{bad}'")

    return (len(failures) == 0), failures


def _save_outputs(
    results_by_id: dict[int, dict[str, Any]],
    cases: list[dict[str, Any]],
    today_str: str,
    model_name: str,
    specialist_url: str,
) -> tuple[int, int, int]:
    ordered = [results_by_id[c["id"]] for c in cases if c["id"] in results_by_id]
    RESULTS_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    RESULTS_JSON_PATH.write_text(json.dumps(ordered, indent=2), encoding="utf-8")

    passed = sum(1 for r in ordered if r.get("status") == "PASS")
    failed = sum(1 for r in ordered if r.get("status") == "FAIL")
    skipped = sum(1 for r in ordered if r.get("status") == "SKIPPED_RATE_LIMIT")

    lines = [
        f"# Evaluation Report ({passed}/{len(ordered)} Passed, {failed} Failed, {skipped} Rate-Limited)",
        "",
        f"- **Date Reference (`TODAY_OVERRIDE`)**: `{today_str}`",
        f"- **Model**: `{model_name}`",
        f"- **A2A Specialist**: `{specialist_url}`",
        "",
        "| ID | Status | Tokens | Question | Escalation Reasons | Failure / Note |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for r in ordered:
        st = r.get("status", "FAIL")
        tok = (r.get("token_usage") or {}).get("total_tokens", 0)
        reasons_s = ", ".join(r.get("escalation_reasons") or []) or "none"
        fail_s = "; ".join(r.get("failures") or []) or "—"
        q_s = str(r.get("question", "")).replace("|", "\\|")
        lines.append(f"| {r['id']} | **{st}** | {tok} | {q_s} | {reasons_s} | {fail_s} |")

    REPORT_MD_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return passed, failed, skipped


async def _run_single_case(
    graph: Any,
    case: dict[str, Any],
    today_str: str,
    doc_titles_by_id: dict[str, str],
) -> tuple[dict[str, Any], bool, str]:
    """Run one eval case. Returns ``(record, daily_quota_exhausted, retry_after)``."""
    last_err = ""
    start_log_line = _count_log_lines()

    for attempt in range(1, 4):
        row = create_enquiry(
            student_name=f"Eval Student {case['id']}",
            student_email=f"eval{case['id']}@git.edu",
            question=case["question"],
            channel="eval",
        )
        ticket_id = row["ticket_id"]
        config = {"configurable": {"thread_id": ticket_id}}
        initial_state = {
            "ticket_id": ticket_id,
            "student_name": row["student_name"],
            "student_email": row["student_email"],
            "question": case["question"],
            "channel": "eval",
            "today": today_str,
            "escalation_reasons": [],
        }
        try:
            await graph.ainvoke(initial_state, config=config)
            snap = await graph.aget_state(config)
            values = dict(snap.values)
            passed, failures = _check_case(case, values, doc_titles_by_id)
            usage = _sum_tokens_since(start_log_line)
            status = "PASS" if passed else "FAIL"
            return (
                {
                    "id": case["id"],
                    "ticket_id": ticket_id,
                    "question": case["question"],
                    "status": status,
                    "passed": passed,
                    "failures": failures,
                    "token_usage": usage,
                    "escalation_reasons": values.get("escalation_reasons") or [],
                    "citations": values.get("citations") or [],
                    "conflicts": (values.get("policy_analysis") or {}).get("conflicts") or [],
                    "review_verdict": values.get("review_verdict"),
                    "draft": values.get("draft") or "",
                },
                False,
                "",
            )
        except Exception as exc:
            last_err = f"{type(exc).__name__}: {exc}"
            if _is_daily_quota_error(last_err):
                retry_after = _extract_retry_after(last_err)
                usage = _sum_tokens_since(start_log_line)
                return (
                    {
                        "id": case["id"],
                        "ticket_id": ticket_id,
                        "question": case["question"],
                        "status": "SKIPPED_RATE_LIMIT",
                        "passed": False,
                        "failures": [f"Daily quota exhausted (retry after {retry_after})"],
                        "token_usage": usage,
                        "escalation_reasons": [],
                        "citations": [],
                        "conflicts": [],
                        "review_verdict": None,
                        "draft": "",
                    },
                    True,
                    retry_after,
                )
            if attempt < 3 and _is_rate_limit_error(last_err):
                await asyncio.sleep(10 * attempt)
                continue
            break

    usage = _sum_tokens_since(start_log_line)
    is_rl = _is_rate_limit_error(last_err)
    return (
        {
            "id": case["id"],
            "ticket_id": "ERROR",
            "question": case["question"],
            "status": "SKIPPED_RATE_LIMIT" if is_rl else "FAIL",
            "passed": False,
            "failures": [last_err],
            "token_usage": usage,
            "escalation_reasons": [],
            "citations": [],
            "conflicts": [],
            "review_verdict": None,
            "draft": "",
        },
        False,
        "",
    )


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run 16-case in-process evaluation.")
    parser.add_argument(
        "--resume",
        action="store_true",
        help="Skip cases that already have PASS or FAIL in docs/evidence/eval_results.json.",
    )
    parser.add_argument(
        "--only",
        type=str,
        default="",
        help="Comma-separated case IDs to run (e.g. --only=1,5,9).",
    )
    parser.add_argument(
        "--max-cases",
        type=int,
        default=0,
        help="Maximum number of cases to execute in this run (0 = unlimited).",
    )
    return parser.parse_args()


async def main_async() -> int:
    args = _parse_args()
    _reset_eval_files(keep_results=args.resume or bool(args.only))
    get_settings.cache_clear()
    settings = get_settings()
    init_db()

    today_str = (settings.TODAY_OVERRIDE or date.today()).isoformat()
    doc_titles_by_id = {d["doc_id"]: d["title"] for d in load_manifest()}
    cases = yaml.safe_load((PROJECT_ROOT / "tests" / "eval_cases.yaml").read_text(encoding="utf-8"))["cases"]

    results_by_id: dict[int, dict[str, Any]] = {}
    if RESULTS_JSON_PATH.exists():
        for item in json.loads(RESULTS_JSON_PATH.read_text(encoding="utf-8")):
            if "status" not in item:
                item["status"] = "PASS" if item.get("passed") else "FAIL"
            results_by_id[int(item["id"])] = item

    only_ids = {int(x.strip()) for x in args.only.split(",") if x.strip()} if args.only else set()

    ran_count = 0
    async with AsyncSqliteSaver.from_conn_string(settings.GRAPH_DB_PATH) as checkpointer:
        graph = build_workflow(checkpointer)
        for case in cases:
            cid = int(case["id"])
            if only_ids and cid not in only_ids:
                continue
            if args.resume and cid in results_by_id and results_by_id[cid].get("status") in ("PASS", "FAIL"):
                continue
            if args.max_cases and ran_count >= args.max_cases:
                break

            res, daily_exhausted, retry_after = await _run_single_case(
                graph, case, today_str, doc_titles_by_id
            )
            results_by_id[cid] = res
            ran_count += 1

            _save_outputs(
                results_by_id, cases, today_str, settings.LLM_MODEL, settings.SPECIALIST_URL
            )

            tok = (res.get("token_usage") or {}).get("total_tokens", 0)
            reason_str = "; ".join(res["failures"]) if res["failures"] else "OK"
            print(
                f"[{res['status']}] Case {cid:>2} (tokens={tok}): "
                f"{res['question'][:55]} -> {reason_str}"
            )

            if daily_exhausted:
                print(f"daily quota exhausted (retry after {retry_after})")
                break

            await asyncio.sleep(3.0)

    passed, failed, skipped = _save_outputs(
        results_by_id, cases, today_str, settings.LLM_MODEL, settings.SPECIALIST_URL
    )
    print(
        f"\nSaved partial/final results to {REPORT_MD_PATH} and {RESULTS_JSON_PATH}: "
        f"{passed} PASS, {failed} FAIL, {skipped} SKIPPED_RATE_LIMIT."
    )
    return 0 if passed >= 14 and failed == 0 and skipped == 0 else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main_async()))
