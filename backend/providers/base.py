from dataclasses import dataclass, field
from typing import Any

from schemas.profile import ProfileConfig
from schemas.validation import ExecutionCheck, ValidationScores, ViolationItem


@dataclass
class StageContext:
    profile_config: ProfileConfig
    judge_model: str | None
    main_model: str | None
    llm_guard_model: str | None
    extra: dict[str, Any] = field(default_factory=dict)


@dataclass
class StageResult:
    allowed: bool
    action: str
    sanitized_text: str | None
    violations: list[ViolationItem]
    scores: ValidationScores
    short_circuit: bool = False
    execution_trace: list[ExecutionCheck] = field(default_factory=list)
