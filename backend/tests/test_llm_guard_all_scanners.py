"""Smoke tests for all LLM Guard scanners we expose in profiles.

Goal: ensure every scanner can be instantiated and scanned with minimal safe configs
without optional-dependency crashes (e.g. optimum when use_onnx is enabled).
"""

from __future__ import annotations

from llm_guard import scan_output, scan_prompt
from llm_guard.vault import Vault

from providers.llm_guard_scanner_build import build_input_scanner_list, build_output_scanner_list
from schemas.profile import LlmGuardConfig, LlmGuardScannerItem


def _min_params(scanner_name: str, *, stage: str) -> dict:
    if stage == "input":
        if scanner_name == "BanSubstrings":
            return {"substrings": ["example"], "match_type": "str"}
        if scanner_name == "BanTopics":
            return {"topics": ["politics"], "threshold": 0.6}
        if scanner_name == "BanCompetitors":
            return {"competitors": ["acme"], "threshold": 0.5, "redact": True}
        if scanner_name == "Code":
            # Must match llm-guard supported language labels (case-sensitive).
            return {"languages": ["Python"], "is_blocked": True}
        if scanner_name == "Language":
            return {"valid_languages": ["en"], "threshold": 0.6, "match_type": "full"}
        if scanner_name == "Regex":
            return {"patterns": [r"(?i)password\\s*="], "is_blocked": True, "match_type": "search", "redact": True}
        if scanner_name == "TokenLimit":
            return {"limit": 4096, "encoding_name": "cl100k_base"}
        if scanner_name in {"PromptInjection", "Toxicity", "Gibberish"}:
            return {"threshold": 0.5, "match_type": "full", "use_onnx": False}
        if scanner_name == "Secrets":
            return {"redact_mode": "all"}
        if scanner_name == "Sentiment":
            return {"threshold": -0.3, "lexicon": "vader_lexicon"}
        if scanner_name == "Anonymize":
            return {"language": "en", "use_onnx": False}
        return {}

    if stage == "output":
        if scanner_name == "BanSubstrings":
            return {"substrings": ["example"], "match_type": "str", "redact": True}
        if scanner_name == "BanTopics":
            return {"topics": ["politics"], "threshold": 0.6}
        if scanner_name == "BanCompetitors":
            return {"competitors": ["acme"], "threshold": 0.5, "redact": True}
        if scanner_name == "Code":
            return {"languages": ["Python"], "is_blocked": True}
        if scanner_name == "Language":
            return {"valid_languages": ["en"], "threshold": 0.7, "match_type": "full"}
        if scanner_name == "Regex":
            return {"patterns": [r"(?i)password\\s*="], "is_blocked": True, "match_type": "search", "redact": True}
        if scanner_name in {"Toxicity", "Bias", "Gibberish", "NoRefusal"}:
            return {"threshold": 0.7, "match_type": "full", "use_onnx": False}
        if scanner_name == "LanguageSame":
            return {"threshold": 0.1, "use_onnx": False}
        if scanner_name == "ReadingTime":
            return {"max_time": 60.0, "truncate": False}
        if scanner_name == "JSON":
            return {"required_elements": 0, "repair": True}
        if scanner_name == "Relevance":
            return {"threshold": 0.0, "use_onnx": False}
        if scanner_name == "FactualConsistency":
            return {"minimum_score": 0.0, "use_onnx": False}
        if scanner_name == "Sentiment":
            return {"threshold": -0.1, "lexicon": "vader_lexicon"}
        if scanner_name == "Sensitive":
            return {"redact": False, "threshold": 0.5, "use_onnx": False}
        if scanner_name == "URLReachability":
            return {"timeout": 1}
        if scanner_name == "Deanonymize":
            return {"matching_strategy": "exact"}
        return {}

    raise ValueError(f"Unknown stage {stage}")


def test_all_input_scanners_instantiate_and_scan() -> None:
    import llm_guard.input_scanners as ins

    names = [n for n in ins.__all__ if n != "get_scanner_by_name"]
    items = [
        LlmGuardScannerItem(name=n, enabled=True, params=_min_params(n, stage="input"))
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
        LlmGuardScannerItem(name=n, enabled=True, params=_min_params(n, stage="output"))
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

