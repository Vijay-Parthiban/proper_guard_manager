import time
import uuid
from uuid import UUID

from core.profile_compiler import ensure_models, parse_profile_config
from core.response_builder import build_validation_response, empty_scores, merge_scores, new_trace_id
from models.profile import Profile
from providers.base import StageContext
from providers.guardrails_ai_provider import GuardrailsAIProvider
from providers.llm_guard_provider import LlmGuardProvider
from providers.llm_guard_scanner_build import needs_shared_vault
from providers.nemo_provider import NeMoProvider
from schemas.profile import ProfileConfig
from services.nemoguardrails_runtime import NeMoRailsRuntime, is_nemoguardrails_available
from schemas.validation import (
    ChunkItem,
    ExecutionCheck,
    FullStageResult,
    FullValidationResponse,
    RetrievalChunkResult,
    RetrievalValidationResponse,
    ValidationResponse,
    ValidationScores,
    ViolationItem,
)
from services.litellm_service import LiteLLMClient


def _ctx_from_profile(cfg: ProfileConfig) -> StageContext:
    main, judge, lg = ensure_models(cfg)
    return StageContext(
        profile_config=cfg,
        judge_model=judge or main,
        main_model=main,
        llm_guard_model=lg,
    )


def _shared_stage_context_for_llm_guard_vault(cfg: ProfileConfig) -> StageContext | None:
    """When Anonymize + Deanonymize share a vault, reuse one StageContext across input and output in validate_full."""
    if not needs_shared_vault(cfg.llm_guard):
        return None
    try:
        from llm_guard.vault import Vault
    except ImportError:
        return None
    ctx = _ctx_from_profile(cfg)
    ctx.extra["llm_guard_vault"] = Vault()
    return ctx


def _use_nemo_sdk(cfg: ProfileConfig) -> bool:
    return bool(cfg.nemo.enabled and is_nemoguardrails_available())


def _skip_gr_input(cfg: ProfileConfig) -> bool:
    return _use_nemo_sdk(cfg) and cfg.guardrails_ai.enabled


def _skip_gr_output(cfg: ProfileConfig) -> bool:
    return _use_nemo_sdk(cfg) and cfg.guardrails_ai.enabled


def _skip_llm_guard_input(cfg: ProfileConfig) -> bool:
    return (
        _use_nemo_sdk(cfg)
        and cfg.llm_guard.enabled
        and cfg.llm_guard.run_on_input
    )


def _skip_llm_guard_output(cfg: ProfileConfig) -> bool:
    return (
        _use_nemo_sdk(cfg)
        and cfg.llm_guard.enabled
        and cfg.llm_guard.run_on_output
    )


class ValidationPipeline:
    def __init__(self, client: LiteLLMClient) -> None:
        self._client = client
        self._gr = GuardrailsAIProvider(client)
        self._lg = LlmGuardProvider(client)
        self._nemo = NeMoProvider(client)
        self._nemo_sdk = NeMoRailsRuntime(client) if is_nemoguardrails_available() else None

    async def validate_input(
        self,
        profile: Profile,
        text: str,
        *,
        stage_context: StageContext | None = None,
    ) -> ValidationResponse:
        start = time.perf_counter()
        trace_id = new_trace_id()
        cfg = parse_profile_config(profile.config)
        ctx = stage_context if stage_context is not None else _ctx_from_profile(cfg)
        violations: list[ViolationItem] = []
        scores = empty_scores()
        sanitized: str | None = None
        combined_trace: list[ExecutionCheck] = []

        if _skip_gr_input(cfg):
            combined_trace.append(
                ExecutionCheck(
                    layer="guardrails_ai",
                    step="input",
                    outcome="skipped",
                    detail="delegated to NeMo Guardrails SDK (no duplicate run)",
                )
            )
        else:
            gr = await self._gr.run_validators(ctx, text, stage="input")
            violations.extend(gr.violations)
            scores = merge_scores(scores, gr.scores.model_dump(exclude_none=True))
            combined_trace.extend(gr.execution_trace or [])
            if gr.sanitized_text:
                sanitized = gr.sanitized_text
            if not gr.allowed and cfg.short_circuit:
                return build_validation_response(
                    allowed=False,
                    action=gr.action,
                    sanitized_text=gr.sanitized_text,
                    violations=violations,
                    scores=scores,
                    profile_id=profile.id,
                    profile_version=profile.version,
                    stage="input",
                    trace_id=trace_id,
                    start=start,
                    execution_trace=combined_trace,
                )

        if cfg.llm_guard.enabled and cfg.llm_guard.run_on_input:
            if _skip_llm_guard_input(cfg):
                combined_trace.append(
                    ExecutionCheck(
                        layer="llm_guard",
                        step="input",
                        outcome="skipped",
                        detail="delegated to NeMo Guardrails SDK (no duplicate run)",
                    )
                )
            else:
                lr = await self._lg.check_text(ctx, text, "input")
                violations.extend(lr.violations)
                scores = merge_scores(scores, lr.scores.model_dump(exclude_none=True))
                combined_trace.extend(lr.execution_trace or [])
                if not lr.allowed and cfg.short_circuit:
                    return build_validation_response(
                        allowed=False,
                        action="block",
                        sanitized_text=sanitized,
                        violations=violations,
                        scores=scores,
                        profile_id=profile.id,
                        profile_version=profile.version,
                        stage="input",
                        trace_id=trace_id,
                        start=start,
                        execution_trace=combined_trace,
                    )
        else:
            combined_trace.append(
                ExecutionCheck(
                    layer="llm_guard",
                    step="input",
                    outcome="skipped",
                    detail="disabled or run_on_input is false",
                )
            )

        if _use_nemo_sdk(cfg) and self._nemo_sdk is not None:
            nr = await self._nemo_sdk.run_input_rail(ctx, text)
        else:
            nr = await self._nemo.input_rail(ctx, text)
        violations.extend(nr.violations)
        scores = merge_scores(scores, nr.scores.model_dump(exclude_none=True))
        combined_trace.extend(nr.execution_trace or [])
        allowed = nr.allowed
        action = nr.action if not allowed else "pass"
        if nr.sanitized_text:
            sanitized = nr.sanitized_text

        return build_validation_response(
            allowed=allowed,
            action=action,
            sanitized_text=sanitized,
            violations=violations,
            scores=scores,
            profile_id=profile.id,
            profile_version=profile.version,
            stage="input",
            trace_id=trace_id,
            start=start,
            execution_trace=combined_trace,
        )

    async def validate_retrieval(self, profile: Profile, chunks: list[ChunkItem]) -> RetrievalValidationResponse:
        start = time.perf_counter()
        trace_id = new_trace_id()
        cfg = parse_profile_config(profile.config)
        ctx = _ctx_from_profile(cfg)
        results: list[RetrievalChunkResult] = []
        all_allowed = True
        violations: list[ViolationItem] = []
        scores = empty_scores()

        sdk_on = _use_nemo_sdk(cfg) and self._nemo_sdk is not None
        for i, ch in enumerate(chunks):
            meta = str(ch.metadata)
            if sdk_on:
                r = await self._nemo_sdk.run_retrieval_rail(ctx, ch.text, meta)
            else:
                r = await self._nemo.retrieval_rail(ctx, ch.text, meta)
            chunk_allowed = r.allowed
            if not chunk_allowed:
                all_allowed = False
            results.append(RetrievalChunkResult(index=i, allowed=chunk_allowed, violations=r.violations))
            violations.extend(r.violations)
            scores = merge_scores(scores, r.scores.model_dump(exclude_none=True))
            if not chunk_allowed and cfg.short_circuit:
                break

        ret_trace = [
            ExecutionCheck(
                layer="nemo_guardrails",
                step="retrieval_rail",
                outcome="passed" if all_allowed else "blocked",
                detail=f"{len(results)} chunk(s) evaluated",
            )
        ]
        summary = (
            f"Retrieval: {'all chunks passed' if all_allowed else 'blocked'} ({len(results)} chunk(s))."
        )
        return RetrievalValidationResponse(
            allowed=all_allowed,
            action="pass" if all_allowed else "block",
            chunks=results,
            violations=violations,
            scores=scores,
            profile_id=profile.id,
            profile_version=profile.version,
            stage="retrieval",
            trace_id=trace_id,
            latency_ms=(time.perf_counter() - start) * 1000.0,
            result_summary=summary,
            execution_trace=ret_trace,
        )

    async def validate_context(self, profile: Profile, context_text: str) -> ValidationResponse:
        start = time.perf_counter()
        trace_id = new_trace_id()
        cfg = parse_profile_config(profile.config)

        if _use_nemo_sdk(cfg) and self._nemo_sdk is not None:
            ctx = _ctx_from_profile(cfg)
            cr = await self._nemo_sdk.run_context_rail(ctx, context_text)
            return build_validation_response(
                allowed=cr.allowed,
                action=cr.action,
                sanitized_text=cr.sanitized_text,
                violations=list(cr.violations),
                scores=cr.scores,
                profile_id=profile.id,
                profile_version=profile.version,
                stage="context",
                trace_id=trace_id,
                start=start,
                execution_trace=list(cr.execution_trace or []),
            )

        cfg_ctx = cfg.model_copy(deep=True)
        pii_vals = [v for v in cfg_ctx.guardrails_ai.validators if v.name == "DetectPII"]
        cfg_ctx.guardrails_ai.validators = pii_vals
        cfg_ctx.guardrails_ai.enabled = len(pii_vals) > 0 and cfg.guardrails_ai.enabled
        ctx = _ctx_from_profile(cfg_ctx)

        gr = await self._gr.run_validators(ctx, context_text, stage="context")
        violations = list(gr.violations)
        scores = merge_scores(empty_scores(), gr.scores.model_dump(exclude_none=True))
        allowed = gr.allowed
        action = gr.action

        return build_validation_response(
            allowed=allowed,
            action=action,
            sanitized_text=gr.sanitized_text,
            violations=violations,
            scores=scores,
            profile_id=profile.id,
            profile_version=profile.version,
            stage="context",
            trace_id=trace_id,
            start=start,
            execution_trace=list(gr.execution_trace or []),
        )

    async def validate_output(
        self,
        profile: Profile,
        user_query: str,
        retrieved_context: str,
        llm_response: str,
        *,
        stage_context: StageContext | None = None,
    ) -> ValidationResponse:
        start = time.perf_counter()
        trace_id = new_trace_id()
        cfg = parse_profile_config(profile.config)
        ctx = stage_context if stage_context is not None else _ctx_from_profile(cfg)
        violations: list[ViolationItem] = []
        scores = empty_scores()
        sanitized: str | None = None
        combined_trace: list[ExecutionCheck] = []

        if cfg.llm_guard.enabled and cfg.llm_guard.run_on_output:
            if _skip_llm_guard_output(cfg):
                combined_trace.append(
                    ExecutionCheck(
                        layer="llm_guard",
                        step="output",
                        outcome="skipped",
                        detail="delegated to NeMo Guardrails SDK (no duplicate run)",
                    )
                )
            else:
                lr = await self._lg.check_text(
                    ctx,
                    llm_response,
                    "output",
                    output_prompt=user_query,
                    retrieved_context=retrieved_context,
                )
                violations.extend(lr.violations)
                scores = merge_scores(scores, lr.scores.model_dump(exclude_none=True))
                combined_trace.extend(lr.execution_trace or [])
                if not lr.allowed and cfg.short_circuit:
                    return build_validation_response(
                        allowed=False,
                        action="block",
                        sanitized_text=sanitized,
                        violations=violations,
                        scores=scores,
                        profile_id=profile.id,
                        profile_version=profile.version,
                        stage="output",
                        trace_id=trace_id,
                        start=start,
                        execution_trace=combined_trace,
                    )
        else:
            combined_trace.append(
                ExecutionCheck(
                    layer="llm_guard",
                    step="output",
                    outcome="skipped",
                    detail="disabled or run_on_output is false",
                )
            )

        if _skip_gr_output(cfg):
            combined_trace.append(
                ExecutionCheck(
                    layer="guardrails_ai",
                    step="output",
                    outcome="skipped",
                    detail="delegated to NeMo Guardrails SDK (no duplicate run)",
                )
            )
        else:
            gr = await self._gr.run_validators(ctx, llm_response, stage="output")
            violations.extend(gr.violations)
            scores = merge_scores(scores, gr.scores.model_dump(exclude_none=True))
            combined_trace.extend(gr.execution_trace or [])
            if gr.sanitized_text:
                sanitized = gr.sanitized_text
            if not gr.allowed and cfg.short_circuit:
                return build_validation_response(
                    allowed=False,
                    action=gr.action,
                    sanitized_text=sanitized,
                    violations=violations,
                    scores=scores,
                    profile_id=profile.id,
                    profile_version=profile.version,
                    stage="output",
                    trace_id=trace_id,
                    start=start,
                    execution_trace=combined_trace,
                )

        if _use_nemo_sdk(cfg) and self._nemo_sdk is not None:
            pack = await self._nemo_sdk.run_output_rails(ctx, user_query, retrieved_context, llm_response)
            violations.extend(pack.violations)
            scores = merge_scores(scores, pack.scores.model_dump(exclude_none=True))
            combined_trace.extend(pack.execution_trace or [])
            if pack.sanitized_text:
                sanitized = pack.sanitized_text
            allowed = pack.allowed
            action = pack.action if not allowed else "pass"
            return build_validation_response(
                allowed=allowed,
                action=action,
                sanitized_text=sanitized,
                violations=violations,
                scores=scores,
                profile_id=profile.id,
                profile_version=profile.version,
                stage="output",
                trace_id=trace_id,
                start=start,
                execution_trace=combined_trace,
            )

        out = await self._nemo.output_rail(ctx, user_query, llm_response)
        violations.extend(out.violations)
        scores = merge_scores(scores, out.scores.model_dump(exclude_none=True))
        combined_trace.append(
            ExecutionCheck(
                layer="nemo_guardrails",
                step="output_rail",
                outcome="blocked" if not out.allowed else "passed",
                detail=out.violations[-1].detail if out.violations else None,
            )
        )
        if not out.allowed and cfg.short_circuit:
            return build_validation_response(
                allowed=False,
                action=out.action,
                sanitized_text=sanitized,
                violations=violations,
                scores=scores,
                profile_id=profile.id,
                profile_version=profile.version,
                stage="output",
                trace_id=trace_id,
                start=start,
                execution_trace=combined_trace,
            )

        facts = await self._nemo.facts_rail(ctx, retrieved_context, llm_response)
        violations.extend(facts.violations)
        scores = merge_scores(scores, facts.scores.model_dump(exclude_none=True))
        combined_trace.append(
            ExecutionCheck(
                layer="nemo_guardrails",
                step="facts_rail",
                outcome="blocked" if not facts.allowed else "passed",
                detail=facts.violations[-1].detail if facts.violations else None,
            )
        )
        allowed = facts.allowed
        action = facts.action if not allowed else "pass"

        return build_validation_response(
            allowed=allowed,
            action=action,
            sanitized_text=sanitized,
            violations=violations,
            scores=scores,
            profile_id=profile.id,
            profile_version=profile.version,
            stage="output",
            trace_id=trace_id,
            start=start,
            execution_trace=combined_trace,
        )

    async def validate_full(
        self,
        profile: Profile,
        user_query: str,
        chunks: list[ChunkItem],
        context_text: str,
        llm_response: str,
    ) -> FullValidationResponse:
        start = time.perf_counter()
        trace_id = str(uuid.uuid4())
        stages: list[FullStageResult] = []

        cfg_full = parse_profile_config(profile.config)
        shared_ctx = _shared_stage_context_for_llm_guard_vault(cfg_full)

        inp = await self.validate_input(profile, user_query, stage_context=shared_ctx)
        stages.append(FullStageResult(stage="input", result=inp))
        if not inp.allowed:
            return FullValidationResponse(
                allowed=False,
                action=inp.action,
                sanitized_text=inp.sanitized_text,
                stages=stages,
                profile_id=profile.id,
                profile_version=profile.version,
                trace_id=trace_id,
                latency_ms=(time.perf_counter() - start) * 1000.0,
            )

        ret = await self.validate_retrieval(profile, chunks)
        stages.append(FullStageResult(stage="retrieval", result=ret))
        if not ret.allowed:
            return FullValidationResponse(
                allowed=False,
                action="block",
                sanitized_text=None,
                stages=stages,
                profile_id=profile.id,
                profile_version=profile.version,
                trace_id=trace_id,
                latency_ms=(time.perf_counter() - start) * 1000.0,
            )

        ctx_res = await self.validate_context(profile, context_text)
        stages.append(FullStageResult(stage="context", result=ctx_res))
        if not ctx_res.allowed:
            return FullValidationResponse(
                allowed=False,
                action=ctx_res.action,
                sanitized_text=ctx_res.sanitized_text,
                stages=stages,
                profile_id=profile.id,
                profile_version=profile.version,
                trace_id=trace_id,
                latency_ms=(time.perf_counter() - start) * 1000.0,
            )
        use_ctx = ctx_res.sanitized_text or context_text

        out = await self.validate_output(
            profile,
            user_query,
            use_ctx,
            llm_response,
            stage_context=shared_ctx,
        )
        stages.append(FullStageResult(stage="output", result=out))
        return FullValidationResponse(
            allowed=out.allowed,
            action=out.action,
            sanitized_text=out.sanitized_text,
            stages=stages,
            profile_id=profile.id,
            profile_version=profile.version,
            trace_id=trace_id,
            latency_ms=(time.perf_counter() - start) * 1000.0,
        )
