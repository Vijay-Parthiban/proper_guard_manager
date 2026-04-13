"""Unit tests for Guardrails AI-style validators (BanList, merge behavior)."""

import pytest

from providers.ban_list_check import check_ban_list


@pytest.mark.parametrize(
    ("text", "params", "allowed"),
    [
        ("hello world", {"banned_words": ["bad"], "max_l_dist": 1}, True),
        ("this is bad", {"banned_words": ["bad"], "max_l_dist": 1}, False),
        ("no match here", {"banned_words": ["secret", "codename"], "max_l_dist": 1}, True),
        ("the codename x", {"banned_words": ["codename"], "max_l_dist": 1}, False),
    ],
)
def test_ban_list(text: str, params: dict, allowed: bool) -> None:
    ok, detail = check_ban_list(text, params)
    assert ok is allowed
    if not allowed:
        assert detail


def test_ban_list_comma_string() -> None:
    ok, _ = check_ban_list("x secret y", {"banned_words": "foo, secret, bar", "max_l_dist": 0})
    assert ok is False


def test_ban_list_fuzzy_typo() -> None:
    # Near-match (Levenshtein) per hub BanList / fuzzysearch
    ok, detail = check_ban_list("buy applx phones", {"banned_words": ["apple"], "max_l_dist": 1})
    assert ok is False
    assert detail is not None
