"""Profile schema: LLM Guard automation defaults."""

from schemas.profile import ProfileConfig


def test_llm_guard_enabled_with_empty_scanner_lists_gets_safe_defaults() -> None:
    raw = {
        "llm_guard": {
            "enabled": True,
            "run_on_input": True,
            "run_on_output": True,
            "input_scanners": [],
            "output_scanners": [],
        }
    }
    cfg = ProfileConfig.model_validate(raw)
    assert cfg.llm_guard.enabled is True
    in_names = [s.name for s in cfg.llm_guard.input_scanners if s.enabled]
    assert "InvisibleText" in in_names
    assert "TokenLimit" in in_names
    out_names = [s.name for s in cfg.llm_guard.output_scanners if s.enabled]
    assert "BanSubstrings" in out_names


def test_llm_guard_disabled_unchanged() -> None:
    cfg = ProfileConfig.model_validate({"llm_guard": {"enabled": False, "input_scanners": [], "output_scanners": []}})
    assert cfg.llm_guard.input_scanners == []
