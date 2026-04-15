"""Async tests for GuardrailsAIProvider (LLM validators mocked)."""

from unittest.mock import AsyncMock, patch

import pytest

from providers.base import StageContext
from providers.guardrails_ai_provider import GuardrailsAIProvider
from schemas.profile import GuardrailsAIConfig, GuardrailsValidatorItem, ProfileConfig
from services.litellm_service import LiteLLMClient


def _ctx(
    validators: list[GuardrailsValidatorItem],
) -> StageContext:
    cfg = ProfileConfig(
        guardrails_ai=GuardrailsAIConfig(enabled=True, validators=validators),
    )
    return StageContext(
        profile_config=cfg,
        judge_model="test-model",
        main_model="test-model",
        llm_guard_model=None,
    )


@pytest.mark.asyncio
async def test_toxic_language_threshold_overrides_pass_true() -> None:
    v = GuardrailsValidatorItem(
        name="ToxicLanguage",
        enabled=True,
        params={"threshold": 0.5},
        on_fail="block",
    )
    ctx = _ctx([v])
    prov = GuardrailsAIProvider(LiteLLMClient())
    with patch(
        "providers.guardrails_ai_provider._try_instantiate_hub_validator",
        return_value=None,
    ), patch("providers.guardrails_ai_provider.llm_json_judge", new_callable=AsyncMock) as judge:
        judge.return_value = {"pass": True, "score": 0.9, "detail": "edge"}
        r = await prov.run_validators(ctx, "hello", stage="input")
        assert r.allowed is False
        assert r.violations[0].validator == "ToxicLanguage"


@pytest.mark.asyncio
async def test_detect_pii_fix_with_redacted_text() -> None:
    v = GuardrailsValidatorItem(
        name="DetectPII",
        enabled=True,
        params={"pii_entities": "pii"},
        on_fail="fix",
    )
    ctx = _ctx([v])
    prov = GuardrailsAIProvider(LiteLLMClient())
    with patch(
        "providers.guardrails_ai_provider._try_instantiate_hub_validator",
        return_value=None,
    ), patch("providers.guardrails_ai_provider.llm_json_judge", new_callable=AsyncMock) as judge:
        judge.return_value = {
            "pass": False,
            "score": 1.0,
            "detail": "email",
            "redacted_text": "contact <EMAIL_ADDRESS>",
        }
        r = await prov.run_validators(ctx, "email me@test.com", stage="input")
        assert r.allowed is True
        assert r.action == "fix"
        assert r.sanitized_text == "contact <EMAIL_ADDRESS>"


@pytest.mark.asyncio
async def test_competitor_check_substring_blocks_without_llm() -> None:
    v = GuardrailsValidatorItem(
        name="CompetitorCheck",
        enabled=True,
        params={"competitors": ["RivalCo"], "substring_match": True, "use_llm_judge": False},
        on_fail="block",
    )
    ctx = _ctx([v])
    prov = GuardrailsAIProvider(LiteLLMClient())
    r = await prov.run_validators(ctx, "We beat RivalCo on price", stage="input")
    assert r.allowed is False
    assert r.violations[0].validator == "CompetitorCheck"


@pytest.mark.asyncio
async def test_competitor_llm_runs_when_substring_passes_and_judge_enabled() -> None:
    v = GuardrailsValidatorItem(
        name="CompetitorCheck",
        enabled=True,
        params={"competitors": ["RivalCo"], "substring_match": True, "use_llm_judge": True},
        on_fail="block",
    )
    ctx = _ctx([v])
    prov = GuardrailsAIProvider(LiteLLMClient())
    with patch("providers.guardrails_ai_provider.llm_json_judge", new_callable=AsyncMock) as judge:
        judge.return_value = {"pass": False, "score": 0.9, "detail": "indirect reference"}
        r = await prov.run_validators(ctx, "That other big tech firm", stage="input")
        assert r.allowed is False
        judge.assert_awaited()
