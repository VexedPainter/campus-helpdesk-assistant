"""A2A client for consulting the GIT Policy Specialist service."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from a2a.client.card_resolver import A2ACardResolver
from a2a.client.client import ClientConfig
from a2a.client.client_factory import ClientFactory
from a2a.types.a2a_pb2 import (
    Message,
    Part,
    Role,
    SendMessageRequest,
    TaskState,
)
from google.protobuf.json_format import MessageToDict, ParseDict
from google.protobuf.struct_pb2 import Value

from app.config import get_settings
from app.logging import log_event
from app.schemas import PolicyAnalysis, SpecialistRequest

A2A_LOG_PATH = Path("logs/a2a_exchange.jsonl")
A2A_TIMEOUT_SECONDS = 90.0


def _a2a_log_path() -> Path:
    return Path(get_settings().A2A_LOG_PATH)


class SpecialistUnavailable(RuntimeError):
    """Raised when the Policy Specialist A2A service cannot be reached or fails."""


async def fetch_agent_card(base_url: str | None = None) -> dict[str, Any]:
    """Fetch and return the Policy Specialist's A2A Agent Card as a dict."""
    url = (base_url or get_settings().SPECIALIST_URL).rstrip("/")
    async with httpx.AsyncClient(timeout=A2A_TIMEOUT_SECONDS) as http_client:
        resolver = A2ACardResolver(httpx_client=http_client, base_url=url)
        card = await resolver.get_agent_card()
        return MessageToDict(card)


def _extract_analysis_from_parts(parts: list[Part]) -> dict[str, Any]:
    for part in parts:
        part_dict = MessageToDict(part)
        if "data" in part_dict and isinstance(part_dict["data"], dict):
            return part_dict["data"]
        if part.text:
            return json.loads(part.text)
    raise ValueError("Artifact contains no JSON data or text part.")


async def _send_once(req: SpecialistRequest, base_url: str) -> tuple[PolicyAnalysis, str, str]:
    """Execute one A2A round-trip and return ``(PolicyAnalysis, task_id, card_name)``."""
    payload = req.model_dump(mode="json")

    async with httpx.AsyncClient(timeout=A2A_TIMEOUT_SECONDS) as http_client:
        resolver = A2ACardResolver(httpx_client=http_client, base_url=base_url)
        card = await resolver.get_agent_card()
        card_name = card.name

        factory = ClientFactory(ClientConfig(httpx_client=http_client, streaming=False))
        client = factory.create(card)

        msg = Message(
            message_id=str(uuid.uuid4()),
            role=Role.ROLE_USER,
            parts=[
                Part(
                    data=ParseDict(payload, Value()),
                    media_type="application/json",
                )
            ],
        )

        request_ts = datetime.now(timezone.utc).isoformat()
        task_id = ""
        extracted_dict: dict[str, Any] | None = None
        raw_response_events: list[dict[str, Any]] = []

        async for event in client.send_message(SendMessageRequest(message=msg)):
            event_dict = MessageToDict(event)
            raw_response_events.append(event_dict)

            if event.HasField("task"):
                task = event.task
                task_id = task.id
                if task.status.state == TaskState.TASK_STATE_FAILED:
                    err_parts = [p.text for p in task.status.message.parts if p.text]
                    raise SpecialistUnavailable(
                        f"Specialist task {task_id} failed: {' '.join(err_parts) or 'unknown error'}"
                    )
                for artifact in task.artifacts:
                    extracted_dict = _extract_analysis_from_parts(list(artifact.parts))
            elif event.HasField("artifact_update"):
                task_id = task_id or event.artifact_update.task_id
                extracted_dict = _extract_analysis_from_parts(list(event.artifact_update.artifact.parts))
            elif event.HasField("status_update"):
                task_id = task_id or event.status_update.task_id
                if event.status_update.status.state == TaskState.TASK_STATE_FAILED:
                    err_parts = [p.text for p in event.status_update.status.message.parts if p.text]
                    raise SpecialistUnavailable(
                        f"Specialist task {task_id} failed: {' '.join(err_parts) or 'unknown error'}"
                    )

        if extracted_dict is None:
            raise SpecialistUnavailable("Policy Specialist completed without returning an artifact.")

        analysis = PolicyAnalysis.model_validate(extracted_dict)

        log_event(
            "a2a_exchange",
            {
                "ticket_id": req.ticket_id,
                "task_id": task_id,
                "card_name": card_name,
                "request_timestamp": request_ts,
                "response_timestamp": datetime.now(timezone.utc).isoformat(),
                "request": payload,
                "response": analysis.model_dump(mode="json"),
                "raw_events": raw_response_events,
            },
            log_path=_a2a_log_path(),
        )
        return analysis, task_id, card_name


async def consult_specialist(request: SpecialistRequest | dict[str, Any]) -> PolicyAnalysis:
    """Discover the Policy Specialist agent card, send the task, and return PolicyAnalysis.

    Retries once on transient transport/server failures. Raises ``SpecialistUnavailable``
    if both attempts fail.
    """
    req = request if isinstance(request, SpecialistRequest) else SpecialistRequest.model_validate(request)
    base_url = get_settings().SPECIALIST_URL.rstrip("/")

    last_exc: Exception | None = None
    for attempt in (1, 2):
        try:
            analysis, _, _ = await _send_once(req, base_url)
            return analysis
        except Exception as exc:
            last_exc = exc
            log_event(
                "a2a_exchange_error",
                {
                    "ticket_id": req.ticket_id,
                    "attempt": attempt,
                    "error_type": type(exc).__name__,
                    "error": str(exc),
                },
                log_path=_a2a_log_path(),
            )

    raise SpecialistUnavailable(
        f"Policy Specialist unavailable after 2 attempts: {type(last_exc).__name__}: {last_exc}"
    ) from last_exc
