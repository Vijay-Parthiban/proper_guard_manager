"""Async tests for GuardrailsAIProvider (hub execution mocked)."""

from types import SimpleNamespace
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


def _fake_outcome(
    *,
    passed: bool,
    sanitized: str | None = None,
    detail: str = "",
) -> SimpleNamespace:
    summary = SimpleNamespace(failure_reason=detail) if detail else SimpleNamespace(failure_reason=None)
    return SimpleNamespace(
        error=None,
        validation_passed=passed,
        validated_output=sanitized,
        validation_summaries=[summary] if detail or not passed else [],
    )


@pytest.mark.asyncio
async def test_toxic_language_threshold_in_outcome_marks_blocked() -> None:
    v = GuardrailsValidatorItem(
        name="ToxicLanguage",
        enabled=True,
        params={"threshold": 0.5},
        on_fail="block",
    )
    ctx = _ctx([v])
    prov = GuardrailsAIProvider(LiteLLMClient())
    fake = _fake_outcome(passed=False, detail="toxic")
    with patch(
        "providers.guardrails_ai_provider.build_guardrails_validator_instance",
        return_value=(object(), None),
    ), patch("providers.guardrails_ai_provider._run_hub_guard", new_callable=AsyncMock, return_value=fake):
        r = await prov.run_validators(ctx, "hello", stage="input")
        assert r.allowed is False
        assert r.violations[0].validator == "ToxicLanguage"


@pytest.mark.asyncio
async def test_detect_pii_fix_with_sanitized_output() -> None:
    v = GuardrailsValidatorItem(
        name="DetectPII",
        enabled=True,
        params={"pii_entities": "pii"},
        on_fail="fix",
    )
    ctx = _ctx([v])
    prov = GuardrailsAIProvider(LiteLLMClient())
    fake = _fake_outcome(passed=False, sanitized="redacted <EMAIL>", detail="email")
    with patch(
        "providers.guardrails_ai_provider.build_guardrails_validator_instance",
        return_value=(object(), None),
    ), patch("providers.guardrails_ai_provider._run_hub_guard", new_callable=AsyncMock, return_value=fake):
        r = await prov.run_validators(ctx, "email me@test.com", stage="input")
        assert r.allowed is True
        assert r.action == "fix"
        assert r.sanitized_text == "redacted <EMAIL>"


@pytest.mark.asyncio
async def test_competitor_check_hub_failure_blocks() -> None:
    v = GuardrailsValidatorItem(
        name="CompetitorCheck",
        enabled=True,
        params={"competitors": ["RivalCo"]},
        on_fail="block",
    )
    ctx = _ctx([v])
    prov = GuardrailsAIProvider(LiteLLMClient())
    fake = _fake_outcome(passed=False, detail="Found competitor")
    with patch(
        "providers.guardrails_ai_provider.build_guardrails_validator_instance",
        return_value=(object(), None),
    ), patch("providers.guardrails_ai_provider._run_hub_guard", new_callable=AsyncMock, return_value=fake):
        r = await prov.run_validators(ctx, "We beat RivalCo on price", stage="input")
        assert r.allowed is False
        assert r.violations[0].validator == "CompetitorCheck"


@pytest.mark.asyncio
async def test_competitor_check_passes_when_hub_passes() -> None:
    v = GuardrailsValidatorItem(
        name="CompetitorCheck",
        enabled=True,
        params={"competitors": ["RivalCo"]},
        on_fail="block",
    )
    ctx = _ctx([v])
    prov = GuardrailsAIProvider(LiteLLMClient())
    fake = _fake_outcome(passed=True)
    with patch(
        "providers.guardrails_ai_provider.build_guardrails_validator_instance",
        return_value=(object(), None),
    ), patch("providers.guardrails_ai_provider._run_hub_guard", new_callable=AsyncMock, return_value=fake):
        r = await prov.run_validators(ctx, "That other big tech firm", stage="input")
        assert r.allowed is True
