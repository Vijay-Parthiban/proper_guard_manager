"""Per-endpoint framework bindings narrow profile validators/scanners."""

from fastapi.testclient import TestClient

from main import app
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
from core.endpoint_framework import (
    get_endpoint_selection,
    narrow_for_context_endpoint,
    narrow_for_input_stages,
    narrow_for_output_stage,
)
from profile_templates.full_stack import build_full_stack_profile_config


def _sample_profile() -> ProfileConfig:
    return ProfileConfig(
        guardrails_ai=GuardrailsAIConfig(
            enabled=True,
            validators=[
                GuardrailsValidatorItem(name="BanList", enabled=True, params={}, on_fail="block"),
                GuardrailsValidatorItem(name="ToxicLanguage", enabled=True, params={}, on_fail="block"),
            ],
        ),
        llm_guard=LlmGuardConfig(
            enabled=True,
            input_scanners=[
                LlmGuardScannerItem(name="PromptInjection", enabled=True, params={}),
                LlmGuardScannerItem(name="Toxicity", enabled=True, params={}),
            ],
            output_scanners=[LlmGuardScannerItem(name="Toxicity", enabled=True, params={})],
        ),
        endpoint_framework=EndpointFrameworkConfig(
            input=EndpointFrameworkSelection(
                guardrails_input_stages=["BanList"],
                llm_guard_input_scanners=["PromptInjection"],
            )
        ),
    )


def test_narrow_input_stages_subset() -> None:
    cfg = _sample_profile()
    sel = get_endpoint_selection(cfg, "input")
    n = narrow_for_input_stages(cfg, sel)
    assert [v.name for v in n.guardrails_ai.validators] == ["BanList"]
    assert [s.name for s in n.llm_guard.input_scanners] == ["PromptInjection"]


def test_narrow_input_default_all() -> None:
    cfg = _sample_profile()
    cfg.endpoint_framework = EndpointFrameworkConfig()
    sel = get_endpoint_selection(cfg, "input")
    n = narrow_for_input_stages(cfg, sel)
    assert len(n.guardrails_ai.validators) == 2
    assert len(n.llm_guard.input_scanners) == 2


def test_full_route_context_narrowing_matches_standalone_context() -> None:
    """Regression: /validate/full context step must not fall back to legacy context-only Guardrails."""
    cfg = build_full_stack_profile_config(main_model_id="gpt-4o-mini")
    sel_ctx = get_endpoint_selection(cfg, "context")
    sel_full = get_endpoint_selection(cfg, "full")
    n_ctx = narrow_for_context_endpoint(cfg, sel_ctx)
    n_full = narrow_for_context_endpoint(cfg, sel_full)
    assert [v.name for v in n_ctx.guardrails_ai.validators] == [v.name for v in n_full.guardrails_ai.validators]
    assert [s.name for s in n_ctx.llm_guard.input_scanners] == [s.name for s in n_full.llm_guard.input_scanners]


def test_narrow_output_stage() -> None:
    cfg = _sample_profile()
    cfg.endpoint_framework.output = EndpointFrameworkSelection(
        guardrails_output_stage=["ToxicLanguage"],
        llm_guard_output_scanners=[],
    )
    sel = get_endpoint_selection(cfg, "output")
    n = narrow_for_output_stage(cfg, sel)
    assert [v.name for v in n.guardrails_ai.validators] == ["ToxicLanguage"]
    assert n.llm_guard.output_scanners == []


def test_embedded_validators_ignore_legacy_name_lists() -> None:
    """Per-route embedded rows take precedence over profile library + name lists."""
    cfg = ProfileConfig(
        guardrails_ai=GuardrailsAIConfig(
            enabled=True,
            validators=[
                GuardrailsValidatorItem(name="BanList", enabled=True, params={}, on_fail="block"),
            ],
        ),
        llm_guard=LlmGuardConfig(
            enabled=True,
            input_scanners=[LlmGuardScannerItem(name="PromptInjection", enabled=True, params={})],
            output_scanners=[],
        ),
        endpoint_framework=EndpointFrameworkConfig(
            input=EndpointFrameworkSelection(
                guardrails_input_stages=[],
                llm_guard_input_scanners=[],
                guardrails_input_validators=[
                    GuardrailsValidatorItem(name="ToxicLanguage", enabled=True, params={}, on_fail="block"),
                ],
                llm_guard_input_items=[
                    LlmGuardScannerItem(name="Toxicity", enabled=True, params={}),
                ],
            ),
        ),
    )
    sel = get_endpoint_selection(cfg, "input")
    n = narrow_for_input_stages(cfg, sel)
    assert [v.name for v in n.guardrails_ai.validators] == ["ToxicLanguage"]
    assert [s.name for s in n.llm_guard.input_scanners] == ["Toxicity"]


def test_embedded_models_override_profile_models() -> None:
    cfg = _sample_profile()
    cfg.models.main_model_id = "profile-main"
    cfg.endpoint_framework.input.models = ModelSelection(main_model_id="endpoint-main")
    sel = get_endpoint_selection(cfg, "input")
    n = narrow_for_input_stages(cfg, sel)
    assert n.models.main_model_id == "endpoint-main"


def test_validate_input_403_when_endpoint_disabled() -> None:
    """Disabled per-route flag is enforced before the pipeline runs."""
    with TestClient(app) as client:
        r = client.post("/profiles", json={"name": "disabled-route", "description": "", "domain_label": ""})
        assert r.status_code == 201
        pid = r.json()["id"]
        g = client.get(f"/profiles/{pid}")
        assert g.status_code == 200
        cfg = g.json()["config"]
        ef = dict(cfg.get("endpoint_framework") or {})
        ef["input"] = {"enabled": False}
        cfg["endpoint_framework"] = ef
        u = client.put(
            f"/profiles/{pid}",
            json={"name": "disabled-route", "description": "", "domain_label": "", "config": cfg},
        )
        assert u.status_code == 200
        pub = client.post(f"/profiles/{pid}/publish", json={})
        assert pub.status_code == 200
        token = pub.json()["endpoint_token"]
        assert token
        v = client.post(
            "/validate/input",
            json={"profile_id": pid, "text": "hello"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert v.status_code == 403