"""Default LiteLLM proxy model_name aliases for Groq + NVIDIA NIM when /v1/models returns aliases (not groq/... paths).

Override with LITELLM_EXTRA_ALLOWED_MODEL_IDS in .env. Exclude Ollama or other providers by not listing them.
"""

# Discovered from a typical Docker LiteLLM config (Groq + NVIDIA sections only).
DEFAULT_EXTRA_MODEL_IDS: tuple[str, ...] = (
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "Qwen3-32b",
    "Gpt-oss-120b",
    "deepseek-v3.2-nvidia",
    "qwen3.5-397b-a17b-nvidia",
    "nemotron-3-nano-30b-a3b-nvidia",
)


def parse_extra_ids(raw: str | None) -> frozenset[str]:
    if raw is None or not str(raw).strip():
        return frozenset(DEFAULT_EXTRA_MODEL_IDS)
    return frozenset(x.strip() for x in str(raw).split(",") if x.strip())


def provider_label_for_model(model_id: str) -> str:
    mid = model_id.lower()
    if mid.startswith("groq/"):
        return "groq"
    if mid.startswith("nvidia_nim/"):
        return "nvidia_nim"
    if "nvidia" in mid or mid.endswith("-nvidia"):
        return "nvidia_nim"
    return "groq"
