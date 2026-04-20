"""Protect AI LLM Guard: input/output scanners via ``scan_prompt`` / ``scan_output``.

Scanner catalog and behavior follow the upstream project:
https://github.com/protectai/llm-guard — docs: https://protectai.github.io/llm-guard/
"""

from __future__ import annotations

import asyncio

from providers.base import StageContext, StageResult
from providers.llm_guard_scanner_build import (
    build_input_scanner_list,
    build_output_scanner_list,
    needs_shared_vault,
)
from schemas.profile import LlmGuardConfig
from schemas.validation import ExecutionCheck, ValidationScores, ViolationItem
from services.litellm_service import LiteLLMClient

# Stages that use input scanners + ``scan_prompt`` (not output / ``scan_output``).
_LLM_GUARD_PROMPT_STAGES = frozenset({"input", "context", "document_ingestion"})


class LlmGuardProvider:
    """Runs configured scanners; models may load on first use (HF cache)."""

    def __init__(self, client: LiteLLMClient) -> None:
        self._client = client

    def _cfg(self, ctx: StageContext) -> LlmGuardConfig:
        return ctx.profile_config.llm_guard

    def _vault_for_ctx(self, ctx: StageContext):
        from llm_guard.vault import Vault

        if not needs_shared_vault(self._cfg(ctx)):
            return None
        return ctx.extra.setdefault("llm_guard_vault", Vault())

    def _output_scan_prompt(
        self,
        cfg: LlmGuardConfig,
        user_query: str,
        retrieved_context: str,
    ) -> str:
        q = user_query.strip()
        if cfg.output_include_sources_in_prompt and retrieved_context.strip():
            return f"{q}\n\nSources:\n{retrieved_context.strip()}"
        return user_query

    def _scores_from_results(
        self,
        results_score: dict[str, float],
        allowed: bool,
    ) -> ValidationScores:
        max_risk = max(results_score.values(), default=0.0)
        return ValidationScores(
            llm_guard_safe=1.0 - max_risk if allowed else 0.0,
            injection=results_score.get("PromptInjection"),
            toxicity=results_score.get("Toxicity"),
            relevance=results_score.get("Relevance"),
        )

    async def check_text(
        self,
        ctx: StageContext,
        text: str,
        stage_label: str,
        *,
        output_prompt: str = "",
        retrieved_context: str = "",
    ) -> StageResult:
        trace: list[ExecutionCheck] = []
        cfg = self._cfg(ctx)
        if not cfg.enabled:
            trace.append(
                ExecutionCheck(
                    layer="llm_guard",
                    step=stage_label,
                    outcome="skipped",
                    detail="llm_guard.enabled is false",
                )
            )
            return StageResult(True, "pass", None, [], ValidationScores(), execution_trace=trace)

        try:
            from llm_guard import scan_output, scan_prompt
        except ImportError:
            trace.append(
                ExecutionCheck(
                    layer="llm_guard",
                    step=stage_label,
                    outcome="skipped",
                    detail="llm-guard package not installed (pip install llm-guard)",
                )
            )
            return StageResult(True, "pass", None, [], ValidationScores(), execution_trace=trace)

        vault = self._vault_for_ctx(ctx)

        if stage_label in _LLM_GUARD_PROMPT_STAGES:
            try:
                scanners = build_input_scanner_list(cfg, vault)
            except Exception as exc:  # noqa: BLE001
                trace.append(
                    ExecutionCheck(
                        layer="llm_guard",
                        step=stage_label,
                        outcome="skipped",
                        detail=f"scanner build error: {exc!s}",
                    )
                )
                return StageResult(True, "pass", None, [], ValidationScores(), execution_trace=trace)

            def _run_in() -> tuple[str, dict[str, bool], dict[str, float]]:
                return scan_prompt(scanners, text, fail_fast=cfg.fail_fast)

            try:
                sanitized, results_valid, results_score = await asyncio.to_thread(_run_in)
            except Exception as exc:  # noqa: BLE001
                trace.append(
                    ExecutionCheck(
                        layer="llm_guard",
                        step=stage_label,
                        outcome="skipped",
                        detail=f"scan error: {exc!s}",
                    )
                )
                return StageResult(True, "pass", None, [], ValidationScores(), execution_trace=trace)

            allowed = all(results_valid.values()) if results_valid else True
            max_risk = max(results_score.values(), default=0.0)
            scores = self._scores_from_results(results_score, allowed)
            violations: list[ViolationItem] = []
            if not allowed:
                failed = [k for k, ok in results_valid.items() if not ok]
                detail = f"failed: {', '.join(failed)}" if failed else "blocked"
                violations.append(
                    ViolationItem(
                        source="llm_guard",
                        validator=failed[0] if failed else "scan",
                        category="safety",
                        score=max_risk,
                        detail=detail,
                    )
                )
            trace.append(
                ExecutionCheck(
                    layer="llm_guard",
                    step=stage_label,
                    outcome="passed" if allowed else "blocked",
                    detail=None if allowed else violations[-1].detail,
                )
            )
            return StageResult(
                allowed=allowed,
                action="pass" if allowed else "block",
                sanitized_text=sanitized if sanitized != text else None,
                violations=violations,
                scores=scores,
                short_circuit=ctx.profile_config.short_circuit,
                execution_trace=trace,
            )

        if stage_label == "output":
            try:
                scanners = build_output_scanner_list(cfg, vault)
            except Exception as exc:  # noqa: BLE001
                trace.append(
                    ExecutionCheck(
                        layer="llm_guard",
                        step="output",
                        outcome="skipped",
                        detail=f"scanner build error: {exc!s}",
                    )
                )
                return StageResult(True, "pass", None, [], ValidationScores(), execution_trace=trace)

            prompt_for_scan = self._output_scan_prompt(cfg, output_prompt, retrieved_context)

            def _run_out() -> tuple[str, dict[str, bool], dict[str, float]]:
                return scan_output(scanners, prompt_for_scan, text, fail_fast=cfg.fail_fast)

            try:
                sanitized, results_valid, results_score = await asyncio.to_thread(_run_out)
            except Exception as exc:  # noqa: BLE001
                trace.append(
                    ExecutionCheck(
                        layer="llm_guard",
                        step="output",
                        outcome="skipped",
                        detail=f"scan error: {exc!s}",
                    )
                )
                return StageResult(True, "pass", None, [], ValidationScores(), execution_trace=trace)

            allowed = all(results_valid.values()) if results_valid else True
            max_risk = max(results_score.values(), default=0.0)
            scores = self._scores_from_results(results_score, allowed)
            violations_o: list[ViolationItem] = []
            if not allowed:
                failed = [k for k, ok in results_valid.items() if not ok]
                detail = f"failed: {', '.join(failed)}" if failed else "blocked"
                violations_o.append(
                    ViolationItem(
                        source="llm_guard",
                        validator=failed[0] if failed else "scan",
                        category="safety",
                        score=max_risk,
                        detail=detail,
                    )
                )
            trace.append(
                ExecutionCheck(
                    layer="llm_guard",
                    step="output",
                    outcome="passed" if allowed else "blocked",
                    detail=None if allowed else violations_o[-1].detail,
                )
            )
            return StageResult(
                allowed=allowed,
                action="pass" if allowed else "block",
                sanitized_text=sanitized if sanitized != text else None,
                violations=violations_o,
                scores=scores,
                short_circuit=ctx.profile_config.short_circuit,
                execution_trace=trace,
            )

        trace.append(
            ExecutionCheck(
                layer="llm_guard",
                step=stage_label,
                outcome="skipped",
                detail="unknown stage",
            )
        )
        return StageResult(True, "pass", None, [], ValidationScores(), execution_trace=trace)
