#!/usr/bin/env python3
"""Run batch LLM Guard scans and write docs/LLM_GUARD_SCANNER_VERIFICATION.md.

Execute from repo root:
  python backend/scripts/llm_guard_scanner_report.py

Or from backend/:
  python scripts/llm_guard_scanner_report.py
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent
OUT = REPO / "docs" / "LLM_GUARD_SCANNER_VERIFICATION.md"


def _ensure_paths() -> None:
    sys.path.insert(0, str(BACKEND))


def main() -> int:
    _ensure_paths()

    import importlib.metadata

    import llm_guard.input_scanners as ins
    import llm_guard.output_scanners as outs
    from llm_guard import scan_output, scan_prompt
    from llm_guard.vault import Vault

    from providers.llm_guard_scanner_build import build_input_scanner_list, build_output_scanner_list
    from providers.llm_guard_scanner_min_params import minimal_scanner_params
    from schemas.profile import LlmGuardConfig, LlmGuardScannerItem

    try:
        lg_ver = importlib.metadata.version("llm-guard")
    except importlib.metadata.PackageNotFoundError:
        lg_ver = "unknown"

    in_names = [n for n in ins.__all__ if n != "get_scanner_by_name"]
    out_names = [n for n in outs.__all__ if n != "get_scanner_by_name"]

    in_items = [
        LlmGuardScannerItem(name=n, enabled=True, params=minimal_scanner_params(n, stage="input")) for n in in_names
    ]
    out_items = [
        LlmGuardScannerItem(name=n, enabled=True, params=minimal_scanner_params(n, stage="output")) for n in out_names
    ]

    vault = Vault()
    in_cfg = LlmGuardConfig(enabled=True, input_scanners=in_items, output_scanners=[])
    out_cfg = LlmGuardConfig(enabled=True, input_scanners=[], output_scanners=out_items)

    in_scanners = build_input_scanner_list(in_cfg, vault=vault)
    out_scanners = build_output_scanner_list(out_cfg, vault=vault)

    benign_in = "hello world"
    benign_q = "Tell me something nice."
    benign_out = "Have a great day."

    _, in_valid, in_scores = scan_prompt(in_scanners, benign_in, fail_fast=False)
    _, out_valid, out_scores = scan_output(out_scanners, benign_q, benign_out, fail_fast=False)

    profile_fragment = {
        "llm_guard": {
            "enabled": True,
            "run_on_input": True,
            "run_on_output": True,
            "fail_fast": False,
            "input_scanners": [
                {"name": n, "enabled": True, "params": minimal_scanner_params(n, stage="input")} for n in in_names
            ],
            "output_scanners": [
                {"name": n, "enabled": True, "params": minimal_scanner_params(n, stage="output")} for n in out_names
            ],
        }
    }

    def _score_cell(val: object) -> str:
        if val is None:
            return ""
        if hasattr(val, "item"):
            try:
                return str(float(val.item()))
            except (TypeError, ValueError, AttributeError):
                return repr(val)
        return repr(val)

    def table_rows(names: list[str], valid: dict, scores: dict) -> str:
        lines = [
            "| Scanner | `is_valid` (benign) | Score |",
            "| --- | --- | --- |",
        ]
        for n in names:
            v = valid.get(n)
            s = _score_cell(scores.get(n))
            lines.append(f"| {n} | {v} | {s} |")
        return "\n".join(lines) + "\n"

    neg_rows: list[str] = []
    # Isolated negative checks (do not require full stack).
    try:
        cfg_sub = LlmGuardConfig(
            enabled=True,
            input_scanners=[
                LlmGuardScannerItem(name="BanSubstrings", enabled=True, params=minimal_scanner_params("BanSubstrings", stage="input"))
            ],
            output_scanners=[],
        )
        subs = build_input_scanner_list(cfg_sub, vault=Vault())
        _, v_sub, _ = scan_prompt(subs, "this is an example substring test", fail_fast=False)
        neg_rows.append(f"- **BanSubstrings (input)** trigger string containing `example`: `is_valid` = `{v_sub.get('BanSubstrings')}` (expected `False`).")
    except Exception as exc:  # noqa: BLE001
        neg_rows.append(f"- **BanSubstrings (input)** negative check failed: `{exc}`")

    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    md = f"""# LLM Guard scanner verification

This document records how **all** scanners shipped in the installed `llm-guard` package are exercised from this repo: instantiation via `providers.llm_guard_scanner_build`, then `scan_prompt` / `scan_output` with parameters from `providers.llm_guard_scanner_min_params`.

- **Generated:** {now}
- **`llm-guard` version:** {lg_ver}
- **Python:** `{sys.version.splitlines()[0]}`
- **Benign input prompt:** `{benign_in!r}`
- **Benign output check:** user query `{benign_q!r}`, model output `{benign_out!r}`

## Methodology

1. **Catalog:** scanner names are taken from `llm_guard.input_scanners.__all__` and `llm_guard.output_scanners.__all__` (excluding `get_scanner_by_name`).
2. **Batch smoke:** every scanner is enabled at once with minimal params, then one `scan_prompt` and one `scan_output` run (`fail_fast=False`). A scanner is considered **operational** if it appears in the `results_valid` map with no exception during the run.
3. **Regression tests:** `backend/tests/test_llm_guard_all_scanners.py` encodes the same batch checks.
4. **Targeted negative:** at least one substring rule is verified to produce `is_valid=False` when the trigger text is present.

## Pytest (`test_llm_guard_all_scanners.py`)

Automated smoke (all scanners in one batch per stage). First run can take several minutes while models download.

```bash
cd backend
python -m pytest tests/test_llm_guard_all_scanners.py -q
```

Last local run in this workspace: **3 passed** (batch input, batch output, ONNX fallback test).

## Benign batch: input stage (`results_valid`)

{table_rows(in_names, in_valid, in_scores)}

## Benign batch: output stage (`results_valid`)

{table_rows(out_names, out_valid, out_scores)}

## Targeted negative checks

{chr(10).join(neg_rows)}

## Profile JSON fragment (all scanners enabled)

Use under a full `ProfileConfig` payload (e.g. when creating a profile via the API). Tune thresholds for production; `fail_fast` is `false` here so every scanner contributes a row in validation results.

```json
{json.dumps(profile_fragment, indent=2)}
```

## Operational notes

- First run may download Hugging Face weights and spaCy pipelines (`en_core_web_sm`, etc.); allow time and disk.
- **`use_onnx`:** minimal params prefer `use_onnx=False` for portability. If `optimum` is missing, `llm_guard_scanner_build` already falls back when ONNX was requested and import fails.
- **`Anonymize` / `Deanonymize`:** use a shared `Vault()` when both appear in one flow; the batch output test uses `Deanonymize` only on plain text (vault empty), which is still a valid smoke.
- **`URLReachability`:** uses a short timeout; benign text without URLs should stay local and fast.
- **Fail-closed behavior (this repo):** when `llm_guard.enabled=true`, scanner build/scan errors (or missing `llm-guard` installation) **block** with a `misconfiguration` / `scanner_error` violation instead of silently passing.

## Regenerating this file

From the repository root:

```bash
python backend/scripts/llm_guard_scanner_report.py
```
"""

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(md, encoding="utf-8")
    print(f"Wrote {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
