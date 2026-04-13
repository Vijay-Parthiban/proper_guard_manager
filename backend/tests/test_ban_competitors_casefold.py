"""BanCompetitors: case-insensitive matching (compat wrapper)."""

from __future__ import annotations

from providers.llm_guard_compat import BanCompetitorsInput, BanCompetitorsOutput


def test_ban_competitors_class_names_preserved_for_traces() -> None:
    assert BanCompetitorsInput.__name__ == "BanCompetitors"
    assert BanCompetitorsOutput.__name__ == "BanCompetitors"


def test_ban_competitors_input_matches_different_casing_without_loading_models() -> None:
    obj = BanCompetitorsInput.__new__(BanCompetitorsInput)
    obj._competitors = ["Infosys"]
    obj._threshold = 0.0
    obj._redact = False
    obj._ner_pipeline = lambda _p: [
        {"word": "INFOSYS", "start": 14, "end": 21, "score": 0.99},
    ]
    _sanitized, ok, score = BanCompetitorsInput.scan(obj, "Tell me about INFOSYS")
    assert ok is False
    assert score == 1.0


def test_ban_competitors_input_list_upper_entity_lower() -> None:
    obj = BanCompetitorsInput.__new__(BanCompetitorsInput)
    obj._competitors = ["INFOSYS"]
    obj._threshold = 0.0
    obj._redact = False
    obj._ner_pipeline = lambda _p: [
        {"word": "Infosys", "start": 14, "end": 21, "score": 0.99},
    ]
    _sanitized, ok, score = BanCompetitorsInput.scan(obj, "Tell me about Infosys")
    assert ok is False
    assert score == 1.0


def test_ban_competitors_output_delegates() -> None:
    out = BanCompetitorsOutput.__new__(BanCompetitorsOutput)
    inner = BanCompetitorsInput.__new__(BanCompetitorsInput)
    inner._competitors = ["Acme"]
    inner._threshold = 0.0
    inner._redact = False
    inner._ner_pipeline = lambda _p: [
        {"word": "ACME", "start": 0, "end": 4, "score": 0.99},
    ]
    out._scanner = inner
    _t, ok, score = BanCompetitorsOutput.scan(out, "", "ACME corp")
    assert ok is False
    assert score == 1.0
