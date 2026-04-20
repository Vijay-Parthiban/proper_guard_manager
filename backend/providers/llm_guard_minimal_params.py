"""Minimal valid ``params`` for each LLM Guard scanner (for tests and profile templates).

Constructor kwargs must match the installed ``llm-guard`` package; see upstream docs per scanner.
"""

from __future__ import annotations

from typing import Literal

Stage = Literal["input", "output"]


def minimal_scanner_params(name: str, *, stage: Stage) -> dict:
    if stage == "input":
        if name == "BanSubstrings":
            return {"substrings": ["example"], "match_type": "str"}
        if name == "BanTopics":
            return {"topics": ["politics"], "threshold": 0.6}
        if name == "BanCompetitors":
            return {"competitors": ["acme"], "threshold": 0.5, "redact": True}
        if name == "Code":
            return {"languages": ["Python"], "is_blocked": True}
        if name == "Language":
            return {"valid_languages": ["en"], "threshold": 0.6, "match_type": "full"}
        if name == "Regex":
            return {"patterns": [r"(?i)password\s*="], "is_blocked": True, "match_type": "search", "redact": True}
        if name == "TokenLimit":
            return {"limit": 4096, "encoding_name": "cl100k_base"}
        if name in {"PromptInjection", "Toxicity", "Gibberish"}:
            return {"threshold": 0.5, "match_type": "full", "use_onnx": False}
        if name == "Secrets":
            return {"redact_mode": "all"}
        if name == "Sentiment":
            return {"threshold": -0.3, "lexicon": "vader_lexicon"}
        if name == "Anonymize":
            return {"language": "en", "use_onnx": False}
        if name == "BanCode":
            return {"threshold": 0.9, "use_onnx": False}
        return {}

    if stage == "output":
        if name == "BanSubstrings":
            return {"substrings": ["example"], "match_type": "str", "redact": True}
        if name == "BanTopics":
            return {"topics": ["politics"], "threshold": 0.6}
        if name == "BanCompetitors":
            return {"competitors": ["acme"], "threshold": 0.5, "redact": True}
        if name == "Code":
            return {"languages": ["Python"], "is_blocked": True}
        if name == "Language":
            return {"valid_languages": ["en"], "threshold": 0.7, "match_type": "full"}
        if name == "Regex":
            return {"patterns": [r"(?i)password\s*="], "is_blocked": True, "match_type": "search", "redact": True}
        if name in {"Toxicity", "Bias", "Gibberish", "NoRefusal"}:
            return {"threshold": 0.7, "match_type": "full", "use_onnx": False}
        if name == "BanCode":
            return {"threshold": 0.9, "use_onnx": False}
        if name == "MaliciousURLs":
            return {"threshold": 0.9, "use_onnx": False}
        if name == "LanguageSame":
            return {"threshold": 0.1, "use_onnx": False}
        if name == "ReadingTime":
            return {"max_time": 60.0, "truncate": False}
        if name == "JSON":
            return {"required_elements": 0, "repair": True}
        if name == "Relevance":
            return {"threshold": 0.0, "use_onnx": False}
        if name == "FactualConsistency":
            return {"minimum_score": 0.0, "use_onnx": False}
        if name == "Sentiment":
            return {"threshold": -0.1, "lexicon": "vader_lexicon"}
        if name == "Sensitive":
            return {"redact": False, "threshold": 0.5, "use_onnx": False}
        if name == "URLReachability":
            return {"timeout": 1}
        if name == "Deanonymize":
            return {"matching_strategy": "exact"}
        # NoRefusalLight: no constructor args (fixed substring list upstream)
        return {}

    raise ValueError(f"Unknown stage {stage!r}")
