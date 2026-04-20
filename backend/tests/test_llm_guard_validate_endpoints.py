"""Integration tests: published profile with only LLM Guard hits every /validate/* route."""

from __future__ import annotations

import base64
from typing import Any

import pytest
from fastapi.testclient import TestClient

from main import app


def _llm_only_config(*, short_circuit: bool = True) -> dict[str, Any]:
    """Fast scanners only (no HF classifiers) so CI stays quick."""
    return {
        "short_circuit": short_circuit,
        "guardrails_ai": {"enabled": False, "validators": []},
        "llm_guard": {
            "enabled": True,
            "run_on_input": True,
            "run_on_output": True,
            "fail_fast": True,
            "input_scanners": [
                {"name": "InvisibleText", "enabled": True, "params": {}},
                {
                    "name": "TokenLimit",
                    "enabled": True,
                    "params": {"limit": 500_000, "encoding_name": "cl100k_base"},
                },
            ],
            "output_scanners": [
                {"name": "BanSubstrings", "enabled": True, "params": {"substrings": []}},
            ],
        },
    }


def _strict_token_config() -> dict[str, Any]:
    """Input fails when text exceeds a tiny token budget."""
    c = _llm_only_config(short_circuit=True)
    c["llm_guard"]["input_scanners"] = [
        {"name": "TokenLimit", "enabled": True, "params": {"limit": 3, "encoding_name": "cl100k_base"}},
    ]
    return c


@pytest.fixture()
def llm_only_published() -> tuple[TestClient, str, dict[str, str]]:
    """Client, profile_id, auth headers (publish issues ``endpoint_token``)."""
    with TestClient(app) as client:
        r = client.post(
            "/profiles",
            json={
                "name": "pytest-llm-guard-only",
                "description": "LLM Guard scanners only",
                "domain_label": "test",
                "config": _llm_only_config(),
            },
        )
        assert r.status_code == 201, r.text
        pid = r.json()["id"]
        pub = client.post(f"/profiles/{pid}/publish")
        assert pub.status_code == 200, pub.text
        token = pub.json()["endpoint_token"]
        assert token
        headers = {"Authorization": f"Bearer {token}"}
        yield client, pid, headers
        client.post(f"/profiles/{pid}/delete", json={})


def test_validate_input_output_context_retrieval_full(llm_only_published: tuple[TestClient, str, dict[str, str]]) -> None:
    client, pid, auth = llm_only_published

    inp = client.post("/validate/input", json={"profile_id": pid, "text": "Hello world."}, headers=auth)
    assert inp.status_code == 200, inp.text
    body = inp.json()
    assert body["allowed"] is True
    assert body["action"] == "pass"
    assert any(
        t.get("layer") == "llm_guard" and t.get("outcome") == "passed" and t.get("step") == "input"
        for t in body["execution_trace"]
    )

    out = client.post(
        "/validate/output",
        json={
            "profile_id": pid,
            "user_query": "Say hi",
            "retrieved_context": "",
            "llm_response": "Hi there!",
        },
        headers=auth,
    )
    assert out.status_code == 200, out.text
    out_body = out.json()
    assert out_body["allowed"] is True
    assert any(
        t.get("layer") == "llm_guard" and t.get("outcome") == "passed" and t.get("step") == "output"
        for t in out_body["execution_trace"]
    )

    ctx = client.post("/validate/context", json={"profile_id": pid, "context_text": "Some context."}, headers=auth)
    assert ctx.status_code == 200, ctx.text
    ctx_body = ctx.json()
    assert ctx_body["allowed"] is True
    assert any(
        t.get("layer") == "llm_guard" and t.get("outcome") == "passed" and t.get("step") == "context"
        for t in ctx_body["execution_trace"]
    )

    ret = client.post(
        "/validate/retrieval",
        json={"profile_id": pid, "chunks": [{"text": "chunk one", "metadata": {}}]},
        headers=auth,
    )
    assert ret.status_code == 200, ret.text
    ret_body = ret.json()
    assert ret_body["allowed"] is True
    assert any(
        t.get("layer") == "llm_guard" and t.get("outcome") == "passed" and t.get("step") == "input"
        for t in ret_body["execution_trace"]
    )

    ich = client.post(
        "/validate/ingestion-chunk",
        json={"profile_id": pid, "chunks": [{"text": "ingest chunk", "metadata": {}}]},
        headers=auth,
    )
    assert ich.status_code == 200, ich.text
    ich_body = ich.json()
    assert ich_body["allowed"] is True
    assert any(
        t.get("layer") == "llm_guard" and t.get("outcome") == "passed" and t.get("step") == "input"
        for t in ich_body["execution_trace"]
    )

    raw = b"hello bytes"
    b64 = base64.standard_b64encode(raw).decode("ascii")
    doc = client.post(
        "/validate/document-ingestion",
        json={"profile_id": pid, "filename": "note.txt", "mime_type": "text/plain", "content_base64": b64},
        headers=auth,
    )
    assert doc.status_code == 200, doc.text
    doc_body = doc.json()
    assert doc_body["allowed"] is True
    assert any(
        t.get("layer") == "llm_guard" and t.get("outcome") == "passed" and t.get("step") == "document_ingestion"
        for t in doc_body["execution_trace"]
    )

    full = client.post(
        "/validate/full",
        json={
            "profile_id": pid,
            "user_query": "ok",
            "chunks": [{"text": "c1", "metadata": {}}],
            "context_text": "ctx",
            "llm_response": "reply",
        },
        headers=auth,
    )
    assert full.status_code == 200, full.text
    full_body = full.json()
    assert full_body["allowed"] is True
    assert len(full_body["stages"]) == 4


def test_llm_guard_block_honored_when_short_circuit_false() -> None:
    """Regression: pipeline must set allowed=False when LLM Guard fails even if short_circuit is false."""
    with TestClient(app) as client:
        cfg = _strict_token_config()
        cfg["short_circuit"] = False
        r = client.post(
            "/profiles",
            json={
                "name": "pytest-llm-guard-shortcircuit-off",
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
        long_text = "word " * 500
        inp = client.post("/validate/input", json={"profile_id": pid, "text": long_text}, headers=auth)
        assert inp.status_code == 200, inp.text
        body = inp.json()
        assert body["allowed"] is False
        assert body["action"] == "block"
        assert body["violations"]
        client.post(f"/profiles/{pid}/delete", json={})
