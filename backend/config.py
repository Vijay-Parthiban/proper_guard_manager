from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parent


class Settings(BaseSettings):
    # Load ``backend/.env`` regardless of process working directory. This avoids confusing behavior
    # when starting uvicorn from the repo root or via tooling that doesn't preserve cwd.
    model_config = SettingsConfigDict(env_file=_BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/guardrails_manager"
    litellm_base_url: str = "http://localhost:4000"
    litellm_master_key: str = "sk-1234"
    """Comma-separated model_name aliases to show when LiteLLM returns friendly names (not groq/... paths). Empty uses built-in Groq+NVIDIA defaults; set to a single space to disable extras and use prefix-only."""
    litellm_extra_allowed_model_ids: str = ""
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    backend_public_url: str = "http://localhost:8000"
    api_prefix: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def litellm_extra_allowed_ids_set(self) -> frozenset[str]:
        from litellm_model_allowlist import parse_extra_ids

        raw = self.litellm_extra_allowed_model_ids
        if raw.strip() == "":
            return parse_extra_ids(None)
        if raw.strip() == "-":
            return frozenset()
        return parse_extra_ids(raw)


@lru_cache
def get_settings() -> Settings:
    return Settings()
