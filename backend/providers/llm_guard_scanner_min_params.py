"""Minimal constructor params for each LLM Guard scanner (smoke / catalog / reports)."""


def minimal_scanner_params(scanner_name: str, *, stage: str) -> dict:
    if stage == "input":
        if scanner_name == "BanSubstrings":
            return {"substrings": ["example"], "match_type": "str"}
        if scanner_name == "BanTopics":
            return {"topics": ["politics"], "threshold": 0.6}
        if scanner_name == "BanCompetitors":
            return {"competitors": ["acme"], "threshold": 0.5, "redact": True}
        if scanner_name == "Code":
            return {"languages": ["Python"], "is_blocked": True}
        if scanner_name == "Language":
            return {"valid_languages": ["en"], "threshold": 0.6, "match_type": "full"}
        if scanner_name == "Regex":
            return {
                "patterns": [r"(?i)password\\s*="],
                "is_blocked": True,
                "match_type": "search",
                "redact": True,
            }
        if scanner_name == "TokenLimit":
            return {"limit": 4096, "encoding_name": "cl100k_base"}
        if scanner_name in {"PromptInjection", "Toxicity"}:
            return {"threshold": 0.5, "match_type": "full", "use_onnx": False}
        if scanner_name == "Gibberish":
            # Short prompts like "hello world" can score as mildly non-clean; use a permissive threshold for smoke.
            return {"threshold": 0.99, "match_type": "full", "use_onnx": False}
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
            return {
                "patterns": [r"(?i)password\\s*="],
                "is_blocked": True,
                "match_type": "search",
                "redact": True,
            }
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
