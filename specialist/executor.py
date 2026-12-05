"""A2A AgentExecutor for the GIT Policy Specialist."""

from __future__ import annotations

import asyncio
import json
from typing import Any

from a2a.server.agent_execution import AgentExecutor, RequestContext
from a2a.server.events.event_queue_v2 import EventQueue
from a2a.server.tasks import TaskUpdater
from a2a.types.a2a_pb2 import Message, Part, Role, Task, TaskState, TaskStatus
from google.protobuf.json_format import MessageToDict, ParseDict
from google.protobuf.struct_pb2 import Value

from app.logging import log_event
from app.schemas import SpecialistRequest
from specialist.agent import analyze_policy


def _extract_payload(context: RequestContext) -> dict[str, Any]:
    """Extract the JSON request dict from a data part or JSON text part."""
    message = context.message
    if message is None or not message.parts:
        raise ValueError("Incoming A2A message has no parts.")

    for part in message.parts:
        part_dict = MessageToDict(part)
        if "data" in part_dict and isinstance(part_dict["data"], dict):
            return part_dict["data"]
        if part.text:
            return json.loads(part.text)

    raise ValueError("Incoming A2A message contains neither a data part nor JSON text.")


class PolicySpecialistExecutor(AgentExecutor):
    """Executes PolicyAnalysis tasks via CrewAI and returns the result as a JSON artifact."""

    async def execute(self, context: RequestContext, event_queue: EventQueue) -> None:
        task_id = context.task_id or "unknown-task"
        context_id = context.context_id or "unknown-context"
        updater = TaskUpdater(event_queue, task_id=task_id, context_id=context_id)

        if not context.current_task:
            await event_queue.enqueue_event(
                Task(
                    id=task_id,
                    context_id=context_id,
                    status=TaskStatus(state=TaskState.TASK_STATE_SUBMITTED),
                    history=[context.message] if context.message else [],
                )
            )

        try:
            payload = _extract_payload(context)
            request = SpecialistRequest.model_validate(payload)
            await updater.update_status(TaskState.TASK_STATE_WORKING)

            analysis = await asyncio.to_thread(analyze_policy, request)
            analysis_dict = analysis.model_dump(mode="json")

            artifact_part = Part(
                data=ParseDict(analysis_dict, Value()),
                media_type="application/json",
            )
            await updater.add_artifact(
                parts=[artifact_part],
                name="policy_analysis",
            )
            await updater.complete()
        except Exception as exc:
            log_event(
                "specialist_executor_error",
                {"task_id": task_id, "error_type": type(exc).__name__, "error": str(exc)},
            )
            err_msg = Message(
                role=Role.ROLE_AGENT,
                parts=[Part(text=f"{type(exc).__name__}: {exc}")],
            )
            await updater.update_status(TaskState.TASK_STATE_FAILED, message=err_msg)

    async def cancel(self, context: RequestContext, event_queue: EventQueue) -> None:
        task_id = context.task_id or "unknown-task"
        context_id = context.context_id or "unknown-context"
        updater = TaskUpdater(event_queue, task_id=task_id, context_id=context_id)
        await updater.update_status(TaskState.TASK_STATE_CANCELED)
