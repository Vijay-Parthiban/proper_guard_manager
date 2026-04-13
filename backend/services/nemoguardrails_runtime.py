"""NeMo-enabled validation path when the ``nemoguardrails`` package is installed.

Runs the same composed stages as ``nemo_configs/*/actions.py`` (Guardrails AI, LLM Guard, NeMo
LLM judges) by calling the Python pipeline helpers directly. This avoids LLMRails/Colang
startup issues (e.g. Colang 2.x requires a ``main`` flow; Pydantic flow merging can drop the
base ``_user_said`` when ``import guardrails`` is used) while preserving behavior.
"""

from __future__ import annotations

import logging

from core.response_builder import empty_scores, merge_scores
from providers.base import StageContext, StageResult
from providers.nemo_colang_actions import (
    run_proper_context_pipeline,
    run_proper_input_pipeline,
    run_proper_output_pipeline,
    run_proper_retrieval_pipeline,
)
from schemas.profile import ProfileConfig
from schemas.validation import ExecutionCheck, ValidationScores, ViolationItem
from services import nemo_llm_client_holder as holder
from services import nemoguardrails_composition_feedback as feedback
from services.litellm_service import LiteLLMClient

log = logging.getLogger(__name__)


def is_nemoguardrails_available() -> bool:
    try:
        import nemoguardrails  # noqa: F401

        return True
    except Exception:
        return False


def _feedback_to_stage_result(cfg: ProfileConfig, items: list[dict]) -> StageResult:
    if not items:
        return StageResult(
            allowed=True,
            action="pass",
            sanitized_text=None,
            violations=[],
            scores=ValidationScores(),
            short_circuit=cfg.short_circuit,
            execution_trace=[],
        )

    allowed = all(bool(x.get("allowed", True)) for x in items)
    violations: list[ViolationItem] = []
    scores = empty_scores()
    trace: list[ExecutionCheck] = []
    sanitized: str | None = None

    for x in items:
        scores = merge_scores(scores, x.get("scores") or {})
        viol = x.get("violations") or []
        if viol:
            violations.extend(viol)
        st = x.get("sanitized_text")
        if st:
            sanitized = str(st)
        oc = "passed" if x.get("allowed") else "blocked"
        det = None
        if viol:
            det = viol[-1].detail
        elif oc == "passed":
            det = "ok"
        trace.append(
            ExecutionCheck(
                layer=str(x.get("layer", "nemo")),
                step=str(x.get("step", "unknown")),
                outcome=oc,
                detail=det,
            )
        )

    action = "pass" if allowed else "block"
    return StageResult(
        allowed=allowed,
        action=action,
        sanitized_text=sanitized,
        violations=violations,
        scores=scores,
        short_circuit=cfg.short_circuit,
        execution_trace=trace,
    )


class NeMoRailsRuntime:
    """Composed NeMo + hub stages (same as Colang custom actions), without LLMRails per request."""

    def __init__(self, client: LiteLLMClient) -> None:
        self._client = client
        holder.attach_litellm_client(client)

    def _resolve_model(self, ctx: StageContext) -> str:
        m = ctx.judge_model or ctx.main_model
        if not m:
            raise ValueError("Profile needs main_model_id or judge_model_id for NeMo rails")
        return m

    def _pipeline_context(self, ctx: StageContext, **extra: object) -> dict:
        cfg = ctx.profile_config
        out: dict = {
            "profile_config": cfg.model_dump(mode="json"),
        }
        out.update(extra)
        return out

    async def _run_input_kind(self, ctx: StageContext, text: str, kind: str, chunk_metadata: str) -> StageResult:
        cfg = ctx.profile_config
        holder.set_resolved_model_id(self._resolve_model(ctx))
        feedback.reset()
        base = self._pipeline_context(
            ctx,
            user_message=text,
            proper_validation_kind=kind,
            chunk_metadata=chunk_metadata,
        )
        if kind == "retrieval":
            ok = await run_proper_retrieval_pipeline(base)
        elif kind == "context":
            ok = await run_proper_context_pipeline(base)
        else:
            ok = await run_proper_input_pipeline(base)
        if not ok:
            log.debug("proper pipeline returned False (kind=%s)", kind)
        return _feedback_to_stage_result(cfg, feedback.drain())

    async def run_input_rail(self, ctx: StageContext, text: str) -> StageResult:
        return await self._run_input_kind(ctx, text, "input", "")

    async def run_retrieval_rail(self, ctx: StageContext, chunk_text: str, meta: str) -> StageResult:
        return await self._run_input_kind(ctx, chunk_text, "retrieval", meta)

    async def run_context_rail(self, ctx: StageContext, context_text: str) -> StageResult:
        return await self._run_input_kind(ctx, context_text, "context", "")

    async def run_output_rails(
        self,
        ctx: StageContext,
        user_query: str,
        retrieved_context: str,
        llm_response: str,
    ) -> StageResult:
        cfg = ctx.profile_config
        holder.set_resolved_model_id(self._resolve_model(ctx))
        feedback.reset()
        ctx_dict = self._pipeline_context(
            ctx,
            user_query=user_query,
            retrieved_context=retrieved_context,
            user_message=user_query,
            bot_message=llm_response,
        )
        ok = await run_proper_output_pipeline(ctx_dict)
        if not ok:
            log.debug("proper output pipeline returned False")
        return _feedback_to_stage_result(cfg, feedback.drain())
