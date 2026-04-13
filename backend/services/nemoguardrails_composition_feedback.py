"""Collects violations/scores from NeMo custom actions during one validation call."""

from __future__ import annotations

from typing import Any

_items: list[dict[str, Any]] = []


def reset() -> None:
    global _items
    _items = []


def append_violation_bundle(
    *,
    allowed: bool,
    violations: list | None = None,
    scores: dict[str, Any] | None = None,
    layer: str,
    step: str,
    sanitized_text: str | None = None,
) -> None:
    _items.append(
        {
            "allowed": allowed,
            "violations": list(violations or []),
            "scores": dict(scores or {}),
            "layer": layer,
            "step": step,
            "sanitized_text": sanitized_text,
        }
    )


def drain() -> list[dict[str, Any]]:
    return list(_items)
