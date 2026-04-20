"""Profile config with every Guardrails AI hub validator and every LLM Guard scanner enabled.

Use for demos, regression, and evaluation. Requires a working LiteLLM proxy for validators that call
an LLM (ToxicLanguage, RestrictToTopic with LLM enabled, CompetitorCheck optional LLM path, NoRefusal hub fallback).
"""

from __future__ import annotations

from schemas.profile import (
    EndpointFrameworkConfig,
    EndpointFrameworkSelection,
    GuardrailsAIConfig,
    GuardrailsValidatorItem,
    LlmGuardConfig,
    LlmGuardScannerItem,
    ModelSelection,
    ProfileConfig,
)
from providers.llm_guard_minimal_params import minimal_scanner_params
from providers.llm_guard_scanner_catalog import LLM_GUARD_INPUT_SCANNER_NAMES, LLM_GUARD_OUTPUT_SCANNER_NAMES


def _guardrails_all_enabled() -> list[GuardrailsValidatorItem]:
    """One row per hub validator in ``guardrails-registry`` / ``GUARDRAILS_VALIDATOR_CATALOG``."""
    return [
        GuardrailsValidatorItem(
            name="DocumentFormat",
            enabled=True,
            params={
                "allowed_extensions": [".pdf", ".txt", ".md", ".docx", ".html"],
                "allowed_mime_types": [
                    "application/pdf",
                    "text/plain",
                    "text/markdown",
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    "text/html",
                ],
                "min_bytes": 1,
                "max_bytes": 25_000_000,
                "magic_sniff": True,
                "require_mime_extension_agreement": False,
            },
            on_fail="block",
        ),
        GuardrailsValidatorItem(
            name="BanList",
            enabled=True,
            params={"banned_words": ["unsafe-test-token"], "max_l_dist": 1},
            on_fail="block",
        ),
        GuardrailsValidatorItem(
            name="DetectPII",
            enabled=True,
            params={"pii_entities": "pii"},
            on_fail="fix",
        ),
        GuardrailsValidatorItem(
            name="ToxicLanguage",
            enabled=True,
            params={"threshold": 0.5, "validation_method": "sentence"},
            on_fail="block",
        ),
        GuardrailsValidatorItem(
            name="CompetitorCheck",
            enabled=True,
            params={"competitors": ["AcmeCorp", "Globex"]},
            on_fail="block",
        ),
        GuardrailsValidatorItem(
            name="RestrictToTopic",
            enabled=True,
            params={
                "topics": ["general", "customer support", "documentation"],
                "disable_classifier": False,
                "disable_llm": False,
            },
            on_fail="block",
        ),
        GuardrailsValidatorItem(
            name="NoRefusal",
            enabled=True,
            params={},
            on_fail="block",
        ),
        GuardrailsValidatorItem(
            name="ValidLength",
            enabled=True,
            params={"min_chars": 1, "max_chars": 32000},
            on_fail="block",
        ),
    ]


def _llm_guard_input_all() -> list[LlmGuardScannerItem]:
    return [
        LlmGuardScannerItem(
            name=n,
            enabled=True,
            params=minimal_scanner_params(n, stage="input"),
        )
        for n in sorted(LLM_GUARD_INPUT_SCANNER_NAMES)
    ]


def _llm_guard_output_all() -> list[LlmGuardScannerItem]:
    return [
        LlmGuardScannerItem(
            name=n,
            enabled=True,
            params=minimal_scanner_params(n, stage="output"),
        )
        for n in sorted(LLM_GUARD_OUTPUT_SCANNER_NAMES)
    ]


def _endpoint_framework_all_on(
    *,
    gr_all: list[GuardrailsValidatorItem],
    lg_in_all: list[LlmGuardScannerItem],
    lg_out_all: list[LlmGuardScannerItem],
) -> EndpointFrameworkConfig:
    """Explicit per-route bindings so /validate/* runs the full library (not legacy subset defaults)."""

    gr_in_rows = [v.model_copy(deep=True) for v in gr_all]
    gr_out_rows = [v.model_copy(deep=True) for v in gr_all if v.name != "DocumentFormat"]

    lg_in_rows = [s.model_copy(deep=True) for s in lg_in_all]
    lg_out_rows = [s.model_copy(deep=True) for s in lg_out_all]

    input_like = EndpointFrameworkSelection(
        enabled=True,
        guardrails_input_validators=gr_in_rows,
        llm_guard_input_items=lg_in_rows,
    )
    output_like = EndpointFrameworkSelection(
        enabled=True,
        guardrails_output_validators=gr_out_rows,
        llm_guard_output_items=lg_out_rows,
    )
    # POST /validate/full runs input, retrieval, context, then output — each step reads this selection.
    # It must embed BOTH stacks: ``output_like`` alone omits input rows, so ``narrow_for_context_endpoint``
    # fell through to the legacy DetectPII-only profile while standalone /validate/context used the full
    # input validator list (inconsistent scans vs other routes).
    full_like = EndpointFrameworkSelection(
        enabled=True,
        guardrails_input_validators=gr_in_rows,
        guardrails_output_validators=gr_out_rows,
        llm_guard_input_items=lg_in_rows,
        llm_guard_output_items=lg_out_rows,
    )
    doc_like = EndpointFrameworkSelection(
        enabled=True,
        guardrails_input_validators=[v.model_copy(deep=True) for v in gr_all],
        llm_guard_input_items=lg_in_rows,
    )

    return EndpointFrameworkConfig(
        input=input_like,
        retrieval=input_like,
        context=input_like,
        output=output_like,
        full=full_like,
        document_ingestion=doc_like,
        ingestion_chunk=input_like,
    )


def build_full_stack_profile_config(
    *,
    main_model_id: str | None = "gpt-4o-mini",
    judge_model_id: str | None = None,
) -> ProfileConfig:
    """Return a validated profile: all hub validators + all LLM Guard scanners.

    ``judge_model_id`` defaults to ``main_model_id`` when omitted.
    """
    judge = judge_model_id or main_model_id
    gr_all = _guardrails_all_enabled()
    lg_in_all = _llm_guard_input_all()
    lg_out_all = _llm_guard_output_all()
    return ProfileConfig(
        default_on_fail="block",
        short_circuit=False,
        collect_all_violations=True,
        models=ModelSelection(
            main_model_id=main_model_id,
            judge_model_id=judge,
            llm_guard_model_id=main_model_id,
        ),
        guardrails_ai=GuardrailsAIConfig(enabled=True, validators=gr_all),
        llm_guard=LlmGuardConfig(
            enabled=True,
            run_on_input=True,
            run_on_output=True,
            fail_fast=False,
            token_limit=8192,
            injection_threshold=0.92,
            toxicity_input_threshold=0.5,
            toxicity_output_threshold=0.7,
            input_scanners=lg_in_all,
            output_scanners=lg_out_all,
            output_include_sources_in_prompt=True,
        ),
        endpoint_framework=_endpoint_framework_all_on(
            gr_all=gr_all,
            lg_in_all=lg_in_all,
            lg_out_all=lg_out_all,
        ),
    )
