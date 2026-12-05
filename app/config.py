"""Application configuration loaded from environment variables and .env."""

from datetime import date
from functools import lru_cache
from typing import Optional

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed settings for the Campus Helpdesk Assistant backend and specialist."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # LLM
    GEMINI_API_KEY: str = Field(default="", description="Google Gemini API key.")
    GROQ_API_KEY: str = Field(default="", description="Optional Groq API key.")
    LLM_MODEL: str = Field(
        default="gemini/gemini-2.5-flash",
        description="LiteLLM model identifier used by CrewAI.",
    )

    # RAG / Embeddings
    EMBED_MODEL: str = Field(
        default="BAAI/bge-small-en-v1.5",
        description="SentenceTransformers embedding model name.",
    )
    CHROMA_DIR: str = Field(
        default="data/chroma",
        description="Persistent ChromaDB directory path.",
    )

    # Persistence
    GRAPH_DB_PATH: str = Field(
        default="data/graph_checkpoints.sqlite",
        description="SQLite path for LangGraph SqliteSaver checkpointer.",
    )
    APP_DB_PATH: str = Field(
        default="data/app.sqlite",
        description="SQLite path for application state and enquiry records.",
    )
    A2A_LOG_PATH: str = Field(
        default="logs/a2a_exchange.jsonl",
        description="JSONL log path for A2A specialist request/response exchanges.",
    )

    # Services & Security
    BACKEND_URL: str = Field(default="http://localhost:8000")
    SPECIALIST_URL: str = Field(default="http://localhost:9001")
    API_KEY: str = Field(
        default="",
        description="Shared secret expected in the X-API-Key header.",
    )
    CORS_ORIGINS: str = Field(
        default=(
            "http://localhost:3000,http://127.0.0.1:3000,"
            "http://localhost:5173,http://127.0.0.1:5173,"
            "http://localhost:4173,http://127.0.0.1:4173,"
            "http://localhost:8080,http://127.0.0.1:8080,"
            "http://localhost:5678,http://localhost:8000"
        ),
        description="Comma-separated list of allowed CORS origins.",
    )

    # n8n
    N8N_DECISION_WEBHOOK_URL: str = Field(
        default="",
        description="n8n webhook URL notified when a decision/approval is ready.",
    )

    # IMAP / Email verification
    IMAP_HOST: str = Field(default="")
    IMAP_USER: str = Field(default="")
    IMAP_PASSWORD: str = Field(default="")
    TEST_INBOX_ADDRESS: str = Field(default="")

    # Workflow & Retrieval Behaviour
    REQUIRE_APPROVAL_FOR_ALL: bool = Field(default=True)
    RELEVANCE_THRESHOLD: float = Field(default=0.65)
    LOW_CONFIDENCE_THRESHOLD: float = Field(default=0.6)
    MAX_REVISIONS: int = Field(default=2)
    TODAY_OVERRIDE: Optional[date] = Field(
        default=None,
        description="Optional ISO date (YYYY-MM-DD) used as 'today' for deadline answers.",
    )

    @field_validator("TODAY_OVERRIDE", mode="before")
    @classmethod
    def _empty_str_to_none(cls, value: object) -> object:
        """Allow empty TODAY_OVERRIDE= in .env without failing date parsing."""
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @property
    def cors_origins_list(self) -> list[str]:
        """Return CORS_ORIGINS parsed into a list of non-empty origin strings."""
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
