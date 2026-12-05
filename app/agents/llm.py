"""Factory for CrewAI LLM instances with exponential backoff on rate limits."""

from __future__ import annotations

import functools
from typing import Any, Callable, TypeVar

from crewai import LLM
from crewai.llms.base_llm import BaseLLM
from tenacity import (
    retry,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential_jitter,
)

from app.config import get_settings
from app.logging import log_event

F = TypeVar("F", bound=Callable[..., Any])


def _is_rate_limit_error(exc: BaseException) -> bool:
    """Return True if ``exc`` is a transient rate-limit/503 error (never retry daily TPD exhaustion)."""
    exc_name = type(exc).__name__.lower()
    message = str(exc).lower()
    if "tokens per day" in message or "tpd" in message:
        return False
    markers = (
        "429",
        "503",
        "rate limit",
        "ratelimit",
        "resource_exhausted",
        "quota",
        "too many requests",
        "unavailable",
        "high demand",
        "overloaded",
        "json_validate_failed",
    )
    return "ratelimit" in exc_name or any(marker in message for marker in markers)


def _log_retry(retry_state: Any) -> None:
    """Log rate-limit retry attempts without exposing credentials."""
    exc = retry_state.outcome.exception() if retry_state.outcome else None
    log_event(
        "llm_rate_limit_retry",
        {
            "attempt": retry_state.attempt_number,
            "error_type": type(exc).__name__ if exc else "unknown",
        },
    )


def _wrap_with_retry(fn: F) -> F:
    """Wrap a synchronous LLM call method with exponential-jitter backoff."""

    @retry(
        retry=retry_if_exception(_is_rate_limit_error),
        wait=wait_exponential_jitter(initial=2.0, max=60.0, jitter=2.0),
        stop=stop_after_attempt(5),
        before_sleep=_log_retry,
        reraise=True,
    )
    @functools.wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        return fn(*args, **kwargs)

    return wrapper  # type: ignore[return-value]


def get_llm(*, temperature: float = 0.1) -> BaseLLM:
    """Create a CrewAI LLM configured from settings with rate-limit retry/backoff."""
    settings = get_settings()
    model_name = settings.LLM_MODEL.strip()

    if model_name.startswith("groq/"):
        llm_kwargs: dict[str, Any] = {
            "model": model_name.removeprefix("groq/"),
            "provider": "openai",
            "base_url": "https://api.groq.com/openai/v1",
            "temperature": temperature,
        }
        if settings.GROQ_API_KEY:
            llm_kwargs["api_key"] = settings.GROQ_API_KEY
    else:
        llm_kwargs = {
            "model": model_name,
            "temperature": temperature,
        }
        if settings.GEMINI_API_KEY:
            llm_kwargs["api_key"] = settings.GEMINI_API_KEY

    llm = LLM(**llm_kwargs)

    # Wrap call() on the BaseLLM instance so CrewAI Agents inherit rate-limit/503
    # resilience without breaking isinstance(llm, BaseLLM).
    object.__setattr__(llm, "call", _wrap_with_retry(llm.call))
    return llm
