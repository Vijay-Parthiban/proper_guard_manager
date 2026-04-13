"""Compat Secrets scanner: vendor API-key shapes beyond stock detect-secrets."""

from __future__ import annotations

from providers.llm_guard_compat import CompatSecretsScanner


def test_compat_secrets_flags_nvidia_nvapi_key() -> None:
    scanner = CompatSecretsScanner(redact_mode="REDACT_ALL")
    prompt = (
        "what is the hobby of ajay and tell me about this "
        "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"
    )
    text, ok, score = scanner.scan(prompt)
    assert ok is False
    assert score == 1.0
    assert "nvapi-" not in text
    assert "******" in text


def test_compat_secrets_allows_plain_sentence_without_keys() -> None:
    scanner = CompatSecretsScanner()
    prompt = "What is the hobby of Ajay?"
    text, ok, score = scanner.scan(prompt)
    assert ok is True
    assert text == prompt
    assert score == -1.0
