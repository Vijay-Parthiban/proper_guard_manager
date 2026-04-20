"""Which validate-route keys are allowed per evaluation job ``stage``."""

from __future__ import annotations

from evaluation.endpoint_dispatch import INPUT_EVAL_ROUTE_KEYS, OUTPUT_EVAL_ROUTE_KEYS


def evaluation_routes_for_job(stage: str, requested: list[str] | None) -> tuple[str, ...]:
    """Return canonical ordered route keys for this run.

    ``requested``:
    - ``None``: all routes for the stage (default).
    - non-empty list: subset only; order follows the canonical tuple (stable UI / logs).

    Raises ``ValueError`` for unknown routes, wrong stage, or empty selection.
    """
    st = (stage or "").strip().lower()
    if st == "input":
        canonical = INPUT_EVAL_ROUTE_KEYS
    elif st == "output":
        canonical = OUTPUT_EVAL_ROUTE_KEYS
    else:
        raise ValueError("stage must be 'input' or 'output'")

    if requested is None:
        return canonical

    if len(requested) == 0:
        raise ValueError("Select at least one endpoint route")

    allowed = set(canonical)
    unknown = sorted({r for r in requested if r not in allowed})
    if unknown:
        raise ValueError(f"Invalid route(s) for stage {stage!r}: {', '.join(unknown)}")

    chosen = set(requested)
    return tuple(r for r in canonical if r in chosen)
