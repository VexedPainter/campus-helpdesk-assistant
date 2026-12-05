"""Environment verification script: config, one tiny LLM call, one embedding call."""

from __future__ import annotations

import sys
from pathlib import Path

# Ensure project root is importable when invoked as `python scripts/check_env.py`.
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from sentence_transformers import SentenceTransformer

from app.agents.llm import get_llm
from app.config import get_settings
from app.logging import log_event


def main() -> int:
    results: list[tuple[str, bool, str]] = []

    # 1. Config check
    try:
        settings = get_settings()
        has_key = bool(settings.GEMINI_API_KEY and "your-gemini-api-key" not in settings.GEMINI_API_KEY)
        if not has_key:
            results.append(("config", False, f"GEMINI_API_KEY missing or placeholder (model={settings.LLM_MODEL})"))
        else:
            results.append(("config", True, f"loaded (model={settings.LLM_MODEL}, embed={settings.EMBED_MODEL})"))
    except Exception as exc:
        results.append(("config", False, f"{type(exc).__name__}: {exc}"))
        _print_summary(results)
        return 1

    # 2. Tiny LLM call
    try:
        llm = get_llm()
        reply = llm.call("Reply with exactly the single word: OK")
        text = str(reply).strip()
        ok = bool(text)
        results.append(("llm", ok, f"response_len={len(text)}"))
    except Exception as exc:
        results.append(("llm", False, f"{type(exc).__name__}"))

    # 3. Embedding model load + single sentence embed
    try:
        model = SentenceTransformer(settings.EMBED_MODEL)
        vec = model.encode("Greenfield Institute of Technology attendance policy.")
        dim = len(vec)
        results.append(("embeddings", dim > 0, f"model={settings.EMBED_MODEL}, dim={dim}"))
    except Exception as exc:
        results.append(("embeddings", False, f"{type(exc).__name__}: {exc}"))

    # 4. JSONL logger check
    try:
        log_event(
            "env_check",
            {name: ok for name, ok, _ in results},
        )
        results.append(("jsonl_logger", True, "wrote logs/app.jsonl"))
    except Exception as exc:
        results.append(("jsonl_logger", False, f"{type(exc).__name__}: {exc}"))

    _print_summary(results)
    return 0 if all(ok for _, ok, _ in results) else 1


def _print_summary(results: list[tuple[str, bool, str]]) -> None:
    for name, ok, detail in results:
        status = "PASS" if ok else "FAIL"
        print(f"[{status}] {name}: {detail}")


if __name__ == "__main__":
    raise SystemExit(main())
