"""Build Guardrails Hub validator instances from profile rows (hub API + param mapping).

See https://hub.guardrailsai.com/ per-validator ``__init__`` and
https://guardrailsai.com/docs/concepts/validator_on_fail_actions for ``on_fail``.
"""

from __future__ import annotations

import importlib
import inspect
import json
from typing import Any

from guardrails.types.on_fail import OnFailAction

from config import get_settings
from providers.base import StageContext
from schemas.profile import GuardrailsValidatorItem
from services.openai_litellm_client import get_openai_litellm_sync

# PyPI packages (``pip install guardrails-grhub-*``) — used if ``guardrails.hub`` was not patched by the CLI.
_HUB_PACKAGE_FALLBACK: dict[str, str] = {
    "BanList": "guardrails_grhub_ban_list",
    "CompetitorCheck": "guardrails_grhub_competitor_check",
    "DetectPII": "guardrails_grhub_detect_pii",
    "ToxicLanguage": "guardrails_grhub_toxic_language",
    "ValidLength": "guardrails_grhub_valid_length",
    "RestrictToTopic": "tryolabs_grhub_restricttotopic",
}


def _get_hub_validator_class(name: str) -> type | None:
    try:
        import guardrails.hub as gh

        cls = getattr(gh, name, None)
        if isinstance(cls, type):
            return cls
    except ImportError:
        pass
    mod_name = _HUB_PACKAGE_FALLBACK.get(name)
    if not mod_name:
        return None
    try:
        mod = importlib.import_module(mod_name)
        cls = getattr(mod, name, None)
        return cls if isinstance(cls, type) else None
    except ImportError:
        return None


def profile_on_fail_to_guardrails(of: str) -> OnFailAction:
    if of == "fix":
        return OnFailAction.FIX
    if of == "reask":
        return OnFailAction.REASK
    return OnFailAction.REFRAIN


def litellm_guard_parse_kwargs() -> dict[str, Any]:
    """Hub validators that call OpenAI read credentials via ``Guard.parse(..., **kwargs)``."""
    s = get_settings()
    base = s.litellm_base_url.rstrip("/")
    api_base = base if base.endswith("/v1") else f"{base}/v1"
    return {"api_key": s.litellm_master_key, "api_base": api_base}


def _normalize_word_list(raw: Any) -> list[str]:
    if isinstance(raw, str):
        return [x.strip() for x in raw.replace("\n", ",").split(",") if x.strip()]
    if isinstance(raw, list):
        return [str(x).strip() for x in raw if str(x).strip()]
    return []


def _filter_init_kwargs(cls: type, kwargs: dict[str, Any]) -> dict[str, Any]:
    sig = inspect.signature(cls.__init__)
    allowed = {p.name for p in sig.parameters.values() if p.name != "self"}
    return {k: v for k, v in kwargs.items() if k in allowed}


def restrict_to_topic_litellm_callable(ctx: StageContext):
    """``RestrictToTopic`` expects ``llm_callable(text, topics) -> list[str]`` (topic names present)."""

    def _fn(text: str, topics: list[str]) -> list[str]:
        model = ctx.judge_model or ctx.main_model
        if not model:
            raise ValueError("RestrictToTopic requires main_model or judge_model for LiteLLM")
        client = get_openai_litellm_sync()
        response = client.chat.completions.create(
            model=model,
            response_format={"type": "json_object"},
            messages=[
                {
                    "role": "user",
                    "content": (
                        "Given a text and a list of topics, return a valid json object with a key "
                        '"topics_present" listing which topics from the list appear in the text. '
                        "If none apply, use an empty list.\n\n"
                        f'Text:\n"""\n{text}\n"""\n\nTopics:\n{topics}\n'
                    ),
                },
            ],
        )
        raw = response.choices[0].message.content
        if not raw:
            return []
        data = json.loads(raw)
        out = data.get("topics_present", [])
        return out if isinstance(out, list) else []

    return _fn


def _map_profile_params_to_hub_init(name: str, params: dict[str, Any], ctx: StageContext) -> dict[str, Any]:
    """Map profile ``params`` JSON to hub constructor kwargs (before ``on_fail`` / signature filter)."""
    p = dict(params)
    if name == "BanList":
        words = _normalize_word_list(p.get("banned_words") or p.get("banned_terms") or [])
        return {"banned_words": words, "max_l_dist": int(p.get("max_l_dist", 1))}
    if name == "ValidLength":
        mn = p.get("min_chars", p.get("min"))
        mx = p.get("max_chars", p.get("max"))
        out: dict[str, Any] = {}
        if mn is not None:
            out["min"] = int(mn)
        if mx is not None:
            out["max"] = int(mx)
        return out
    if name == "CompetitorCheck":
        return {"competitors": _normalize_word_list(p.get("competitors") or [])}
    if name == "ToxicLanguage":
        vm = str(p.get("validation_method", "sentence")).lower()
        if vm in ("full_text", "full"):
            p["validation_method"] = "full"
        else:
            p["validation_method"] = "sentence"
        out_t: dict[str, Any] = {
            "threshold": float(p.get("threshold", 0.5)),
            "validation_method": p["validation_method"],
        }
        if "device" in p:
            out_t["device"] = p["device"]
        if p.get("model_name") is not None:
            out_t["model_name"] = p["model_name"]
        return out_t
    if name == "DetectPII":
        return {"pii_entities": p.get("pii_entities", "pii")}
    if name == "RestrictToTopic":
        topics = p.get("topics") or p.get("valid_topics") or []
        invalid = list(p.get("invalid_topics") or [])
        out_r: dict[str, Any] = {
            "valid_topics": list(topics) if topics else None,
            "invalid_topics": invalid,
            "disable_classifier": bool(p.get("disable_classifier", True)),
            "disable_llm": bool(p.get("disable_llm", False)),
            "llm_callable": restrict_to_topic_litellm_callable(ctx),
        }
        if p.get("zero_shot_threshold") is not None:
            out_r["zero_shot_threshold"] = float(p["zero_shot_threshold"])
        if p.get("llm_threshold") is not None:
            out_r["llm_threshold"] = int(p["llm_threshold"])
        if p.get("model") is not None:
            out_r["model"] = p["model"]
        if p.get("device") is not None:
            out_r["device"] = p["device"]
        return out_r
    return {}


def build_hub_validator_class(v: GuardrailsValidatorItem, ctx: StageContext) -> tuple[type | None, str | None]:
    """Resolve hub (or in-tree) validator class. Returns ``(None, reason)`` if unavailable."""
    if v.name == "DocumentFormat":
        try:
            from providers.guardrails_document_format_validator import DocumentFormat

            return DocumentFormat, None
        except ImportError as exc:
            return None, f"DocumentFormat import failed: {exc!s}"

    cls = _get_hub_validator_class(v.name)
    if cls is None or not isinstance(cls, type):
        return None, (
            f"Validator {v.name!r} not installed — pip install the matching guardrails-grhub-* wheel "
            f'or run ``guardrails hub install`` (see https://hub.guardrailsai.com/)'
        )
    return cls, None


def build_guardrails_validator_instance(
    v: GuardrailsValidatorItem,
    ctx: StageContext,
) -> tuple[Any | None, str | None]:
    """Instantiate a hub-style validator with profile ``params`` and ``on_fail``.

    Returns ``(instance, None)`` or ``(None, error_or_skip_message)``.
    """
    cls, err = build_hub_validator_class(v, ctx)
    if cls is None:
        return None, err or "unknown class resolution error"

    if v.name == "RestrictToTopic" and not (ctx.judge_model or ctx.main_model):
        return None, "RestrictToTopic requires main_model or judge_model for LiteLLM llm_callable"

    if v.name == "DocumentFormat":
        try:
            return cls(
                on_fail=profile_on_fail_to_guardrails(v.on_fail),
                **dict(v.params),
            ), None
        except Exception as exc:  # noqa: BLE001
            return None, f"DocumentFormat instantiation failed: {exc!s}"

    mapped = _map_profile_params_to_hub_init(v.name, dict(v.params), ctx)
    kwargs: dict[str, Any] = dict(mapped)

    sig = inspect.signature(cls.__init__)
    if "on_fail" in sig.parameters:
        kwargs["on_fail"] = profile_on_fail_to_guardrails(v.on_fail)

    filtered = _filter_init_kwargs(cls, kwargs)
    try:
        return cls(**filtered), None
    except Exception as exc:  # noqa: BLE001
        return None, f"{v.name} instantiation failed: {exc!s}"


def hub_parse_metadata(v: GuardrailsValidatorItem) -> dict[str, Any]:
    """Optional ``metadata`` for ``Guard.parse`` (validator-specific overrides)."""
    meta: dict[str, Any] = {}
    if v.name == "DetectPII" and v.params.get("pii_entities") is not None:
        meta["pii_entities"] = v.params.get("pii_entities")
    if v.name == "RestrictToTopic":
        p = dict(v.params)
        topics = p.get("topics") or p.get("valid_topics") or []
        if topics:
            meta["valid_topics"] = list(topics)
        inv = p.get("invalid_topics")
        if inv:
            meta["invalid_topics"] = list(inv)
    return meta
