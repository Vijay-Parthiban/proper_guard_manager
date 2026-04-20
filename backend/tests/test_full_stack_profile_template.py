"""Full-stack profile template must validate and list all scanners."""

from __future__ import annotations

from profile_templates.full_stack import build_full_stack_profile_config
from providers.llm_guard_scanner_catalog import (
    LLM_GUARD_INPUT_SCANNER_NAMES,
    LLM_GUARD_OUTPUT_SCANNER_NAMES,
)


def test_full_stack_profile_validates() -> None:
    cfg = build_full_stack_profile_config(main_model_id="gpt-4o-mini")
    assert cfg.guardrails_ai.enabled
    names = {v.name for v in cfg.guardrails_ai.validators if v.enabled}
    assert names == {
        "DocumentFormat",
        "BanList",
        "DetectPII",
        "ToxicLanguage",
        "CompetitorCheck",
        "RestrictToTopic",
        "NoRefusal",
        "ValidLength",
    }
    assert cfg.llm_guard.enabled
    in_names = {s.name for s in cfg.llm_guard.input_scanners if s.enabled}
    out_names = {s.name for s in cfg.llm_guard.output_scanners if s.enabled}
    assert in_names == LLM_GUARD_INPUT_SCANNER_NAMES
    assert out_names == LLM_GUARD_OUTPUT_SCANNER_NAMES

    ef = cfg.endpoint_framework
    for route in ("input", "retrieval", "context", "ingestion_chunk"):
        sel = getattr(ef, route)
        assert sel.enabled is True
        assert {v.name for v in (sel.guardrails_input_validators or [])} == names
        assert {s.name for s in (sel.llm_guard_input_items or [])} == in_names

    assert ef.document_ingestion.enabled is True
    assert {v.name for v in (ef.document_ingestion.guardrails_input_validators or [])} == names
    assert {s.name for s in (ef.document_ingestion.llm_guard_input_items or [])} == in_names

    sel_out = ef.output
    assert sel_out.enabled is True
    assert {v.name for v in (sel_out.guardrails_output_validators or [])} == (names - {"DocumentFormat"})
    assert {s.name for s in (sel_out.llm_guard_output_items or [])} == out_names

    sel_full = ef.full
    assert sel_full.enabled is True
    assert {v.name for v in (sel_full.guardrails_input_validators or [])} == names
    assert {s.name for s in (sel_full.llm_guard_input_items or [])} == in_names
    assert {v.name for v in (sel_full.guardrails_output_validators or [])} == (names - {"DocumentFormat"})
    assert {s.name for s in (sel_full.llm_guard_output_items or [])} == out_names
