"""Canonical LLM Guard scanner names for the packaged library version.

Keep in sync with ``llm_guard.input_scanners.__all__`` / ``output_scanners.__all__`` (excluding
``get_scanner_by_name``). Reference:
https://github.com/protectai/llm-guard — docs: https://protectai.github.io/llm-guard/

Target: **llm-guard** ``>=0.3.14`` (same set through **0.3.16** on PyPI). When upgrading
``llm-guard``, run ``pytest backend/tests/test_llm_guard_registry_parity.py`` and update
``frontend/src/llm-guard-registry.ts`` if new scanners appear.
"""

from __future__ import annotations

# Prompt / input scanners (scan_prompt)
LLM_GUARD_INPUT_SCANNER_NAMES: frozenset[str] = frozenset(
    {
        "Anonymize",
        "BanCode",
        "BanCompetitors",
        "BanSubstrings",
        "BanTopics",
        "Code",
        "Gibberish",
        "InvisibleText",
        "Language",
        "PromptInjection",
        "Regex",
        "Secrets",
        "Sentiment",
        "TokenLimit",
        "Toxicity",
    }
)

# Output scanners (scan_output)
LLM_GUARD_OUTPUT_SCANNER_NAMES: frozenset[str] = frozenset(
    {
        "BanCode",
        "BanCompetitors",
        "BanSubstrings",
        "BanTopics",
        "Bias",
        "Code",
        "Deanonymize",
        "FactualConsistency",
        "Gibberish",
        "JSON",
        "Language",
        "LanguageSame",
        "MaliciousURLs",
        "NoRefusal",
        "NoRefusalLight",
        "ReadingTime",
        "Regex",
        "Relevance",
        "Sensitive",
        "Sentiment",
        "Toxicity",
        "URLReachability",
    }
)
