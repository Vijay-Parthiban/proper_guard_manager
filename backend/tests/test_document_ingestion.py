"""Document format checks and document-ingestion / ingestion-chunk routing."""

from core.endpoint_framework import (
    get_endpoint_selection,
    narrow_for_document_ingestion,
    narrow_for_input_stages,
)
from providers.document_ingestion_check import check_document_bytes, merge_document_format_params_from_profile
from schemas.profile import (
    EndpointFrameworkConfig,
    EndpointFrameworkSelection,
    GuardrailsAIConfig,
    GuardrailsValidatorItem,
    LlmGuardConfig,
    LlmGuardScannerItem,
    ProfileConfig,
)


def test_check_pdf_magic() -> None:
    raw = b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"
    ok, _ = check_document_bytes("x.pdf", "application/pdf", raw, {})
    assert ok is True


def test_check_rejects_large() -> None:
    raw = b"x" * 100
    ok, msg = check_document_bytes("x.txt", "text/plain", raw, {"max_bytes": 10})
    assert ok is False
    assert "too large" in msg.lower()


def test_merge_document_format_params() -> None:
    v = [
        GuardrailsValidatorItem(name="DocumentFormat", enabled=True, params={"max_bytes": 999}, on_fail="block")
    ]
    m = merge_document_format_params_from_profile(v)
    assert m["max_bytes"] == 999


def test_narrow_input_excludes_document_format_by_default() -> None:
    cfg = ProfileConfig(
        guardrails_ai=GuardrailsAIConfig(
            enabled=True,
            validators=[
                GuardrailsValidatorItem(name="DocumentFormat", enabled=True, params={}, on_fail="block"),
                GuardrailsValidatorItem(name="BanList", enabled=True, params={}, on_fail="block"),
            ],
        ),
    )
    sel = get_endpoint_selection(cfg, "input")
    n = narrow_for_input_stages(cfg, sel)
    assert [v.name for v in n.guardrails_ai.validators] == ["BanList"]


def test_narrow_document_ingestion_defaults() -> None:
    cfg = ProfileConfig(
        guardrails_ai=GuardrailsAIConfig(
            enabled=True,
            validators=[
                GuardrailsValidatorItem(name="DocumentFormat", enabled=True, params={"max_bytes": 5000}, on_fail="block"),
            ],
        ),
        endpoint_framework=EndpointFrameworkConfig(),
    )
    sel = get_endpoint_selection(cfg, "document_ingestion")
    n = narrow_for_document_ingestion(cfg, sel)
    assert [v.name for v in n.guardrails_ai.validators] == ["DocumentFormat"]
    assert n.guardrails_ai.validators[0].params.get("max_bytes") == 5000


def test_narrow_document_ingestion_llm_scanners_match_profile_when_unrestricted() -> None:
    cfg = ProfileConfig(
        guardrails_ai=GuardrailsAIConfig(
            enabled=True,
            validators=[GuardrailsValidatorItem(name="DocumentFormat", enabled=True, params={}, on_fail="block")],
        ),
        llm_guard=LlmGuardConfig(
            enabled=True,
            input_scanners=[LlmGuardScannerItem(name="PromptInjection", enabled=True, params={})],
        ),
        endpoint_framework=EndpointFrameworkConfig(),
    )
    sel = get_endpoint_selection(cfg, "document_ingestion")
    n = narrow_for_document_ingestion(cfg, sel)
    assert [s.name for s in n.llm_guard.input_scanners] == ["PromptInjection"]


def test_narrow_document_ingestion_empty_llm_scanner_list_runs_none() -> None:
    cfg = ProfileConfig(
        guardrails_ai=GuardrailsAIConfig(
            enabled=True,
            validators=[GuardrailsValidatorItem(name="DocumentFormat", enabled=True, params={}, on_fail="block")],
        ),
        llm_guard=LlmGuardConfig(
            enabled=True,
            input_scanners=[LlmGuardScannerItem(name="PromptInjection", enabled=True, params={})],
        ),
        endpoint_framework=EndpointFrameworkConfig(
            document_ingestion=EndpointFrameworkSelection(llm_guard_input_scanners=[]),
        ),
    )
    sel = get_endpoint_selection(cfg, "document_ingestion")
    n = narrow_for_document_ingestion(cfg, sel)
    assert n.llm_guard.input_scanners == []

