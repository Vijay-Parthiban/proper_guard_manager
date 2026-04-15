from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class LlmGuardScannerItem(BaseModel):
    """One LLM Guard scanner with JSON-serializable kwargs matching the library constructors."""

    name: str
    enabled: bool = True
    params: dict[str, Any] = Field(default_factory=dict)


class ModelSelection(BaseModel):
    main_model_id: str | None = None
    judge_model_id: str | None = None
    llm_guard_model_id: str | None = Field(
        default=None,
        description="Optional LiteLLM model id reserved for future LLM-backed scanners; preset scanners use local models.",
    )

    @model_validator(mode="before")
    @classmethod
    def _migrate_llama_model_field(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        d = dict(data)
        if "llama_guard_model_id" in d:
            if d.get("llm_guard_model_id") is None:
                d["llm_guard_model_id"] = d.pop("llama_guard_model_id", None)
            else:
                d.pop("llama_guard_model_id", None)
        return d


class GuardrailsValidatorItem(BaseModel):
    name: str
    enabled: bool = False
    params: dict[str, Any] = Field(default_factory=dict)
    on_fail: str = "block"


class GuardrailsAIConfig(BaseModel):
    enabled: bool = False
    validators: list[GuardrailsValidatorItem] = Field(default_factory=list)


class LlmGuardConfig(BaseModel):
    """Protect AI LLM Guard scanners (local HF classifiers, rules, etc.).

    Install: `llm-guard` (see backend/requirements.txt). Scanners run in-process unless you configure
    components that perform HTTP (e.g. URL reachability).

    Legacy fields (`token_limit`, `injection_threshold`, …) remain for backwards compatibility and seed defaults
    when `input_scanners` / `output_scanners` are omitted from stored JSON.
    """

    enabled: bool = False
    run_on_input: bool = True
    run_on_output: bool = True
    fail_fast: bool = True
    token_limit: int = Field(4096, ge=64, le=200_000)
    injection_threshold: float = Field(0.92, ge=0.0, le=1.0)
    toxicity_input_threshold: float = Field(0.5, ge=0.0, le=1.0)
    toxicity_output_threshold: float = Field(0.7, ge=0.0, le=1.0)
    input_scanners: list[LlmGuardScannerItem] = Field(default_factory=list)
    output_scanners: list[LlmGuardScannerItem] = Field(default_factory=list)
    output_include_sources_in_prompt: bool = Field(
        default=False,
        description="When true, output-stage scanners that use the user prompt (e.g. Relevance, FactualConsistency) "
        "receive user_query plus retrieved context.",
    )

    @model_validator(mode="before")
    @classmethod
    def _default_scanner_lists_from_legacy(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        out = dict(data)
        if "input_scanners" not in out:
            inj = float(out.get("injection_threshold", 0.92))
            tox_in = float(out.get("toxicity_input_threshold", 0.5))
            limit = int(out.get("token_limit", 4096))
            out["input_scanners"] = [
                {"name": "PromptInjection", "enabled": True, "params": {"threshold": inj}},
                {"name": "Toxicity", "enabled": True, "params": {"threshold": tox_in}},
                {"name": "TokenLimit", "enabled": True, "params": {"limit": limit}},
            ]
        if "output_scanners" not in out:
            tox_out = float(out.get("toxicity_output_threshold", 0.7))
            out["output_scanners"] = [
                {"name": "Toxicity", "enabled": True, "params": {"threshold": tox_out}},
            ]
        return out


def _migrate_llama_guard_dict(lg: dict[str, Any]) -> dict[str, Any]:
    """Map legacy llama_guard JSON to LlmGuardConfig fields (categories were never wired to LG3)."""
    return {
        "enabled": bool(lg.get("enabled", False)),
        "run_on_input": bool(lg.get("run_on_input", True)),
        "run_on_output": bool(lg.get("run_on_output", True)),
        "fail_fast": True,
        "token_limit": 4096,
        "injection_threshold": 0.92,
        "toxicity_input_threshold": 0.5,
        "toxicity_output_threshold": 0.7,
    }


class ProfileConfig(BaseModel):
    # Accept existing stored profile JSON that may contain removed keys (e.g. "nemo").
    model_config = ConfigDict(extra="ignore")

    default_on_fail: str = "block"
    short_circuit: bool = True
    collect_all_violations: bool = False
    models: ModelSelection = Field(default_factory=ModelSelection)
    guardrails_ai: GuardrailsAIConfig = Field(default_factory=GuardrailsAIConfig)
    llm_guard: LlmGuardConfig = Field(default_factory=LlmGuardConfig)

    @model_validator(mode="before")
    @classmethod
    def _migrate_legacy_llama(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        out = {k: v for k, v in data.items() if k != "llama_guard"}
        if "llm_guard" not in out and "llama_guard" in data:
            lg = data["llama_guard"]
            if isinstance(lg, dict):
                out["llm_guard"] = _migrate_llama_guard_dict(lg)
            else:
                out["llm_guard"] = {}
        return out


class ProfileDelete(BaseModel):
    """Delete by id in the body — works when DELETE and /{id}/delete are blocked (405/404)."""

    profile_id: UUID


class ProfileCreate(BaseModel):
    name: str
    description: str | None = None
    domain_label: str | None = None
    config: ProfileConfig = Field(default_factory=ProfileConfig)


class ProfileUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    domain_label: str | None = None
    config: ProfileConfig | None = None


class ProfileRead(BaseModel):
    id: UUID
    name: str
    description: str | None
    domain_label: str | None
    status: str
    version: int
    config: ProfileConfig
    endpoint_token: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProfileSummary(BaseModel):
    id: UUID
    name: str
    status: str
    version: int
    updated_at: datetime


class ProfileVersionRead(BaseModel):
    version: int
    config: ProfileConfig
    created_at: datetime
