"""OpenAI SDK clients aimed at the LiteLLM OpenAI-compatible proxy (/v1)."""

from functools import lru_cache

from openai import AsyncOpenAI, OpenAI

from config import get_settings


def _openai_base_url() -> str:
    s = get_settings()
    base = s.litellm_base_url.rstrip("/")
    if base.endswith("/v1"):
        return base
    return f"{base}/v1"


@lru_cache
def get_openai_litellm_sync() -> OpenAI:
    s = get_settings()
    return OpenAI(base_url=_openai_base_url(), api_key=s.litellm_master_key)


@lru_cache
def get_openai_litellm_async() -> AsyncOpenAI:
    s = get_settings()
    return AsyncOpenAI(base_url=_openai_base_url(), api_key=s.litellm_master_key)
