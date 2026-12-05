"""Reset runtime SQLite DBs, JSONL logs, and email evidence (never touches docs/chroma/evidence)."""

from __future__ import annotations

import sys
from pathlib import Path

import httpx

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _backend_is_running() -> bool:
    try:
        resp = httpx.get("http://127.0.0.1:8000/health", timeout=2.0)
        return resp.status_code < 500
    except Exception:
        return False


def main() -> int:
    if _backend_is_running():
        print(
            "ERROR: Backend at http://127.0.0.1:8000/health is currently running. "
            "Stop the backend server first before running reset_state.py."
        )
        return 1

    answer = input(
        "This will delete data/app.sqlite*, data/graph_checkpoints.sqlite*, "
        "logs/*.jsonl, and data/email_evidence/*. Type 'yes' to confirm: "
    ).strip()
    if answer != "yes":
        print("Aborted.")
        return 1

    targets: list[Path] = []
    data_dir = PROJECT_ROOT / "data"
    targets.extend(data_dir.glob("app.sqlite*"))
    targets.extend(data_dir.glob("graph_checkpoints.sqlite*"))
    targets.extend((PROJECT_ROOT / "logs").glob("*.jsonl"))

    ev_dir = data_dir / "email_evidence"
    if ev_dir.exists():
        for item in ev_dir.iterdir():
            if item.is_file() and item.name != ".gitkeep":
                targets.append(item)

    removed = 0
    for path in targets:
        if path.exists():
            path.unlink()
            print(f"Deleted: {path.relative_to(PROJECT_ROOT)}")
            removed += 1

    print(f"Reset complete ({removed} file(s) removed). data/docs, data/chroma, and docs/evidence untouched.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
