"""Reusable Guardrails AI + LLM Guard stage runners for NeMo actions and legacy pipeline."""

from __future__ import annotations

from core.profile_compiler import ensure_models
from providers.base import StageContext
from providers.guardrails_ai_provider import GuardrailsAIProvider
from providers.llm_guard_provider import LlmGuardProvider
from schemas.profile import ProfileConfig
from services.litellm_service import LiteLLMClient


def stage_context_from_profile(cfg: ProfileConfig) -> StageContext:
    main, judge, lg = ensure_models(cfg)
    return StageContext(
        profile_config=cfg,
        judge_model=judge or main,
        main_model=main,
        llm_guard_model=lg,
    )


def context_stage_profile(cfg: ProfileConfig) -> ProfileConfig:
    """Match ValidationPipeline.validate_context: PII validators only."""
    cfg_ctx = cfg.model_copy(deep=True)
    pii_vals = [v for v in cfg_ctx.guardrails_ai.validators if v.name == "DetectPII"]
    cfg_ctx.guardrails_ai.validators = pii_vals
    cfg_ctx.guardrails_ai.enabled = len(pii_vals) > 0 and cfg.guardrails_ai.enabled
    return cfg_ctx


async def run_guardrails_ai_stage(
    client: LiteLLMClient,
    cfg: ProfileConfig,
    text: str,
    *,
    stage: str,
):
    ctx = stage_context_from_profile(cfg)
    gr = GuardrailsAIProvider(client)
    return await gr.run_validators(ctx, text, stage=stage)


async def run_llm_guard_stage(
    client: LiteLLMClient,
    cfg: ProfileConfig,
    text: str,
    *,
    stage_label: str,
    output_user_prompt: str = "",
    retrieved_context: str = "",
):
    from providers.llm_guard_scanner_build import needs_shared_vault

    ctx = stage_context_from_profile(cfg)
    if needs_shared_vault(cfg.llm_guard):
        try:
            from llm_guard.vault import Vault

            ctx.extra["llm_guard_vault"] = Vault()
        except ImportError:
            pass
    lg = LlmGuardProvider(client)
    if stage_label == "output":
        return await lg.check_text(
            ctx,
            text,
            stage_label,
            output_prompt=output_user_prompt,
            retrieved_context=retrieved_context,
        )
    return await lg.check_text(ctx, text, stage_label)
