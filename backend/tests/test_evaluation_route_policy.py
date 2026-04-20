"""Evaluation route resolution (subset vs all)."""

from __future__ import annotations

import pytest

from evaluation.route_policy import evaluation_routes_for_job


def test_input_all_when_routes_none() -> None:
    r = evaluation_routes_for_job("input", None)
    assert r == ("input", "retrieval", "ingestion_chunk", "context", "full", "document_ingestion")


def test_output_subset_order() -> None:
    r = evaluation_routes_for_job("output", ["full", "output"])
    assert r == ("output", "full")


def test_input_single() -> None:
    r = evaluation_routes_for_job("input", ["context"])
    assert r == ("context",)


def test_unknown_route_raises() -> None:
    with pytest.raises(ValueError, match="Invalid route"):
        evaluation_routes_for_job("input", ["output"])


def test_empty_raises() -> None:
    with pytest.raises(ValueError, match="at least one"):
        evaluation_routes_for_job("input", [])
