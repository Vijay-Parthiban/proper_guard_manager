"""Colang action bodies shared by every NeMo bundle under backend/nemo_configs/*/actions.py.

Guardrails AI and LLM Guard run here when the profile enables them; the FastAPI pipeline skips duplicate
outer runs when NeMo is enabled and the nemoguardrails SDK is in use.
"""

from __future__ import annotations

from typing import Any, Optional

from providers.composed_stages import (
    context_stage_profile,
    run_guardrails_ai_stage,
    run_llm_guard_stage,
    stage_context_from_profile,
)
from providers.nemo_provider import NeMoProvider
from schemas.profile import ProfileConfig
from services import nemoguardrails_composition_feedback as feedback
from services import nemo_llm_client_holder as holder
from services.litellm_service import LiteLLMClient


def _client() -> LiteLLMClient:
    return holder.get_litellm_client()


def _profile(context: Optional[dict]) -> ProfileConfig:
    raw = (context or {}).get("profile_config")
    if isinstance(raw, ProfileConfig):
        return raw
    if isinstance(raw, dict):
        return ProfileConfig.model_validate(raw)
    return ProfileConfig()


def _record_stage(layer: str, step: str, result: Any) -> bool:
    feedback.append_violation_bundle(
        allowed=result.allowed,
        violations=result.violations,
        scores=result.scores.model_dump(exclude_none=True) if result.scores else {},
        layer=layer,
        step=step,
        sanitized_text=getattr(result, "sanitized_text", None),
    )
    return result.allowed


def _nemo() -> NeMoProvider:
    return NeMoProvider(_client())


async def run_proper_input_pipeline(context: Optional[dict]) -> bool:
    cfg = _profile(context)
    text = str((context or {}).get("user_message") or "")

    if cfg.guardrails_ai.enabled:
        r = await run_guardrails_ai_stage(_client(), cfg, text, stage="input")
        if not _record_stage("guardrails_ai", "input", r):
            return False

    if cfg.llm_guard.enabled and cfg.llm_guard.run_on_input:
        r = await run_llm_guard_stage(_client(), cfg, text, stage_label="input")
        if not _record_stage("llm_guard", "input", r):
            return False

    if cfg.nemo.input_rail:
        ctx = stage_context_from_profile(cfg)
        r = await _nemo().input_rail(ctx, text)
        if not _record_stage("nemo_guardrails", "input_rail", r):
            return False

    return True


async def run_proper_retrieval_pipeline(context: Optional[dict]) -> bool:
    cfg = _profile(context)
    text = str((context or {}).get("user_message") or "")
    meta = str((context or {}).get("chunk_metadata") or "")

    if cfg.guardrails_ai.enabled:
        r = await run_guardrails_ai_stage(_client(), cfg, text, stage="input")
        if not _record_stage("guardrails_ai", "retrieval", r):
            return False

    if cfg.nemo.retrieval_rail:
        ctx = stage_context_from_profile(cfg)
        r = await _nemo().retrieval_rail(ctx, text, meta)
        if not _record_stage("nemo_guardrails", "retrieval_rail", r):
            return False

    return True


async def run_proper_context_pipeline(context: Optional[dict]) -> bool:
    cfg = _profile(context)
    text = str((context or {}).get("user_message") or "")
    ctx_cfg = context_stage_profile(cfg)

    if ctx_cfg.guardrails_ai.enabled:
        r = await run_guardrails_ai_stage(_client(), ctx_cfg, text, stage="context")
        if not _record_stage("guardrails_ai", "context", r):
            return False

    return True


async def run_proper_output_pipeline(context: Optional[dict]) -> bool:
    cfg = _profile(context)
    ctx = context or {}
    bot = str(ctx.get("bot_message") or "")
    user_q = str(ctx.get("user_query") or ctx.get("user_message") or "")
    retrieved = str(ctx.get("retrieved_context") or "")

    if cfg.llm_guard.enabled and cfg.llm_guard.run_on_output:
        r = await run_llm_guard_stage(
            _client(),
            cfg,
            bot,
            stage_label="output",
            output_user_prompt=user_q,
            retrieved_context=retrieved,
        )
        if not _record_stage("llm_guard", "output", r):
            return False

    if cfg.guardrails_ai.enabled:
        r = await run_guardrails_ai_stage(_client(), cfg, bot, stage="output")
        if not _record_stage("guardrails_ai", "output", r):
            return False

    if cfg.nemo.output_rail:
        sctx = stage_context_from_profile(cfg)
        r = await _nemo().output_rail(sctx, user_q, bot)
        if not _record_stage("nemo_guardrails", "output_rail", r):
            return False

    if cfg.nemo.facts_rail:
        sctx = stage_context_from_profile(cfg)
        r = await _nemo().facts_rail(sctx, retrieved, bot)
        if not _record_stage("nemo_guardrails", "facts_rail", r):
            return False

    return True
