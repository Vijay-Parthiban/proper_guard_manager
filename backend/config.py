from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/guardrails_manager"
    litellm_base_url: str = Field(
        default="http://localhost:4000",
        description=(
            "LiteLLM Proxy OpenAI-compatible base URL (no /v1 suffix). "
            "Profile main_model_id, judge_model_id, and llm_guard_model_id are sent to POST {base}/v1/chat/completions "
            "with Authorization: Bearer LITELLM_MASTER_KEY."
        ),
    )
    litellm_master_key: str = Field(
        default="sk-1234",
        description="Bearer token for the LiteLLM Proxy (must match proxy general_settings.master_key).",
    )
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
