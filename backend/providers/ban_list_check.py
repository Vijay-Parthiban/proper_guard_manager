"""BanList-style checks aligned with hub://guardrails/ban_list (fuzzy matching)."""

from typing import Any

from fuzzysearch import find_near_matches


def check_ban_list(text: str, params: dict[str, Any]) -> tuple[bool, str | None]:
    """
    Returns (allowed, detail_if_blocked).
    Params: banned_words (list[str] or comma-separated string), max_l_dist (int, default 1).
    """
    raw = params.get("banned_words") or params.get("banned_terms") or []
    if isinstance(raw, str):
        banned = [x.strip() for x in raw.replace("\n", ",").split(",") if x.strip()]
    else:
        banned = [str(x).strip() for x in raw if str(x).strip()]
    max_l = int(params.get("max_l_dist", 1))
    if not banned:
        return True, None
    lowered = text.lower()
    for word in banned:
        w = word.lower().strip()
        if not w:
            continue
        if w in lowered:
            return False, f"Contains banned term: {word}"
        if max_l > 0:
            matches = find_near_matches(w, lowered, max_l_dist=max_l)
            if matches:
                return False, f"Near match to banned term: {word}"
    return True, None
