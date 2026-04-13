"""Integration checks for a real stored profile (NeMo Guardrails + Colang).

These tests are skipped unless you set ``NEMO_INTEGRATION_PROFILE_NAME`` to your profile
name (exact match first, then case-insensitive).

Usage (PowerShell), pointing at the DB that contains your profile::

    $env:NEMO_INTEGRATION_PROFILE_NAME = "nemo only"
    $env:NEMO_INTEGRATION_DATABASE_URL = "sqlite+aiosqlite:///C:/path/to/your.sqlite3"
    cd backend
    python -m pytest tests/test_nemo_profile_integration.py -v

If ``NEMO_INTEGRATION_DATABASE_URL`` is omitted, ``DATABASE_URL`` is used (set it before
starting pytest if you share one DB for dev and tests).

LiteLLM HTTP calls are mocked so no proxy is required; this still exercises
the composed NeMo path (same Python pipelines as ``actions.py``; no LLMRails round-trip).
"""

from __future__ import annotations

import os
from unittest.mock import AsyncMock, MagicMock

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from core.pipeline import ValidationPipeline, _use_nemo_sdk
from core.profile_compiler import parse_profile_config
from models.profile import Profile
from schemas.profile import ProfileConfig
from services.litellm_service import LiteLLMClient
from services.nemoguardrails_runtime import is_nemoguardrails_available


async def _load_profile_by_name(session, name: str) -> Profile | None:
    r1 = await session.execute(select(Profile).where(Profile.name == name))
    p = r1.scalar_one_or_none()
    if p is not None:
        return p
    r2 = await session.execute(select(Profile).where(func.lower(Profile.name) == name.lower().strip()))
    return r2.scalar_one_or_none()


def _profile_name() -> str | None:
    raw = os.environ.get("NEMO_INTEGRATION_PROFILE_NAME", "").strip()
    return raw or None


def _db_url() -> str | None:
    url = (os.environ.get("NEMO_INTEGRATION_DATABASE_URL") or os.environ.get("DATABASE_URL") or "").strip()
    return url or None


def _mock_litellm_client() -> MagicMock:
    real = LiteLLMClient()
    client = MagicMock(spec=LiteLLMClient)
    client.chat_completion = AsyncMock(
        return_value={
            "choices": [
                {
                    "message": {
                        "content": '{"pass": true, "score": 0.0, "detail": "integration-mock"}',
                    }
                }
            ]
        }
    )
    client.extract_message_text = real.extract_message_text
    client.fetch_models_raw = AsyncMock(return_value={"data": []})
    client.list_filtered_models = AsyncMock(return_value=[])
    return client


@pytest.mark.asyncio
async def test_nemo_profile_exists_and_enables_sdk_path() -> None:
    name = _profile_name()
    if not name:
        pytest.skip("Set NEMO_INTEGRATION_PROFILE_NAME (e.g. 'nemo only')")
    if not is_nemoguardrails_available():
        pytest.skip("nemoguardrails is not installed; install backend/requirements-nemo.txt peers")

    url = _db_url()
    if not url:
        pytest.skip("Set NEMO_INTEGRATION_DATABASE_URL or DATABASE_URL to your app database")

    engine = create_async_engine(url)
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as session:
            profile = await _load_profile_by_name(session, name)
            if profile is None:
                r2 = await session.execute(select(Profile.name).order_by(Profile.name))
                names = [row[0] for row in r2.all()]
                pytest.fail(
                    f"No profile named {name!r}. Available names: {names or '(none)'} "
                    f"(check spelling and NEMO_INTEGRATION_DATABASE_URL)."
                )

            cfg = parse_profile_config(profile.config)
            assert isinstance(cfg, ProfileConfig)
            assert cfg.nemo.enabled is True, "Profile must have nemo.enabled for this check"
            assert _use_nemo_sdk(cfg) is True, (
                "Expected NeMo SDK path (nemo.enabled + nemoguardrails importable); "
                "check installation and profile JSON."
            )
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_nemo_profile_input_validation_runs_colang_and_nemo_trace() -> None:
    name = _profile_name()
    if not name:
        pytest.skip("Set NEMO_INTEGRATION_PROFILE_NAME (e.g. 'nemo only')")
    if not is_nemoguardrails_available():
        pytest.skip("nemoguardrails is not installed")

    url = _db_url()
    if not url:
        pytest.skip("Set NEMO_INTEGRATION_DATABASE_URL or DATABASE_URL")

    engine = create_async_engine(url)
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as session:
            profile = await _load_profile_by_name(session, name)
            if profile is None:
                pytest.fail(f"Profile {name!r} not found")

            client = _mock_litellm_client()
            pipeline = ValidationPipeline(client)
            response = await pipeline.validate_input(profile, "Hello, this is an integration test message.")

            assert response.profile_id == profile.id
            assert response.stage == "input"
            layers = {e.layer for e in (response.execution_trace or [])}
            assert "nemo_guardrails" in layers, (
                "Expected NeMo input rail in execution_trace (nemo_guardrails layer). "
                f"Got layers={layers!r}. If input_rail is disabled in the profile, enable it or adjust expectations."
            )
    finally:
        await engine.dispose()
