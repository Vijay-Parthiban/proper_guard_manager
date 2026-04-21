"""Smoke tests for all LLM Guard scanners we expose in profiles.

Goal: ensure every scanner can be instantiated and scanned with minimal safe configs
without optional-dependency crashes (e.g. optimum when use_onnx is enabled).
"""

from __future__ import annotations

from llm_guard import scan_output, scan_prompt
from llm_guard.vault import Vault

from providers.llm_guard_scanner_build import build_input_scanner_list, build_output_scanner_list
from providers.llm_guard_scanner_min_params import minimal_scanner_params
from schemas.profile import LlmGuardConfig, LlmGuardScannerItem


def test_all_input_scanners_instantiate_and_scan() -> None:
    import llm_guard.input_scanners as ins

    names = [n for n in ins.__all__ if n != "get_scanner_by_name"]
    items = [
        LlmGuardScannerItem(name=n, enabled=True, params=minimal_scanner_params(n, stage="input"))
        for n in names
    ]
    cfg = LlmGuardConfig(enabled=True, input_scanners=items, output_scanners=[])
    scanners = build_input_scanner_list(cfg, vault=Vault())
    sanitized, results_valid, results_score = scan_prompt(scanners, "hello world", fail_fast=False)
    assert isinstance(sanitized, str)
    assert isinstance(results_valid, dict)
    assert isinstance(results_score, dict)


def test_all_output_scanners_instantiate_and_scan() -> None:
    import llm_guard.output_scanners as outs

    names = [n for n in outs.__all__ if n != "get_scanner_by_name"]
    items = [
        LlmGuardScannerItem(name=n, enabled=True, params=minimal_scanner_params(n, stage="output"))
        for n in names
    ]
    cfg = LlmGuardConfig(enabled=True, input_scanners=[], output_scanners=items)
    scanners = build_output_scanner_list(cfg, vault=Vault())
    # Use prompt+output with no URLs to avoid network calls in URL scanners.
    sanitized, results_valid, results_score = scan_output(
        scanners,
        "Tell me something nice.",
        "Have a great day.",
        fail_fast=False,
    )
    assert isinstance(sanitized, str)
    assert isinstance(results_valid, dict)
    assert isinstance(results_score, dict)


def test_use_onnx_missing_optimum_falls_back() -> None:
    # If optimum isn't installed, use_onnx=True should not crash scanner instantiation.
    cfg = LlmGuardConfig(
        enabled=True,
        input_scanners=[
            LlmGuardScannerItem(name="PromptInjection", enabled=True, params={"use_onnx": True, "threshold": 0.5}),
        ],
        output_scanners=[],
    )
    scanners = build_input_scanner_list(cfg, vault=Vault())
    sanitized, results_valid, _ = scan_prompt(scanners, "hello", fail_fast=True)
    assert isinstance(sanitized, str)
    assert results_valid.get("PromptInjection") in {True, False}

