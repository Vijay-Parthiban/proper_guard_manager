"""NeMo path when ``nemoguardrails`` is installed: composed pipelines (no LLMRails round-trip).

Uses a **NeMo-only** profile (Guardrails AI / LLM Guard disabled), mocked LiteLLM, in-memory
``Profile`` — no database env vars.

Regression: input validation must record ``nemo_guardrails`` when ``nemo.input_rail`` is on.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock

import pytest

from core.pipeline import ValidationPipeline
from models.profile import Profile
from schemas.profile import GuardrailsAIConfig, LlmGuardConfig, ModelSelection, NeMoConfig, ProfileConfig
from services.litellm_service import LiteLLMClient
from services.nemoguardrails_runtime import is_nemoguardrails_available


pytest.importorskip("nemoguardrails", reason="Install nemoguardrails + peers (requirements-nemo.txt) for NeMo SDK tests")


def _mock_litellm_client() -> MagicMock:
    real = LiteLLMClient()
    client = MagicMock(spec=LiteLLMClient)
    client.chat_completion = AsyncMock(
        return_value={
            "choices": [
                {
                    "message": {
                        "content": '{"allowed": true, "injection_score": 0.0, "detail": "nemo-sdk-test-mock"}',
                    }
                }
            ]
        }
    )
    client.extract_message_text = real.extract_message_text
    client.fetch_models_raw = AsyncMock(return_value={"data": []})
    client.list_filtered_models = AsyncMock(return_value=[])
    client.ping = AsyncMock(return_value=True)
    return client


def _nemo_only_profile(*, template: str = "general") -> Profile:
    cfg = ProfileConfig(
        models=ModelSelection(
            main_model_id="groq/llama-3.3-70b-versatile",
            judge_model_id=None,
            llm_guard_model_id=None,
        ),
        nemo=NeMoConfig(
            enabled=True,
            config_template=template,
            input_rail=True,
            retrieval_rail=True,
            output_rail=True,
            facts_rail=True,
        ),
        guardrails_ai=GuardrailsAIConfig(enabled=False, validators=[]),
        llm_guard=LlmGuardConfig(enabled=False, run_on_input=False, run_on_output=False),
    )
    now = datetime.now(timezone.utc)
    return Profile(
        id=uuid.uuid4(),
        name="nemo-only-test",
        description=None,
        domain_label=None,
        status="published",
        version=1,
        config=cfg.model_dump(mode="json"),
        endpoint_token=None,
        created_at=now,
        updated_at=now,
    )


@pytest.mark.skipif(not is_nemoguardrails_available(), reason="nemoguardrails not importable")
@pytest.mark.asyncio
async def test_nemo_only_input_validate_records_nemo_layer() -> None:
    client = _mock_litellm_client()
    pipeline = ValidationPipeline(client)
    profile = _nemo_only_profile()
    response = await pipeline.validate_input(profile, "Hello from automated NeMo-only test.")

    assert response.profile_id == profile.id
    assert response.stage == "input"
    assert response.allowed is True
    layers = {e.layer for e in (response.execution_trace or [])}
    assert "nemo_guardrails" in layers


@pytest.mark.skipif(not is_nemoguardrails_available(), reason="nemoguardrails not importable")
@pytest.mark.asyncio
@pytest.mark.parametrize("template", ["general", "finance", "hr", "medical"])
async def test_nemo_config_template_does_not_break_input_rail(template: str) -> None:
    """config_template is unused by the Python pipeline but must stay valid for bundles/tools."""
    client = _mock_litellm_client()
    pipeline = ValidationPipeline(client)
    profile = _nemo_only_profile(template=template)
    response = await pipeline.validate_input(profile, f"template={template}")
    assert response.allowed is True
    assert "nemo_guardrails" in {e.layer for e in (response.execution_trace or [])}
