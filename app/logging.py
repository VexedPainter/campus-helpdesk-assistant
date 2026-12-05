"""Thread-safe JSON-lines logger writing structured events under logs/."""

from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_LOG_PATH = Path("logs/app.jsonl")
_WRITE_LOCK = threading.Lock()


def log_event(
    event_type: str,
    payload: dict[str, Any] | None = None,
    *,
    log_path: Path | str = DEFAULT_LOG_PATH,
) -> None:
    """Append a single JSON-line event to ``log_path``.

    Automatically adds a UTC ISO-8601 ``timestamp`` and ``event_type`` field.
    """
    target = Path(log_path)
    target.parent.mkdir(parents=True, exist_ok=True)

    record: dict[str, Any] = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "event_type": event_type,
        **(payload or {}),
    }
    line = json.dumps(record, ensure_ascii=False, default=str)

    with _WRITE_LOCK:
        with target.open("a", encoding="utf-8") as fh:
            fh.write(line + "\n")
