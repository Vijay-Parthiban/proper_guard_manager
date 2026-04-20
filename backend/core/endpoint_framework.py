"""Per-HTTP-endpoint framework selection (Guardrails AI validators + LLM Guard scanners).

Embedded lists on ``EndpointFrameworkSelection`` take precedence: each route owns full validator/scanner rows.

Legacy behavior: ``None`` on a name list means \"use all enabled\" from the profile library (backward compatible).
An empty list ``[]`` means \"run none\" for that layer on this endpoint.
"""

from __future__ import annotations

from schemas.profile import (
    EndpointFrameworkConfig,
    EndpointFrameworkSelection,
    GuardrailsValidatorItem,
    LlmGuardScannerItem,
    ModelSelection,
    ProfileConfig,
)


def _filter_validators(
    validators: list[GuardrailsValidatorItem],
    names: list[str] | None,
) -> list[GuardrailsValidatorItem]:
    enabled = [v for v in validators if v.enabled]
    if names is None:
        # DocumentFormat applies only to POST /validate/document-ingestion (binary payload).
        return [v for v in enabled if v.name != "DocumentFormat"]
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


def _validators_from_embedded(rows: list[GuardrailsValidatorItem] | None) -> list[GuardrailsValidatorItem] | None:
    if rows is None:
        return None
    return [v.model_copy(deep=True) for v in rows if v.enabled]


def _scanners_from_embedded(rows: list[LlmGuardScannerItem] | None) -> list[LlmGuardScannerItem] | None:
    if rows is None:
        return None
    return [s.model_copy(deep=True) for s in rows if s.enabled]

def _models_from_embedded(m: ModelSelection | None) -> ModelSelection | None:
    if m is None:
        return None
    return m.model_copy(deep=True)


def get_endpoint_selection(cfg: ProfileConfig, endpoint_key: str) -> EndpointFrameworkSelection:
    ef: EndpointFrameworkConfig = cfg.endpoint_framework
    m: dict[str, EndpointFrameworkSelection] = {
        "input": ef.input,
        "retrieval": ef.retrieval,
        "context": ef.context,
        "output": ef.output,
        "full": ef.full,
        "document_ingestion": ef.document_ingestion,
        "ingestion_chunk": ef.ingestion_chunk,
    }
    return m.get(endpoint_key, EndpointFrameworkSelection())


def narrow_for_input_stages(cfg: ProfileConfig, sel: EndpointFrameworkSelection) -> ProfileConfig:
    """Guardrails + input scanners for input-like stages."""
    out = cfg.model_copy(deep=True)
    emb_models = _models_from_embedded(sel.models)
    if emb_models is not None:
        out.models = emb_models
    emb_gr = _validators_from_embedded(sel.guardrails_input_validators)
    if emb_gr is not None:
        out.guardrails_ai.validators = emb_gr
    else:
        out.guardrails_ai.validators = _filter_validators(cfg.guardrails_ai.validators, sel.guardrails_input_stages)
    out.guardrails_ai.enabled = len(out.guardrails_ai.validators) > 0 and cfg.guardrails_ai.enabled

    emb_lg = _scanners_from_embedded(sel.llm_guard_input_items)
    if emb_lg is not None:
        out.llm_guard.input_scanners = emb_lg
    else:
        out.llm_guard.input_scanners = _filter_scanners(cfg.llm_guard.input_scanners, sel.llm_guard_input_scanners)
    return out


def narrow_for_output_stage(cfg: ProfileConfig, sel: EndpointFrameworkSelection) -> ProfileConfig:
    """Guardrails + output scanners for the output stage."""
    out = cfg.model_copy(deep=True)
    emb_models = _models_from_embedded(sel.models)
    if emb_models is not None:
        out.models = emb_models
    emb_gr = _validators_from_embedded(sel.guardrails_output_validators)
    if emb_gr is not None:
        out.guardrails_ai.validators = emb_gr
    else:
        out.guardrails_ai.validators = _filter_validators(cfg.guardrails_ai.validators, sel.guardrails_output_stage)
    out.guardrails_ai.enabled = len(out.guardrails_ai.validators) > 0 and cfg.guardrails_ai.enabled

    emb_lg = _scanners_from_embedded(sel.llm_guard_output_items)
    if emb_lg is not None:
        out.llm_guard.output_scanners = emb_lg
    else:
        out.llm_guard.output_scanners = _filter_scanners(cfg.llm_guard.output_scanners, sel.llm_guard_output_scanners)
    return out


def narrow_for_document_ingestion(cfg: ProfileConfig, sel: EndpointFrameworkSelection) -> ProfileConfig:
    """Document ingest: default Guardrails subset is DocumentFormat only; LLM Guard input scanners follow ``None``/``[]`` like other routes."""
    out = cfg.model_copy(deep=True)
    emb_models = _models_from_embedded(sel.models)
    if emb_models is not None:
        out.models = emb_models
    emb_gr = _validators_from_embedded(sel.guardrails_input_validators)
    if emb_gr is not None:
        out.guardrails_ai.validators = emb_gr
    else:
        gr_names = sel.guardrails_input_stages
        if gr_names is None:
            gr_names = ["DocumentFormat"]
        out.guardrails_ai.validators = _filter_validators(cfg.guardrails_ai.validators, gr_names)
    out.guardrails_ai.enabled = len(out.guardrails_ai.validators) > 0 and cfg.guardrails_ai.enabled

    emb_lg = _scanners_from_embedded(sel.llm_guard_input_items)
    if emb_lg is not None:
        out.llm_guard.input_scanners = emb_lg
    else:
        # None = same as other routes: all enabled profile scanners; [] = none on this route only.
        out.llm_guard.input_scanners = _filter_scanners(
            cfg.llm_guard.input_scanners,
            sel.llm_guard_input_scanners,
        )
    return out


def narrow_for_context_endpoint(cfg: ProfileConfig, sel: EndpointFrameworkSelection) -> ProfileConfig:
    """Context route: legacy DetectPII-only when guardrails_input_stages is None; else custom subset."""
    from providers.composed_stages import context_stage_profile as legacy_context_profile

    base_cfg = cfg
    emb_models = _models_from_embedded(sel.models)
    if emb_models is not None:
        base_cfg = cfg.model_copy(deep=True)
        base_cfg.models = emb_models

    emb_gr = _validators_from_embedded(sel.guardrails_input_validators)
    if emb_gr is not None:
        base = base_cfg.model_copy(deep=True)
        base.guardrails_ai.validators = emb_gr
        base.guardrails_ai.enabled = len(emb_gr) > 0 and base_cfg.guardrails_ai.enabled
    elif sel.guardrails_input_stages is None:
        base = legacy_context_profile(base_cfg)
    else:
        base = base_cfg.model_copy(deep=True)
        base.guardrails_ai.validators = _filter_validators(base_cfg.guardrails_ai.validators, sel.guardrails_input_stages)
        base.guardrails_ai.enabled = len(base.guardrails_ai.validators) > 0 and base_cfg.guardrails_ai.enabled

    emb_lg = _scanners_from_embedded(sel.llm_guard_input_items)
    if emb_lg is not None:
        base.llm_guard.input_scanners = emb_lg
    else:
        base.llm_guard.input_scanners = _filter_scanners(base_cfg.llm_guard.input_scanners, sel.llm_guard_input_scanners)
    return base
