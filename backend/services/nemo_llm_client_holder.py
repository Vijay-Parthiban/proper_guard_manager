"""Holds LiteLLM client + resolved model id for NeMo Guardrails LangChain adapter (per-request)."""

from __future__ import annotations

from services.litellm_service import LiteLLMClient

_client: LiteLLMClient | None = None
_resolved_model_id: str | None = None


def attach_litellm_client(client: LiteLLMClient) -> None:
    global _client
    _client = client


def set_resolved_model_id(model_id: str | None) -> None:
    global _resolved_model_id
    _resolved_model_id = model_id


def get_litellm_client() -> LiteLLMClient:
    if _client is None:
        raise RuntimeError("LiteLLM client not attached; initialize NeMoRailsRuntime first")
    return _client


def get_resolved_model_id() -> str:
    if not _resolved_model_id or not str(_resolved_model_id).strip():
        raise RuntimeError("Resolved model id not set for NeMo LiteLLM call")
    return str(_resolved_model_id).strip()
