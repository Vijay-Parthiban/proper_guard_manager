"""Default LiteLLM proxy model_name aliases for Groq + NVIDIA NIM when /v1/models returns aliases (not groq/... paths).

Override with LITELLM_EXTRA_ALLOWED_MODEL_IDS in .env. Exclude Ollama or other providers by not listing them.
"""

# Discovered from a typical Docker LiteLLM config (Groq + NVIDIA sections only).
#
# Note: LiteLLM's `/v1/models` may return either:
# - Provider-qualified ids like `groq/<model>` and `nvidia_nim/<model>`, OR
# - Alias ids from your config.yaml `model_name` (e.g. `groq-main`, `nim-main`).
#
# We allow a small set of common aliases by default so local dev "just works".
DEFAULT_EXTRA_MODEL_IDS: tuple[str, ...] = (
    # Common local alias names (see docker-services/litellm/guardrails_specific.yaml)
    "groq-main",
    "groq-judge",
    "nim-main",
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
    # Alias conventions
    if mid.startswith("nim-") or mid.endswith("-nvidia"):
        return "nvidia_nim"
    if mid.startswith("groq-"):
        return "groq"
    if "nvidia" in mid or mid.endswith("-nvidia"):
        return "nvidia_nim"
    return "groq"
