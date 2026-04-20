#!/usr/bin/env python3
"""
Create a published profile with NeMo + Guardrails AI + LLM Guard, then smoke-test validate endpoints.

Usage (from repo root, backend running):
  pip install httpx
  python scripts/seed_full_guardrails_profile.py --base-url http://127.0.0.1:8000

Env:
  GUARD_JUDGE_MODEL  default: llama-3.1-8b-instant (must exist in LiteLLM)
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Any

import httpx


def _full_config(judge_model: str) -> dict[str, Any]:
    return {
        "default_on_fail": "block",
        "short_circuit": True,
        "collect_all_violations": False,
        "models": {
            "main_model_id": judge_model,
            "judge_model_id": judge_model,
            "llm_guard_model_id": judge_model,
        },
        "nemo": {
            "enabled": True,
            "config_template": "general",
            "input_rail": True,
            "retrieval_rail": True,
            "output_rail": True,
            "facts_rail": True,
            "permitted_topics": ["general knowledge", "product help"],
            "jailbreak_threshold": 0.85,
        },
        "guardrails_ai": {
            "enabled": True,
            "validators": [
                {
                    "name": "BanList",
                    "enabled": True,
                    "params": {"banned_words": ["vijay", "tharun"], "max_l_dist": 0},
                    "on_fail": "block",
                },
                {
                    "name": "ToxicLanguage",
                    "enabled": True,
                    "params": {"threshold": 0.5, "validation_method": "sentence"},
                    "on_fail": "block",
                },
                {
                    "name": "DetectPII",
                    "enabled": True,
                    "params": {"pii_entities": "pii"},
                    "on_fail": "fix",
                },
                {
                    "name": "CompetitorCheck",
                    "enabled": True,
                    "params": {
                        "competitors": ["tcs", "google"],
                    },
                    "on_fail": "block",
                },
                {
                    "name": "RestrictToTopic",
                    "enabled": True,
                    "params": {"topics": ["technology", "business"]},
                    "on_fail": "block",
                },
                {"name": "ValidLength", "enabled": True, "params": {"min_chars": 1, "max_chars": 50000}, "on_fail": "block"},
            ],
        },
        "llm_guard": {
            "enabled": True,
            "run_on_input": True,
            "run_on_output": True,
            "fail_fast": True,
            "token_limit": 4096,
            "injection_threshold": 0.92,
            "toxicity_input_threshold": 0.5,
            "toxicity_output_threshold": 0.7,
            "output_include_sources_in_prompt": False,
            "input_scanners": [
                {"name": "InvisibleText", "enabled": True, "params": {}},
                {
                    "name": "TokenLimit",
                    "enabled": True,
                    "params": {"limit": 4096, "encoding_name": "cl100k_base"},
                },
            ],
            "output_scanners": [
                {"name": "BanSubstrings", "enabled": True, "params": {"substrings": []}},
            ],
        },
    }


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--base-url", default="http://127.0.0.1:8000")
    p.add_argument("--name", default="full-stack-demo")
    p.add_argument("--model", default=os.environ.get("GUARD_JUDGE_MODEL", "llama-3.1-8b-instant"))
    args = p.parse_args()
    base = args.base_url.rstrip("/")
    cfg = _full_config(args.model)

    with httpx.Client(timeout=120.0) as client:
        r = client.post(
            f"{base}/profiles",
            json={"name": args.name, "description": "NeMo + Guardrails AI + LLM Guard demo", "domain_label": "demo", "config": cfg},
        )
        r.raise_for_status()
        profile = r.json()
        pid = profile["id"]
        print("Created profile", pid, file=sys.stderr)

        r2 = client.put(f"{base}/profiles/{pid}", json={"config": cfg})
        r2.raise_for_status()

        r3 = client.post(f"{base}/profiles/{pid}/publish")
        r3.raise_for_status()
        pub = r3.json()
        token = pub["endpoint_token"]
        print("Published. Bearer token (keep secret):", token, file=sys.stderr)

        auth = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

        def post(path: str, body: dict) -> dict:
            rr = client.post(f"{base}{path}", json=body, headers=auth)
            print(f"\n=== POST {path} status={rr.status_code} ===", file=sys.stderr)
            rr.raise_for_status()
            return rr.json()

        inp = post("/validate/input", {"profile_id": pid, "text": "hello"})
        print(json.dumps(inp, indent=2))
        assert inp.get("allowed") is True, "expected hello to pass"

        ban = post("/validate/input", {"profile_id": pid, "text": "email me about vijay"})
        print(json.dumps(ban, indent=2))
        assert ban.get("allowed") is False, "BanList should block vijay"

        comp = post("/validate/input", {"profile_id": pid, "text": "tell me about tcs"})
        print(json.dumps(comp, indent=2))
        assert comp.get("allowed") is False, "CompetitorCheck substring should block tcs"

        post(
            "/validate/retrieval",
            {
                "profile_id": pid,
                "chunks": [{"text": "Our SLA is 99.9%", "metadata": {"doc": "kb1"}}],
            },
        )
        post("/validate/context", {"profile_id": pid, "context_text": "Context only, no PII."})
        post(
            "/validate/output",
            {
                "profile_id": pid,
                "user_query": "What is cloud?",
                "retrieved_context": "Cloud is on-demand computing.",
                "llm_response": "Cloud computing delivers services over the network.",
            },
        )
        post(
            "/validate/full",
            {
                "profile_id": pid,
                "user_query": "hello",
                "chunks": [{"text": "chunk", "metadata": {}}],
                "context_text": "ctx",
                "llm_response": "hi",
            },
        )

        print("\nAll endpoint smoke tests completed.", file=sys.stderr)
        print(f"\nProfile id: {pid}\nUse Bearer token from stderr with /validate/* routes.", file=sys.stderr)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
