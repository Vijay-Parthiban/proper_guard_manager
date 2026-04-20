#!/usr/bin/env python3
"""Emit a JSON snippet for profile ``llm_guard`` with every scanner (disabled by default).

Uses ``providers.llm_guard_minimal_params`` so params match what smoke tests use. Enable scanners
selectively in the UI or by setting ``enabled`` to true.

Run from repo root::

    python scripts/emit_llm_guard_full_scanner_config.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

# Repo root: scripts/ -> parent
_ROOT = Path(__file__).resolve().parents[1]
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT / "backend"))

from providers.llm_guard_minimal_params import minimal_scanner_params  # noqa: E402
from providers.llm_guard_scanner_catalog import (  # noqa: E402
    LLM_GUARD_INPUT_SCANNER_NAMES,
    LLM_GUARD_OUTPUT_SCANNER_NAMES,
)


def main() -> None:
    payload = {
        "enabled": False,
        "input_scanners": sorted(
            [
                {
                    "name": n,
                    "enabled": False,
                    "params": minimal_scanner_params(n, stage="input"),
                }
                for n in LLM_GUARD_INPUT_SCANNER_NAMES
            ],
            key=lambda x: x["name"],
        ),
        "output_scanners": sorted(
            [
                {
                    "name": n,
                    "enabled": False,
                    "params": minimal_scanner_params(n, stage="output"),
                }
                for n in LLM_GUARD_OUTPUT_SCANNER_NAMES
            ],
            key=lambda x: x["name"],
        ),
    }
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
