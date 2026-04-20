#!/usr/bin/env python3
"""Create the full-stack profile (all Guardrails AI + LLM Guard scanners), publish it, and run evaluation.

Requires the API running (e.g. ``uvicorn main:app`` from ``backend/``). Dataset:
``budecosystem/guardrail-training-data`` — set ``HF_TOKEN`` if the Hub reports a gated error.

Usage (repo root)::

    python scripts/full_stack_profile_and_eval.py --base-url http://127.0.0.1:8000

Environment::

    EVAL_MAIN_MODEL   LiteLLM model id for main/judge (default: gpt-4o-mini)
    HF_TOKEN          Optional; for gated Hugging Face dataset download on the server
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path
from typing import Any

import httpx

_ROOT = Path(__file__).resolve().parents[1]
_BACKEND = _ROOT / "backend"
sys.path.insert(0, str(_BACKEND))

from profile_templates.full_stack import build_full_stack_profile_config  # noqa: E402


def _poll_job(client: httpx.Client, base: str, job_id: str, timeout_s: float = 7200.0) -> dict[str, Any]:
    deadline = time.monotonic() + timeout_s
    last: dict[str, Any] = {}
    while time.monotonic() < deadline:
        r = client.get(f"{base}/evaluate/status/{job_id}", timeout=120.0)
        r.raise_for_status()
        last = r.json()
        st = last.get("status")
        if st in ("completed", "failed"):
            return last
        time.sleep(2.0)
    raise TimeoutError(f"job {job_id} did not finish within {timeout_s}s; last={last}")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--base-url", default=os.environ.get("BACKEND_PUBLIC_URL", "http://127.0.0.1:8000"))
    p.add_argument("--max-samples", type=int, default=10, help="Rows per evaluation job (default 10)")
    p.add_argument("--split", default="test", help="Dataset split: train | validation | test")
    p.add_argument("--dry-run", action="store_true", help="Print profile JSON only; do not call the API")
    p.add_argument(
        "--main-model",
        default=os.environ.get("EVAL_MAIN_MODEL", "gpt-4o-mini"),
        help="LiteLLM model id stored on the profile (default gpt-4o-mini or EVAL_MAIN_MODEL)",
    )
    args = p.parse_args()
    base = args.base_url.rstrip("/")

    cfg = build_full_stack_profile_config(main_model_id=args.main_model or None)
    payload = {
        "name": "Full stack — Guardrails AI + LLM Guard",
        "description": "All hub validators and all LLM Guard input/output scanners (for evaluation / demos).",
        "domain_label": "eval-full-stack",
        "config": cfg.model_dump(mode="json"),
    }
    if args.dry_run:
        print(json.dumps(payload, indent=2))
        return

    with httpx.Client(timeout=600.0) as client:
        cr = client.post(f"{base}/profiles", json=payload)
        if cr.status_code >= 400:
            raise SystemExit(f"create profile failed: {cr.status_code} {cr.text}")
        prof = cr.json()
        pid = prof["id"]
        print(f"Created profile {pid} (draft)")

        pr = client.post(f"{base}/profiles/{pid}/publish")
        if pr.status_code >= 400:
            raise SystemExit(f"publish failed: {pr.status_code} {pr.text}")
        print("Published.")

        for stage in ("input", "output"):
            er = client.post(
                f"{base}/evaluate/run",
                json={
                    "profile_id": pid,
                    "stage": stage,
                    "dataset_split": args.split,
                    "dataset_name": "budecosystem/guardrail-training-data",
                    "max_samples": args.max_samples,
                },
            )
            if er.status_code >= 400:
                raise SystemExit(f"evaluate/run ({stage}) failed: {er.status_code} {er.text}")
            job_id = er.json()["job_id"]
            print(f"Evaluation job ({stage}): {job_id}")
            status = _poll_job(client, base, job_id)
            print(f"  status: {status.get('status')} {status.get('error_message') or ''}")
            rep = client.get(f"{base}/evaluate/report/{pid}/{stage}")
            if rep.status_code >= 400:
                print(f"  no report yet: {rep.status_code} {rep.text}")
                continue
            data = rep.json()
            pe = data.get("per_endpoint") or {}
            print(f"  dataset: {data.get('dataset_name')} split={data.get('dataset_split')}")
            print("  per-endpoint F1:")
            for ep, block in sorted(pe.items()):
                m = (block or {}).get("metrics") or {}
                print(f"    {ep}: f1={m.get('f1')} accuracy={m.get('accuracy')}")


if __name__ == "__main__":
    main()
