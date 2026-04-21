"""Aggregation of per-scanner scores into API ValidationScores."""

from __future__ import annotations

from providers.llm_guard_provider import LlmGuardProvider


def test_llm_guard_safe_ignores_negative_scanner_scores_when_allowed() -> None:
    """Vendor scanners often use -1.0 as a sentinel on pass; max() would otherwise yield llm_guard_safe > 1."""
    p = LlmGuardProvider(client=None)
    scores = p._scores_from_results({"Toxicity": -1.0, "BanCompetitors": -1.0}, allowed=True)
    assert scores.llm_guard_safe == 1.0


def test_llm_guard_safe_reflects_positive_risk() -> None:
    p = LlmGuardProvider(client=None)
    scores = p._scores_from_results({"Toxicity": 0.75}, allowed=True)
    assert scores.llm_guard_safe == 0.25


def test_llm_guard_safe_zero_when_blocked() -> None:
    p = LlmGuardProvider(client=None)
    scores = p._scores_from_results({"Toxicity": 0.1}, allowed=False)
    assert scores.llm_guard_safe == 0.0
