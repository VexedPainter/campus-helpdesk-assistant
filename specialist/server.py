"""Standalone A2A server for the GIT Policy Specialist (default port 9001)."""

from __future__ import annotations

import uvicorn
from a2a.server.events import InMemoryQueueManager
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.routes import create_agent_card_routes, create_jsonrpc_routes
from a2a.server.tasks import InMemoryTaskStore
from a2a.types.a2a_pb2 import (
    AgentCapabilities,
    AgentCard,
    AgentInterface,
    AgentSkill,
)
from a2a.utils.constants import PROTOCOL_VERSION_CURRENT, TransportProtocol
from fastapi import FastAPI

from app.config import get_settings
from specialist.executor import PolicySpecialistExecutor


def build_agent_card(base_url: str) -> AgentCard:
    """Construct the A2A AgentCard for the GIT Policy Specialist."""
    rpc_url = base_url.rstrip("/") + "/"
    return AgentCard(
        name="GIT Policy Specialist",
        description=(
            "Analyzes Greenfield Institute of Technology (GIT) policy evidence, "
            "detects conflicts, and drafts grounded, cited answers."
        ),
        version="1.0.0",
        supported_interfaces=[
            AgentInterface(
                url=rpc_url,
                protocol_binding=TransportProtocol.JSONRPC,
                protocol_version=PROTOCOL_VERSION_CURRENT,
            )
        ],
        capabilities=AgentCapabilities(streaming=False),
        default_input_modes=["application/json"],
        default_output_modes=["application/json"],
        skills=[
            AgentSkill(
                id="policy_analysis",
                name="Policy Analysis",
                description=(
                    "Analyze GIT attendance, examination, fee, and library policies "
                    "strictly from supplied evidence."
                ),
                tags=["attendance", "exams", "fees", "library"],
                input_modes=["application/json"],
                output_modes=["application/json"],
            )
        ],
    )


def create_app() -> FastAPI:
    """Create the FastAPI application serving the A2A agent card and JSON-RPC endpoints."""
    settings = get_settings()
    agent_card = build_agent_card(settings.SPECIALIST_URL)
    request_handler = DefaultRequestHandler(
        agent_executor=PolicySpecialistExecutor(),
        task_store=InMemoryTaskStore(),
        agent_card=agent_card,
        queue_manager=InMemoryQueueManager(),
    )

    app = FastAPI(title="GIT Policy Specialist A2A Server", version="1.0.0")
    for route in create_agent_card_routes(agent_card):
        app.router.routes.append(route)
    for route in create_jsonrpc_routes(request_handler, rpc_url="/"):
        app.router.routes.append(route)
    return app


app = create_app()


def main() -> None:
    uvicorn.run("specialist.server:app", host="0.0.0.0", port=9001, log_level="info")


if __name__ == "__main__":
    main()
