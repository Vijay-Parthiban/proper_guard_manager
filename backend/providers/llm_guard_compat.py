"""LLM Guard compatibility tweaks (behavior our product expects beyond stock scanners)."""

from __future__ import annotations

import re

from presidio_anonymizer.core.text_replace_builder import TextReplaceBuilder

from llm_guard.input_scanners.ban_competitors import BanCompetitors as LGInputBanCompetitors
from llm_guard.input_scanners.secrets import (
    REDACT_ALL,
    REDACT_HASH,
    REDACT_PARTIAL,
    Secrets,
)
from llm_guard.model import Model
from llm_guard.output_scanners.base import Scanner as OutputScanner
from llm_guard.util import get_logger

LOGGER = get_logger()


class BanCompetitorsInput(LGInputBanCompetitors):
    """Case-insensitive competitor match; keeps class name ``BanCompetitors`` for execution traces."""

    def scan(self, prompt: str) -> tuple[str, bool, float]:
        competitors_cf = {c.casefold() for c in self._competitors}
        is_detected = False
        text_replace_builder = TextReplaceBuilder(original_text=prompt)
        entities = self._ner_pipeline(prompt)
        assert isinstance(entities, list)
        entities = sorted(entities, key=lambda x: x["end"], reverse=True)

        for entity in entities:
            entity["word"] = entity["word"].strip()
            if entity["word"].casefold() not in competitors_cf:
                LOGGER.debug("Entity is not a specified competitor", entity=entity["word"])
                continue

            if entity["score"] < self._threshold:
                LOGGER.debug(
                    "Competitor detected but the score is below threshold",
                    entity=entity["word"],
                    score=entity["score"],
                )
                continue

            is_detected = True

            if self._redact:
                text_replace_builder.replace_text_get_insertion_index(
                    "[REDACTED]",
                    entity["start"],
                    entity["end"],
                )

            LOGGER.warning(
                "Competitor detected with score", entity=entity["word"], score=entity["score"]
            )

        if is_detected:
            return text_replace_builder.output_text, False, 1.0

        LOGGER.debug("None of the competitors were detected")

        return prompt, True, -1.0


BanCompetitorsInput.__name__ = "BanCompetitors"
BanCompetitorsInput.__qualname__ = "BanCompetitors"


# Vendor-specific API key shapes often missing from detect-secrets plugins (e.g. NVIDIA ``nvapi-``).
_VENDOR_SECRET_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\bnvapi-[A-Za-z0-9_-]{24,}\b"),
    re.compile(r"\bsk-proj-[A-Za-z0-9_-]{20,}\b"),
    re.compile(r"\bsk-ant-api[A-Za-z0-9_-]{10,}\b"),
    re.compile(r"\bxai-[A-Za-z0-9_-]{20,}\b"),
    re.compile(r"\bsk-[A-Za-z0-9]{48,}\b"),
)


_REDACT_MODE_ALIASES: dict[str, str] = {
    "REDACT_ALL": REDACT_ALL,
    "REDACT_PARTIAL": REDACT_PARTIAL,
    "REDACT_HASH": REDACT_HASH,
}


def _normalize_secrets_redact_mode(mode: str) -> str:
    """Map UI / doc names to llm-guard values (``all`` / ``partial`` / ``hash``)."""
    return _REDACT_MODE_ALIASES.get(mode, mode)


def _collect_vendor_secret_spans(text: str) -> list[tuple[int, int]]:
    raw: list[tuple[int, int]] = []
    for rx in _VENDOR_SECRET_PATTERNS:
        for m in rx.finditer(text):
            raw.append((m.start(), m.end()))
    if not raw:
        return []
    raw.sort(key=lambda t: (t[0], -(t[1] - t[0])))
    merged: list[tuple[int, int]] = []
    for s, e in raw:
        if any(max(s, os) < min(e, oe) for os, oe in merged):
            continue
        merged.append((s, e))
    return merged


class CompatSecretsScanner(Secrets):
    """Stock ``detect-secrets`` scan plus vendor API-key prefixes it often misses."""

    def __init__(self, *, redact_mode: str = REDACT_ALL) -> None:
        super().__init__(redact_mode=_normalize_secrets_redact_mode(redact_mode))

    def scan(self, prompt: str) -> tuple[str, bool, float]:
        text, ok, score = super().scan(prompt)
        if not ok:
            return text, ok, score

        spans = _collect_vendor_secret_spans(prompt)
        if not spans:
            return text, ok, score

        LOGGER.warning(
            "Detected vendor-shaped API key in prompt (compat heuristics)",
            span_count=len(spans),
        )
        spans.sort(key=lambda t: t[1], reverse=True)
        builder = TextReplaceBuilder(original_text=prompt)
        for start, end in spans:
            secret_value = builder.get_text_in_position(start, end)
            builder.replace_text_get_insertion_index(
                self.redact_value(secret_value, self._redact_mode),
                start,
                end,
            )
        return builder.output_text, False, 1.0


CompatSecretsScanner.__name__ = "Secrets"
CompatSecretsScanner.__qualname__ = "Secrets"


class BanCompetitorsOutput(OutputScanner):
    """Output-stage BanCompetitors with case-insensitive matching (same trace name)."""

    def __init__(
        self,
        competitors: list[str],
        *,
        threshold: float = 0.5,
        redact: bool = True,
        model: Model | None = None,
        use_onnx: bool = False,
    ) -> None:
        self._scanner = BanCompetitorsInput(
            competitors,
            threshold=threshold,
            redact=redact,
            model=model,
            use_onnx=use_onnx,
        )

    def scan(self, prompt: str, output: str) -> tuple[str, bool, float]:
        return self._scanner.scan(output)


BanCompetitorsOutput.__name__ = "BanCompetitors"
BanCompetitorsOutput.__qualname__ = "BanCompetitors"
