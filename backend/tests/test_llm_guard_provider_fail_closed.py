from __future__ import annotations

import pytest

from providers.base import StageContext
from providers.llm_guard_provider import LlmGuardProvider
from schemas.profile import LlmGuardConfig, LlmGuardScannerItem, ProfileConfig


@pytest.mark.asyncio
async def test_llm_guard_unknown_scanner_propagates() -> None:
    """Upstream style: invalid scanner name fails at construction (ValueError), not a synthetic StageResult."""
    cfg = ProfileConfig(
        llm_guard=LlmGuardConfig(
            enabled=True,
            run_on_input=True,
            run_on_output=False,
            input_scanners=[LlmGuardScannerItem(name="DefinitelyNotAScanner", enabled=True, params={})],
            output_scanners=[],
        )
    )
    ctx = StageContext(profile_config=cfg, judge_model=None, main_model=None, llm_guard_model=None)
    provider = LlmGuardProvider(client=None)  # client unused by scanner stage

    with pytest.raises(ValueError, match="Unknown input scanner"):
        await provider.check_text(ctx, "hello", "input")
