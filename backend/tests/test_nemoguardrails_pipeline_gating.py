"""Unit tests for NeMo SDK gating helpers (no LiteLLM / LLMRails I/O)."""

from __future__ import annotations

from unittest.mock import MagicMock

import pytest

from core.pipeline import (
    _skip_gr_input,
    _skip_gr_output,
    _skip_llm_guard_input,
    _skip_llm_guard_output,
    _use_nemo_sdk,
)
from schemas.profile import NeMoConfig, ProfileConfig


def _cfg(**nemo_kw) -> ProfileConfig:
    nemo = NeMoConfig(enabled=True, **nemo_kw)
    return ProfileConfig(nemo=nemo)


def test_use_nemo_sdk_requires_enabled_and_package(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("core.pipeline.is_nemoguardrails_available", lambda: True)
    assert _use_nemo_sdk(_cfg()) is True
    assert _use_nemo_sdk(ProfileConfig(nemo=NeMoConfig(enabled=False))) is False

    monkeypatch.setattr("core.pipeline.is_nemoguardrails_available", lambda: False)
    assert _use_nemo_sdk(_cfg()) is False


def test_skip_gr_when_sdk_and_guardrails_enabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("core.pipeline.is_nemoguardrails_available", lambda: True)
    base = _cfg()
    off = base.model_copy(
        update={"guardrails_ai": base.guardrails_ai.model_copy(update={"enabled": False})}
    )
    assert _skip_gr_input(off) is False
    assert _skip_gr_output(off) is False

    on = base.model_copy(
        update={"guardrails_ai": base.guardrails_ai.model_copy(update={"enabled": True})}
    )
    assert _skip_gr_input(on) is True
    assert _skip_gr_output(on) is True


def test_skip_llm_guard_when_sdk_and_llm_guard_enabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("core.pipeline.is_nemoguardrails_available", lambda: True)
    base = _cfg()
    base_lg_off = base.model_copy(
        update={
            "llm_guard": base.llm_guard.model_copy(
                update={"enabled": False, "run_on_input": True, "run_on_output": True}
            )
        }
    )
    assert _skip_llm_guard_input(base_lg_off) is False
    assert _skip_llm_guard_output(base_lg_off) is False

    lg = base.model_copy(
        update={
            "llm_guard": base.llm_guard.model_copy(
                update={"enabled": True, "run_on_input": True, "run_on_output": True}
            )
        }
    )
    assert _skip_llm_guard_input(lg) is True
    assert _skip_llm_guard_output(lg) is True

    no_input = base.model_copy(
        update={
            "llm_guard": base.llm_guard.model_copy(
                update={"enabled": True, "run_on_input": False, "run_on_output": True}
            )
        }
    )
    assert _skip_llm_guard_input(no_input) is False
    assert _skip_llm_guard_output(no_input) is True


def test_validation_pipeline_instantiation(monkeypatch: pytest.MonkeyPatch) -> None:
    from core.pipeline import ValidationPipeline

    monkeypatch.setattr("core.pipeline.is_nemoguardrails_available", lambda: False)
    pipe = ValidationPipeline(MagicMock())
    assert pipe._nemo_sdk is None
