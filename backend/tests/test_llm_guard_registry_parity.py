"""Installed ``llm-guard`` must expose the scanner set we support (see upstream README / docs)."""

from __future__ import annotations

import llm_guard.input_scanners as ins
import llm_guard.output_scanners as outs

from providers.llm_guard_scanner_catalog import (
    LLM_GUARD_INPUT_SCANNER_NAMES as _EXPECTED_INPUT,
    LLM_GUARD_OUTPUT_SCANNER_NAMES as _EXPECTED_OUTPUT,
)

# https://github.com/protectai/llm-guard#supported-scanners — update when upgrading ``llm-guard``.


def test_input_scanner_names_match_upstream_package() -> None:
    got = frozenset(n for n in ins.__all__ if n != "get_scanner_by_name")
    assert got == _EXPECTED_INPUT, f"mismatch: extra={got - _EXPECTED_INPUT}, missing={_EXPECTED_INPUT - got}"


def test_output_scanner_names_match_upstream_package() -> None:
    got = frozenset(n for n in outs.__all__ if n != "get_scanner_by_name")
    assert got == _EXPECTED_OUTPUT, f"mismatch: extra={got - _EXPECTED_OUTPUT}, missing={_EXPECTED_OUTPUT - got}"


def test_url_reachability_success_status_codes_coerced_to_int() -> None:
    from providers.llm_guard_scanner_build import instantiate_output_scanner
    from schemas.profile import LlmGuardScannerItem

    s = instantiate_output_scanner(
        LlmGuardScannerItem(
            name="URLReachability",
            enabled=True,
            params={"success_status_codes": ["200", "301"], "timeout": 2},
        ),
        vault=None,
    )
    assert s._success_status_codes == [200, 301]
    assert s._timeout == 2
