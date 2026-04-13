from typing import Any

from schemas.profile import ProfileConfig


def parse_profile_config(raw: dict[str, Any]) -> ProfileConfig:
    return ProfileConfig.model_validate(raw)


def ensure_models(cfg: ProfileConfig) -> tuple[str | None, str | None, str | None]:
    m = cfg.models
    return m.main_model_id, m.judge_model_id, m.llm_guard_model_id
