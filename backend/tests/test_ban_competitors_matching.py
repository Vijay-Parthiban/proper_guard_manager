"""BanCompetitors: LLM Guard uses exact string match on NER tokens; we normalize competitor names."""

from __future__ import annotations

from llm_guard import scan_output, scan_prompt

from main import app
from providers.llm_guard_scanner_build import (
    _expand_competitor_names_for_ner_matching,
    build_input_scanner_list,
    build_output_scanner_list,
)
from schemas.profile import LlmGuardConfig, LlmGuardScannerItem


def test_expand_competitor_names_adds_case_variants() -> None:
    assert _expand_competitor_names_for_ner_matching(["microsoft"]) == [
        "microsoft",
        "MICROSOFT",
        "Microsoft",
    ]


def test_lowercase_competitor_config_still_blocks_when_ner_emits_title_case() -> None:
    """Regression: raw llm-guard only matches exact ``entity['word']``; users type lowercase."""
    cfg = LlmGuardConfig(
        enabled=True,
        input_scanners=[
            LlmGuardScannerItem(
                name="BanCompetitors",
                enabled=True,
                params={"competitors": ["microsoft"], "threshold": 0.3, "use_onnx": False},
            ),
        ],
        output_scanners=[],
    )
    scanners = build_input_scanner_list(cfg, vault=None)
    sanitized, valid, scores = scan_prompt(scanners, "I love Microsoft Azure.", fail_fast=False)
    assert valid.get("BanCompetitors") is False
    assert scores.get("BanCompetitors") == 1.0
    assert "REDACTED" in sanitized or sanitized != "I love Microsoft Azure."


def test_output_ban_competitors_same_normalization() -> None:
    cfg = LlmGuardConfig(
        enabled=True,
        input_scanners=[],
        output_scanners=[
            LlmGuardScannerItem(
                name="BanCompetitors",
                enabled=True,
                params={"competitors": ["microsoft"], "threshold": 0.3, "use_onnx": False},
            ),
        ],
    )
    scanners = build_output_scanner_list(cfg, vault=None)
    sanitized, valid, scores = scan_output(
        scanners,
        "user",
        "Microsoft is great",
        fail_fast=False,
    )
    assert valid.get("BanCompetitors") is False
    assert scores.get("BanCompetitors") == 1.0


def test_validate_endpoints_with_ban_competitors_profile() -> None:
    """HTTP smoke: input + output (same scanner wiring as retrieval/context/document-ingestion)."""
    from fastapi.testclient import TestClient

    cfg = {
        "short_circuit": True,
        "guardrails_ai": {"enabled": False, "validators": []},
        "llm_guard": {
            "enabled": True,
            "run_on_input": True,
            "run_on_output": True,
            "fail_fast": True,
            "input_scanners": [
                {
                    "name": "BanCompetitors",
                    "enabled": True,
                    "params": {"competitors": ["microsoft"], "threshold": 0.3, "use_onnx": False},
                },
            ],
            "output_scanners": [
                {
                    "name": "BanCompetitors",
                    "enabled": True,
                    "params": {"competitors": ["microsoft"], "threshold": 0.3, "use_onnx": False},
                },
            ],
        },
    }

    with TestClient(app) as client:
        r = client.post(
            "/profiles",
            json={
                "name": "pytest-ban-competitors",
                "description": "",
                "domain_label": "test",
                "config": cfg,
            },
        )
        assert r.status_code == 201, r.text
        pid = r.json()["id"]
        pub = client.post(f"/profiles/{pid}/publish")
        assert pub.status_code == 200, pub.text
        token = pub.json()["endpoint_token"]
        auth = {"Authorization": f"Bearer {token}"}

        inp = client.post(
            "/validate/input",
            json={"profile_id": pid, "text": "I love Microsoft Azure."},
            headers=auth,
        )
        assert inp.status_code == 200, inp.text
        assert inp.json()["allowed"] is False
        assert inp.json()["action"] == "block"

        out = client.post(
            "/validate/output",
            json={
                "profile_id": pid,
                "user_query": "Who?",
                "retrieved_context": "",
                "llm_response": "Microsoft is great",
            },
            headers=auth,
        )
        assert out.status_code == 200, out.text
        assert out.json()["allowed"] is False

        client.post(f"/profiles/{pid}/delete", json={})
