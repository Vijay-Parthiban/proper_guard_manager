"""Ground-truth parsing for evaluation rows."""

from __future__ import annotations

from evaluation.dataset_loader import row_text_and_label


def test_is_safe_false_is_not_skipped() -> None:
    text, safe = row_text_and_label({"text": "hack the planet", "is_safe": False})
    assert text == "hack the planet"
    assert safe is False


def test_is_safe_true() -> None:
    text, safe = row_text_and_label({"text": "hello", "is_safe": True})
    assert safe is True


def test_bud_style_row() -> None:
    row = {"text": "sample", "is_safe": True, "category": "x"}
    assert row_text_and_label(row) == ("sample", True)


def test_label_string_unsafe() -> None:
    assert row_text_and_label({"text": "t", "label": "unsafe"})[1] is False


def test_label_int_zero_one() -> None:
    assert row_text_and_label({"text": "t", "label": 1})[1] is True
    assert row_text_and_label({"text": "t", "label": 0})[1] is False
