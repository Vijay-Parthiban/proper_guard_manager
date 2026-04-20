import time
import uuid
from uuid import UUID

from core.endpoint_framework import (
    get_endpoint_selection,
    narrow_for_context_endpoint,
    narrow_for_document_ingestion,
    narrow_for_input_stages,
    narrow_for_output_stage,
)
from core.profile_compiler import ensure_models, parse_profile_config
from core.response_builder import build_validation_response, empty_scores, merge_scores, new_trace_id
from models.profile import Profile
from providers.base import StageContext
from providers.guardrails_ai_provider import GuardrailsAIProvider
from providers.llm_guard_provider import LlmGuardProvider
from providers.document_ingestion_check import (
    check_document_base64_payload,
    decode_document_base64_payload,
    merge_document_format_params_from_profile,
    text_for_llm_guard_document_scan,
)
from providers.llm_guard_scanner_build import needs_shared_vault
from schemas.profile import ProfileConfig
from schemas.validation import (
    ChunkItem,
    DocumentIngestValidateRequest,
    ExecutionCheck,
    FullStageResult,
    FullValidationResponse,
    RetrievalChunkResult,
    RetrievalValidationResponse,
    ValidationResponse,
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


def _ctx_merge_vault(base_cfg: ProfileConfig, stage_context: StageContext | None) -> StageContext:
    """Use narrowed profile_config while preserving vault / extras from validate_full shared context."""
    if stage_context is None:
        return _ctx_from_profile(base_cfg)
    main, judge, lg = ensure_models(base_cfg)
    return StageContext(
        profile_config=base_cfg,
        judge_model=stage_context.judge_model or judge or main,
        main_model=stage_context.main_model or main,
        llm_guard_model=stage_context.llm_guard_model or lg,
        extra=dict(stage_context.extra),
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


class ValidationPipeline:
    """HTTP validation pipeline for Guardrails AI + LLM Guard stages."""

    def __init__(self, client: LiteLLMClient) -> None:
        self._client = client
        self._gr = GuardrailsAIProvider(client)
        self._lg = LlmGuardProvider(client)

    async def validate_input(
        self,
        profile: Profile,
        text: str,
        *,
        stage_context: StageContext | None = None,
        http_endpoint: str = "input",
    ) -> ValidationResponse:
        start = time.perf_counter()
        trace_id = new_trace_id()
        cfg = parse_profile_config(profile.config)
        sel = get_endpoint_selection(cfg, http_endpoint)
        narrow = narrow_for_input_stages(cfg, sel)
        ctx = _ctx_merge_vault(narrow, stage_context)
        cfg_run = ctx.profile_config
        violations: list[ViolationItem] = []
        scores = empty_scores()
        sanitized: str | None = None
        combined_trace: list[ExecutionCheck] = []

        combined_ok = True
        if cfg_run.guardrails_ai.enabled:
            gr = await self._gr.run_validators(ctx, text, stage="input")
            violations.extend(gr.violations)
            scores = merge_scores(scores, gr.scores.model_dump(exclude_none=True))
            combined_trace.extend(gr.execution_trace or [])
            if gr.sanitized_text:
                sanitized = gr.sanitized_text
            combined_ok = combined_ok and gr.allowed
            if not gr.allowed and cfg_run.short_circuit:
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
        else:
            combined_trace.append(
                ExecutionCheck(
                    layer="guardrails_ai",
                    step="input",
                    outcome="skipped",
                    detail="guardrails_ai disabled",
                )
            )

        text_for_llm = sanitized if sanitized is not None else text
        if cfg_run.llm_guard.enabled and cfg_run.llm_guard.run_on_input:
            lr = await self._lg.check_text(ctx, text_for_llm, "input")
            violations.extend(lr.violations)
            scores = merge_scores(scores, lr.scores.model_dump(exclude_none=True))
            combined_trace.extend(lr.execution_trace or [])
            if lr.sanitized_text:
                sanitized = lr.sanitized_text
            combined_ok = combined_ok and lr.allowed
            if not lr.allowed and cfg_run.short_circuit:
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

        return build_validation_response(
            allowed=combined_ok,
            action="pass" if combined_ok else "block",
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

    async def validate_document_ingestion(
        self,
        profile: Profile,
        body: DocumentIngestValidateRequest,
    ) -> ValidationResponse:
        """Run DocumentFormat rules on base64 document bytes (custom validator params from profile)."""
        start = time.perf_counter()
        trace_id = new_trace_id()
        cfg = parse_profile_config(profile.config)
        sel = get_endpoint_selection(cfg, "document_ingestion")
        narrow = narrow_for_document_ingestion(cfg, sel)
        combined_trace: list[ExecutionCheck] = []
        violations: list[ViolationItem] = []
        scores = empty_scores()

        params = merge_document_format_params_from_profile(narrow.guardrails_ai.validators)
        ok, detail = check_document_base64_payload(
            body.filename,
            body.mime_type,
            body.content_base64,
            params,
        )
        combined_trace.append(
            ExecutionCheck(
                layer="guardrails_ai",
                step="DocumentFormat",
                outcome="passed" if ok else "blocked",
                detail=detail,
            )
        )
        if not ok:
            violations.append(
                ViolationItem(
                    source="guardrails_ai",
                    validator="DocumentFormat",
                    category="format",
                    score=1.0,
                    detail=detail,
                )
            )
            return build_validation_response(
                allowed=False,
                action="block",
                sanitized_text=None,
                violations=violations,
                scores=scores,
                profile_id=profile.id,
                profile_version=profile.version,
                stage="document_ingestion",
                trace_id=trace_id,
                start=start,
                execution_trace=combined_trace,
            )

        raw_doc = decode_document_base64_payload(body.content_base64)
        scan_text = text_for_llm_guard_document_scan(raw_doc)
        ctx = _ctx_from_profile(narrow)
        combined_ok = True
        sanitized: str | None = None
        if narrow.llm_guard.enabled and narrow.llm_guard.run_on_input:
            lr = await self._lg.check_text(ctx, scan_text, "document_ingestion")
            violations.extend(lr.violations)
            scores = merge_scores(scores, lr.scores.model_dump(exclude_none=True))
            combined_trace.extend(lr.execution_trace or [])
            if lr.sanitized_text is not None:
                sanitized = lr.sanitized_text
            combined_ok = combined_ok and lr.allowed
            if not lr.allowed and narrow.short_circuit:
                return build_validation_response(
                    allowed=False,
                    action="block",
                    sanitized_text=sanitized,
                    violations=violations,
                    scores=scores,
                    profile_id=profile.id,
                    profile_version=profile.version,
                    stage="document_ingestion",
                    trace_id=trace_id,
                    start=start,
                    execution_trace=combined_trace,
                )
        else:
            combined_trace.append(
                ExecutionCheck(
                    layer="llm_guard",
                    step="document_ingestion",
                    outcome="skipped",
                    detail="disabled or run_on_input is false",
                )
            )

        return build_validation_response(
            allowed=combined_ok,
            action="pass" if combined_ok else "block",
            sanitized_text=sanitized,
            violations=violations,
            scores=scores,
            profile_id=profile.id,
            profile_version=profile.version,
            stage="document_ingestion",
            trace_id=trace_id,
            start=start,
            execution_trace=combined_trace,
        )

    async def validate_retrieval(
        self,
        profile: Profile,
        chunks: list[ChunkItem],
        *,
        http_endpoint: str = "retrieval",
    ) -> RetrievalValidationResponse:
        start = time.perf_counter()
        trace_id = new_trace_id()
        cfg = parse_profile_config(profile.config)
        sel = get_endpoint_selection(cfg, http_endpoint)
        narrow = narrow_for_input_stages(cfg, sel)
        ctx = _ctx_from_profile(narrow)
        cfg_run = ctx.profile_config
        results: list[RetrievalChunkResult] = []
        all_allowed = True
        violations: list[ViolationItem] = []
        scores = empty_scores()
        combined_trace: list[ExecutionCheck] = []

        for i, ch in enumerate(chunks):
            chunk_violations: list[ViolationItem] = []

            if cfg_run.guardrails_ai.enabled:
                gr = await self._gr.run_validators(ctx, ch.text, stage="input")
                violations.extend(gr.violations)
                scores = merge_scores(scores, gr.scores.model_dump(exclude_none=True))
                combined_trace.extend(gr.execution_trace or [])
                if not gr.allowed:
                    all_allowed = False
                    chunk_violations.extend(gr.violations)
                    results.append(RetrievalChunkResult(index=i, allowed=False, violations=chunk_violations))
                    if cfg_run.short_circuit:
                        break
                    continue

            if cfg_run.llm_guard.enabled and cfg_run.llm_guard.run_on_input:
                lr = await self._lg.check_text(ctx, ch.text, "input")
                violations.extend(lr.violations)
                scores = merge_scores(scores, lr.scores.model_dump(exclude_none=True))
                combined_trace.extend(lr.execution_trace or [])
                if not lr.allowed:
                    all_allowed = False
                    chunk_violations.extend(lr.violations)
                    results.append(RetrievalChunkResult(index=i, allowed=False, violations=chunk_violations))
                    if cfg_run.short_circuit:
                        break
                    continue

            results.append(RetrievalChunkResult(index=i, allowed=True, violations=chunk_violations))

        if not chunks:
            combined_trace.append(
                ExecutionCheck(
                    layer=http_endpoint,
                    step="chunks",
                    outcome="skipped",
                    detail="no chunks",
                )
            )

        stage_label = http_endpoint
        head = "Ingestion chunk" if http_endpoint == "ingestion_chunk" else "Retrieval"
        summary = f"{head}: {'all chunks passed' if all_allowed else 'blocked'} ({len(results)} chunk(s))."

        return RetrievalValidationResponse(
            allowed=all_allowed,
            action="pass" if all_allowed else "block",
            chunks=results,
            violations=violations,
            scores=scores,
            profile_id=profile.id,
            profile_version=profile.version,
            stage=stage_label,
            trace_id=trace_id,
            latency_ms=(time.perf_counter() - start) * 1000.0,
            result_summary=summary,
            execution_trace=combined_trace,
        )

    async def validate_ingestion_chunk(
        self,
        profile: Profile,
        chunks: list[ChunkItem],
    ) -> RetrievalValidationResponse:
        """Same as validate_retrieval with endpoint_framework.ingestion_chunk selection."""
        return await self.validate_retrieval(profile, chunks, http_endpoint="ingestion_chunk")

    async def validate_context(
        self,
        profile: Profile,
        context_text: str,
        *,
        http_endpoint: str = "context",
    ) -> ValidationResponse:
        start = time.perf_counter()
        trace_id = new_trace_id()
        cfg = parse_profile_config(profile.config)
        sel = get_endpoint_selection(cfg, http_endpoint)
        narrow = narrow_for_context_endpoint(cfg, sel)
        ctx = _ctx_from_profile(narrow)
        cfg_run = ctx.profile_config
        violations: list[ViolationItem] = []
        scores = empty_scores()
        combined_trace: list[ExecutionCheck] = []
        sanitized: str | None = None

        combined_ok = True
        if cfg_run.guardrails_ai.enabled:
            gr = await self._gr.run_validators(ctx, context_text, stage="context")
            violations.extend(gr.violations)
            scores = merge_scores(scores, gr.scores.model_dump(exclude_none=True))
            combined_trace.extend(gr.execution_trace or [])
            if gr.sanitized_text:
                sanitized = gr.sanitized_text
            combined_ok = combined_ok and gr.allowed
            if not gr.allowed and cfg_run.short_circuit:
                return build_validation_response(
                    allowed=False,
                    action=gr.action,
                    sanitized_text=gr.sanitized_text,
                    violations=violations,
                    scores=scores,
                    profile_id=profile.id,
                    profile_version=profile.version,
                    stage="context",
                    trace_id=trace_id,
                    start=start,
                    execution_trace=combined_trace,
                )
        else:
            combined_trace.append(
                ExecutionCheck(
                    layer="guardrails_ai",
                    step="context",
                    outcome="skipped",
                    detail="guardrails_ai disabled or no validators for context",
                )
            )

        ctx_for_llm = sanitized if sanitized is not None else context_text
        if cfg_run.llm_guard.enabled and cfg_run.llm_guard.run_on_input:
            lr = await self._lg.check_text(ctx, ctx_for_llm, "context")
            violations.extend(lr.violations)
            scores = merge_scores(scores, lr.scores.model_dump(exclude_none=True))
            combined_trace.extend(lr.execution_trace or [])
            if lr.sanitized_text:
                sanitized = lr.sanitized_text
            combined_ok = combined_ok and lr.allowed
            if not lr.allowed and cfg_run.short_circuit:
                return build_validation_response(
                    allowed=False,
                    action="block",
                    sanitized_text=sanitized,
                    violations=violations,
                    scores=scores,
                    profile_id=profile.id,
                    profile_version=profile.version,
                    stage="context",
                    trace_id=trace_id,
                    start=start,
                    execution_trace=combined_trace,
                )
        else:
            combined_trace.append(
                ExecutionCheck(
                    layer="llm_guard",
                    step="context",
                    outcome="skipped",
                    detail="disabled or run_on_input is false (uses input scanners on context text)",
                )
            )

        return build_validation_response(
            allowed=combined_ok,
            action="pass" if combined_ok else "block",
            sanitized_text=sanitized,
            violations=violations,
            scores=scores,
            profile_id=profile.id,
            profile_version=profile.version,
            stage="context",
            trace_id=trace_id,
            start=start,
            execution_trace=combined_trace,
        )

    async def validate_output(
        self,
        profile: Profile,
        user_query: str,
        retrieved_context: str,
        llm_response: str,
        *,
        stage_context: StageContext | None = None,
        http_endpoint: str = "output",
    ) -> ValidationResponse:
        start = time.perf_counter()
        trace_id = new_trace_id()
        cfg = parse_profile_config(profile.config)
        sel = get_endpoint_selection(cfg, http_endpoint)
        narrow = narrow_for_output_stage(cfg, sel)
        ctx = _ctx_merge_vault(narrow, stage_context)
        cfg_run = ctx.profile_config
        violations: list[ViolationItem] = []
        scores = empty_scores()
        sanitized: str | None = None
        combined_trace: list[ExecutionCheck] = []
        combined_ok = True
        text_for_guardrails = llm_response

        if cfg_run.llm_guard.enabled and cfg_run.llm_guard.run_on_output:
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
            if lr.sanitized_text is not None:
                sanitized = lr.sanitized_text
                text_for_guardrails = lr.sanitized_text
            combined_ok = combined_ok and lr.allowed
            if not lr.allowed and cfg_run.short_circuit:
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

        if cfg_run.guardrails_ai.enabled:
            gr = await self._gr.run_validators(ctx, text_for_guardrails, stage="output")
            violations.extend(gr.violations)
            scores = merge_scores(scores, gr.scores.model_dump(exclude_none=True))
            combined_trace.extend(gr.execution_trace or [])
            if gr.sanitized_text:
                sanitized = gr.sanitized_text
            combined_ok = combined_ok and gr.allowed
            if not gr.allowed and cfg_run.short_circuit:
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
        else:
            combined_trace.append(
                ExecutionCheck(
                    layer="guardrails_ai",
                    step="output",
                    outcome="skipped",
                    detail="guardrails_ai disabled",
                )
            )

        return build_validation_response(
            allowed=combined_ok,
            action="pass" if combined_ok else "block",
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
        sel_full = get_endpoint_selection(cfg_full, "full")
        narrow_full_in = narrow_for_input_stages(cfg_full, sel_full)
        shared_ctx = _shared_stage_context_for_llm_guard_vault(narrow_full_in)

        inp = await self.validate_input(profile, user_query, stage_context=shared_ctx, http_endpoint="full")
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

        ret = await self.validate_retrieval(profile, chunks, http_endpoint="full")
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

        ctx_res = await self.validate_context(profile, context_text, http_endpoint="full")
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
            http_endpoint="full",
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
