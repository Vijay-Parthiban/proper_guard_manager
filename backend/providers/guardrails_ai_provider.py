"""Guardrails AI: hub validators via ``Guard.parse`` with LiteLLM proxy credentials (``api_base`` / ``api_key``)."""

from __future__ import annotations

import asyncio
from typing import Any

from guardrails import Guard

from providers.base import StageContext, StageResult
from providers.guardrails_hub_build import (
    build_guardrails_validator_instance,
    hub_parse_metadata,
    litellm_guard_parse_kwargs,
)
from providers.guardrails_litellm_norefusal import run_norefusal_litellm
from schemas.profile import GuardrailsValidatorItem
from schemas.validation import ExecutionCheck, ValidationScores, ViolationItem
from services.litellm_service import LiteLLMClient

_VALIDATOR_ORDER = (
    "DocumentFormat",
    "BanList",
    "ValidLength",
    "CompetitorCheck",
    "RestrictToTopic",
    "ToxicLanguage",
    "DetectPII",
    "NoRefusal",
)


def _validator_sort_key(v_name: str) -> tuple[int, str]:
    try:
        return (_VALIDATOR_ORDER.index(v_name), v_name)
    except ValueError:
        return (99, v_name)


async def _run_hub_guard(
    validator: Any,
    text: str,
    metadata: dict[str, Any],
    parse_kwargs: dict[str, Any],
) -> Any:
    guard = Guard().use_many(validator)

    def _sync_parse() -> Any:
        return guard.parse(text, metadata=metadata, **parse_kwargs)

    return await asyncio.to_thread(_sync_parse)


def _outcome_to_stage_fields(
    outcome: Any,
    v: GuardrailsValidatorItem,
    tox_sum: float,
    pii_hits: float,
) -> tuple[bool, str | None, float, str, float, float]:
    """Returns passed, sanitized, score, detail, tox_sum, pii_hits."""
    if getattr(outcome, "error", None):
        raise RuntimeError(str(outcome.error))
    passed = bool(outcome.validation_passed)
    vo = outcome.validated_output
    sanitized: str | None = vo if isinstance(vo, str) else None
    detail = ""
    score = 0.0
    summaries = outcome.validation_summaries or []
    if summaries:
        last = summaries[-1]
        detail = str(getattr(last, "failure_reason", None) or getattr(last, "failureReason", None) or "")
    if v.name == "ToxicLanguage":
        thr = float(v.params.get("threshold", 0.5))
        tox_sum = max(tox_sum, thr if not passed else 0.0)
        score = thr if not passed else 0.0
    elif v.name == "DetectPII":
        pii_hits = max(pii_hits, 1.0 if not passed else 0.0)
        score = 1.0 if not passed else 0.0
    elif not passed:
        score = 1.0
    return passed, sanitized, score, detail, tox_sum, pii_hits


class GuardrailsAIProvider:
    def __init__(self, client: LiteLLMClient) -> None:
        self._client = client

    async def run_validators(
        self,
        ctx: StageContext,
        text: str,
        *,
        stage: str,
    ) -> StageResult:
        cfg = ctx.profile_config.guardrails_ai
        trace: list[ExecutionCheck] = []
        if not cfg.enabled:
            trace.append(
                ExecutionCheck(
                    layer="guardrails_ai",
                    step="config",
                    outcome="skipped",
                    detail="guardrails_ai.enabled is false",
                )
            )
            return StageResult(True, "pass", None, [], ValidationScores(), execution_trace=trace)

        judge = ctx.judge_model or ctx.main_model
        violations: list[ViolationItem] = []
        scores = ValidationScores()
        sanitized: str | None = None
        tox_sum = 0.0
        pii_hits = 0.0

        active = [v for v in cfg.validators if v.enabled]
        active.sort(key=lambda x: _validator_sort_key(x.name))
        parse_extras = litellm_guard_parse_kwargs()

        for v in active:
            if v.name == "DocumentFormat":
                trace.append(
                    ExecutionCheck(
                        layer="guardrails_ai",
                        step="DocumentFormat",
                        outcome="skipped",
                        detail=(
                            "DocumentFormat is enforced on POST /validate/document-ingestion via "
                            "document_ingestion_check (JSON + base64 payload); skipped on plain-text routes"
                        ),
                    )
                )
                continue

            hub_v, build_err = build_guardrails_validator_instance(v, ctx)

            if hub_v is None and v.name == "NoRefusal":
                if not judge:
                    trace.append(
                        ExecutionCheck(
                            layer="guardrails_ai",
                            step="NoRefusal",
                            outcome="skipped",
                            detail="No hub NoRefusal package and no judge/main model for LiteLLM fallback",
                        )
                    )
                    continue
                data = await run_norefusal_litellm(self._client, judge, text)
                passed = bool(data.get("pass", True))
                score = float(data.get("score", 0.0))
                detail = str(data.get("detail", ""))
                trace.append(
                    ExecutionCheck(
                        layer="guardrails_ai",
                        step="NoRefusal (LiteLLM)",
                        outcome="passed" if passed else "blocked",
                        detail=detail or None,
                    )
                )
                if not passed:
                    violations.append(
                        ViolationItem(
                            source="guardrails_ai",
                            validator="NoRefusal",
                            category=None,
                            score=score,
                            detail=detail,
                        )
                    )
                    return self._finalize(False, v.on_fail, None, violations, scores, ctx, trace)
                continue

            if hub_v is None:
                trace.append(
                    ExecutionCheck(
                        layer="guardrails_ai",
                        step=v.name,
                        outcome="skipped",
                        detail=build_err or "validator not available",
                    )
                )
                continue

            meta = hub_parse_metadata(v)
            step_label = f"{v.name} (hub)"
            try:
                outcome = await _run_hub_guard(hub_v, text, meta, parse_extras)
                passed, san, score, detail, tox_sum, pii_hits = _outcome_to_stage_fields(
                    outcome, v, tox_sum, pii_hits
                )
                if san:
                    sanitized = san
                trace.append(
                    ExecutionCheck(
                        layer="guardrails_ai",
                        step=step_label,
                        outcome="passed" if passed else "blocked",
                        detail=detail or None,
                    )
                )
                if not passed:
                    violations.append(
                        ViolationItem(
                            source="guardrails_ai",
                            validator=v.name,
                            category=None,
                            score=score,
                            detail=detail,
                        )
                    )
                    act = v.on_fail
                    if act == "block":
                        scores.toxicity = tox_sum or scores.toxicity
                        scores.pii_detected = pii_hits or scores.pii_detected
                        return self._finalize(False, "block", sanitized, violations, scores, ctx, trace)
                    if act == "fix" and sanitized:
                        return self._finalize(True, "fix", sanitized, violations, scores, ctx, trace)
                    if act == "reask":
                        return self._finalize(False, "reask", sanitized, violations, scores, ctx, trace)
            except Exception as exc:  # noqa: BLE001
                trace.append(
                    ExecutionCheck(
                        layer="guardrails_ai",
                        step=step_label,
                        outcome="skipped",
                        detail=f"Guard.parse failed: {exc!s}",
                    )
                )

        scores.toxicity = tox_sum or None
        scores.pii_detected = pii_hits or None
        return StageResult(True, "pass", sanitized, [], scores, execution_trace=trace)

    def _finalize(
        self,
        allowed: bool,
        action: str,
        sanitized: str | None,
        violations: list[ViolationItem],
        scores: ValidationScores,
        ctx: StageContext,
        trace: list[ExecutionCheck],
    ) -> StageResult:
        return StageResult(
            allowed=allowed,
            action=action,
            sanitized_text=sanitized,
            violations=violations,
            scores=scores,
            short_circuit=ctx.profile_config.short_circuit,
            execution_trace=trace,
        )
