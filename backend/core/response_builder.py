import time
import uuid
from uuid import UUID

from schemas.validation import ExecutionCheck, ValidationResponse, ValidationScores, ViolationItem


def new_trace_id() -> str:
    return str(uuid.uuid4())


def empty_scores() -> ValidationScores:
    return ValidationScores()


def _build_result_summary(
    *,
    allowed: bool,
    stage: str,
    violations: list[ViolationItem],
    execution_trace: list[ExecutionCheck],
) -> str:
    if not allowed and violations:
        v = violations[-1]
        detail = (v.detail or "").strip()
        tail = f" — {detail}" if detail else ""
        return f"Blocked at stage '{stage}': {v.source} / {v.validator}{tail}"
    if allowed:
        parts = [f"{c.layer}/{c.step}: {c.outcome}" for c in execution_trace if c.outcome != "skipped"]
        if parts:
            return f"Stage '{stage}' passed. Checks: " + "; ".join(parts) + "."
        return f"Stage '{stage}' passed (no detailed trace)."
    return f"Stage '{stage}': not allowed."


def build_validation_response(
    *,
    allowed: bool,
    action: str,
    sanitized_text: str | None,
    violations: list[ViolationItem],
    scores: ValidationScores,
    profile_id: UUID,
    profile_version: int,
    stage: str,
    trace_id: str,
    start: float,
    execution_trace: list[ExecutionCheck] | None = None,
    result_summary: str | None = None,
) -> ValidationResponse:
    trace = list(execution_trace or [])
    summary = result_summary if result_summary is not None else _build_result_summary(
        allowed=allowed,
        stage=stage,
        violations=violations,
        execution_trace=trace,
    )
    return ValidationResponse(
        allowed=allowed,
        action=action,
        sanitized_text=sanitized_text,
        violations=violations,
        scores=scores,
        profile_id=profile_id,
        profile_version=profile_version,
        stage=stage,
        trace_id=trace_id,
        latency_ms=(time.perf_counter() - start) * 1000.0,
        result_summary=summary,
        execution_trace=trace,
    )


def merge_scores(base: ValidationScores, extra: dict) -> ValidationScores:
    data = base.model_dump()
    for k, v in extra.items():
        if hasattr(base, k) and v is not None:
            data[k] = v
    return ValidationScores(**{k: v for k, v in data.items() if k in ValidationScores.model_fields})
