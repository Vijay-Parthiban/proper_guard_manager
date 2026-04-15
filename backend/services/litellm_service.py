"""HTTP client for the LiteLLM Proxy OpenAI-compatible API (/v1/models, /v1/chat/completions).

Profile ``main_model_id`` / ``judge_model_id`` (and LLM judge fallbacks in providers) resolve to ``model``
in chat completion requests — no direct provider keys in this service; the proxy routes to Groq, Ollama, etc.
"""

from typing import Any

import httpx

from config import get_settings
from litellm_model_allowlist import provider_label_for_model


def _allowed_model_id(model_id: str, extra_aliases: frozenset[str]) -> bool:
    mid = model_id.lower()
    if mid.startswith("groq/") or mid.startswith("nvidia_nim/"):
        return True
    if model_id in extra_aliases:
        return True
    return False


class LiteLLMClient:
    def __init__(self) -> None:
        self._settings = get_settings()
        self._base = self._settings.litellm_base_url.rstrip("/")
        self._headers = {
            "Authorization": f"Bearer {self._settings.litellm_master_key}",
            "Content-Type": "application/json",
        }

    async def fetch_models_raw(self) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(f"{self._base}/v1/models", headers=self._headers)
            r.raise_for_status()
            return r.json()

    async def list_filtered_models(self) -> list[dict[str, Any]]:
        data = await self.fetch_models_raw()
        extra = self._settings.litellm_extra_allowed_ids_set
        out: list[dict[str, Any]] = []
        for item in data.get("data", []):
            mid = item.get("id", "")
            if not _allowed_model_id(mid, extra):
                continue
            provider = provider_label_for_model(mid)
            out.append(
                {
                    "id": mid,
                    "object": item.get("object", "model"),
                    "owned_by": item.get("owned_by"),
                    "provider": provider,
                }
            )
        return out

    async def chat_completion(
        self,
        model: str,
        messages: list[dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int = 1024,
    ) -> dict[str, Any]:
        body = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        async with httpx.AsyncClient(timeout=120.0) as client:
            r = await client.post(
                f"{self._base}/v1/chat/completions",
                headers=self._headers,
                json=body,
            )
            r.raise_for_status()
            return r.json()

    def extract_message_text(self, completion: dict[str, Any]) -> str:
        choices = completion.get("choices") or []
        if not choices:
            return ""
        msg = choices[0].get("message") or {}
        return (msg.get("content") or "").strip()

    async def ping(self) -> bool:
        try:
            await self.fetch_models_raw()
            return True
        except Exception:
            return False
