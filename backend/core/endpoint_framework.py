"""Per-HTTP-endpoint framework selection (Guardrails AI validators + LLM Guard scanners).

None on a list field means \"use all enabled\" from the profile (backward compatible).
An empty list [] means \"run none\" for that layer on this endpoint.
"""

from __future__ import annotations

from schemas.profile import (
    EndpointFrameworkConfig,
    EndpointFrameworkSelection,
    GuardrailsValidatorItem,
    LlmGuardScannerItem,
    ProfileConfig,
)


def _filter_validators(
    validators: list[GuardrailsValidatorItem],
    names: list[str] | None,
) -> list[GuardrailsValidatorItem]:
    enabled = [v for v in validators if v.enabled]
    if names is None:
        return list(enabled)
    name_set = set(names)
    return [v for v in enabled if v.name in name_set]


def _filter_scanners(
    scanners: list[LlmGuardScannerItem],
    names: list[str] | None,
) -> list[LlmGuardScannerItem]:
    enabled = [s for s in scanners if s.enabled]
    if names is None:
        return list(enabled)
    name_set = set(names)
    return [s for s in enabled if s.name in name_set]


def get_endpoint_selection(cfg: ProfileConfig, endpoint_key: str) -> EndpointFrameworkSelection:
    ef: EndpointFrameworkConfig = cfg.endpoint_framework
    m: dict[str, EndpointFrameworkSelection] = {
        "input": ef.input,
        "retrieval": ef.retrieval,
        "context": ef.context,
        "output": ef.output,
        "full": ef.full,
    }
    return m.get(endpoint_key, EndpointFrameworkSelection())


def narrow_for_input_stages(cfg: ProfileConfig, sel: EndpointFrameworkSelection) -> ProfileConfig:
    """Guardrails + input scanners for input-like stages."""
    out = cfg.model_copy(deep=True)
    out.guardrails_ai.validators = _filter_validators(cfg.guardrails_ai.validators, sel.guardrails_input_stages)
    out.guardrails_ai.enabled = len(out.guardrails_ai.validators) > 0 and cfg.guardrails_ai.enabled
    out.llm_guard.input_scanners = _filter_scanners(cfg.llm_guard.input_scanners, sel.llm_guard_input_scanners)
    return out


def narrow_for_output_stage(cfg: ProfileConfig, sel: EndpointFrameworkSelection) -> ProfileConfig:
    """Guardrails + output scanners for the output stage."""
    out = cfg.model_copy(deep=True)
    out.guardrails_ai.validators = _filter_validators(cfg.guardrails_ai.validators, sel.guardrails_output_stage)
    out.guardrails_ai.enabled = len(out.guardrails_ai.validators) > 0 and cfg.guardrails_ai.enabled
    out.llm_guard.output_scanners = _filter_scanners(cfg.llm_guard.output_scanners, sel.llm_guard_output_scanners)
    return out


def narrow_for_context_endpoint(cfg: ProfileConfig, sel: EndpointFrameworkSelection) -> ProfileConfig:
    """Context route: legacy DetectPII-only when guardrails_input_stages is None; else custom subset."""
    from providers.composed_stages import context_stage_profile as legacy_context_profile

    if sel.guardrails_input_stages is None:
        base = legacy_context_profile(cfg)
    else:
        base = cfg.model_copy(deep=True)
        base.guardrails_ai.validators = _filter_validators(cfg.guardrails_ai.validators, sel.guardrails_input_stages)
        base.guardrails_ai.enabled = len(base.guardrails_ai.validators) > 0 and cfg.guardrails_ai.enabled
    base.llm_guard.input_scanners = _filter_scanners(cfg.llm_guard.input_scanners, sel.llm_guard_input_scanners)
    return base
