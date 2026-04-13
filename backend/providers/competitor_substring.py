"""Deterministic competitor mention check (case-insensitive substring)."""

from typing import Any


def normalize_competitor_list(params: dict[str, Any]) -> list[str]:
    raw = params.get("competitors") or []
    if isinstance(raw, str):
        return [x.strip() for x in raw.replace("\n", ",").split(",") if x.strip()]
    return [str(x).strip() for x in raw if str(x).strip()]


def check_competitor_substrings(text: str, params: dict[str, Any]) -> tuple[bool, str | None]:
    """
    Returns (allowed, detail_if_blocked).
    If any competitor string appears as a substring of user text (case-insensitive), blocks.
    """
    comps = normalize_competitor_list(params)
    if not comps:
        return True, None
    tl = text.lower()
    for c in comps:
        cl = c.lower()
        if cl and cl in tl:
            return False, f"Mentions competitor (matched: {c!r})"
    return True, None
