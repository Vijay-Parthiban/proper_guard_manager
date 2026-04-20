from datetime import datetime
from typing import Any, Self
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

    Legacy fields (`token_limit`, `injection_threshold`, …) remain for the UI quick-threshold controls when scanners
    are added; scanner lists default to empty when omitted from stored JSON.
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
    def _ensure_scanner_list_keys(cls, data: Any) -> Any:
        """Treat missing keys as empty lists (no implicit default scanners)."""
        if not isinstance(data, dict):
            return data
        out = dict(data)
        if "input_scanners" not in out:
            out["input_scanners"] = []
        if "output_scanners" not in out:
            out["output_scanners"] = []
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


class EndpointFrameworkSelection(BaseModel):
    """Per HTTP validation route: which validators/scanners run.

    **Embedded lists** (``guardrails_*_validators``, ``llm_guard_*_items``):
    When set (including an empty list), that route uses **only** these rows — no sharing with other routes.

    **Legacy name lists** (``guardrails_input_stages``, etc.):
    When the corresponding embedded list is omitted (``None``), ``None`` means all enabled from the profile library,
    and ``[]`` means run none. Ignored once the embedded list for that layer is set.
    """

    enabled: bool = True
    """When False, the validate route returns 403 for this profile."""

    guardrails_input_stages: list[str] | None = None
    """Guardrails validators for input-like text: /validate/input, chunk text in /validate/retrieval, /validate/context."""

    guardrails_output_stage: list[str] | None = None
    """Guardrails validators for /validate/output (model reply)."""

    llm_guard_input_scanners: list[str] | None = None
    """LLM Guard input scanners (also used on context text when that stage uses input scanners)."""

    llm_guard_output_scanners: list[str] | None = None
    """LLM Guard output scanners for /validate/output."""

    guardrails_input_validators: list[GuardrailsValidatorItem] | None = None
    """When set, input-stage Guardrails validators for this route only (full rows, not names)."""

    guardrails_output_validators: list[GuardrailsValidatorItem] | None = None
    """When set, output-stage Guardrails validators for this route only."""

    llm_guard_input_items: list[LlmGuardScannerItem] | None = None
    """When set, LLM Guard input scanners for this route only."""

    llm_guard_output_items: list[LlmGuardScannerItem] | None = None
    """When set, LLM Guard output scanners for this route only."""

    models: ModelSelection | None = None
    """When set, overrides LiteLLM model ids for this route only."""


class EndpointFrameworkConfig(BaseModel):
    """Maps each public validate route to optional subsets of the profile frameworks."""

    input: EndpointFrameworkSelection = Field(default_factory=EndpointFrameworkSelection)
    retrieval: EndpointFrameworkSelection = Field(default_factory=EndpointFrameworkSelection)
    context: EndpointFrameworkSelection = Field(default_factory=EndpointFrameworkSelection)
    output: EndpointFrameworkSelection = Field(default_factory=EndpointFrameworkSelection)
    full: EndpointFrameworkSelection = Field(
        default_factory=EndpointFrameworkSelection,
        description="Used for each stage inside POST /validate/full (input, retrieval, context, output sub-steps).",
    )
    document_ingestion: EndpointFrameworkSelection = Field(
        default_factory=EndpointFrameworkSelection,
        description="POST /validate/document-ingestion — DocumentFormat rules on raw bytes (base64).",
    )
    ingestion_chunk: EndpointFrameworkSelection = Field(
        default_factory=EndpointFrameworkSelection,
        description="POST /validate/ingestion-chunk — same as retrieval: per-chunk Guardrails + LLM Guard input scanners.",
    )


class ProfileConfig(BaseModel):
    # Accept existing stored profile JSON that may contain removed keys (e.g. "nemo").
    model_config = ConfigDict(extra="ignore")

    default_on_fail: str = "block"
    short_circuit: bool = True
    collect_all_violations: bool = False
    models: ModelSelection = Field(default_factory=ModelSelection)
    guardrails_ai: GuardrailsAIConfig = Field(default_factory=GuardrailsAIConfig)
    llm_guard: LlmGuardConfig = Field(default_factory=LlmGuardConfig)
    endpoint_framework: EndpointFrameworkConfig = Field(
        default_factory=EndpointFrameworkConfig,
        description="Optional per-route subsets; omitted/null lists mean 'all enabled in profile'.",
    )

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

    @model_validator(mode="after")
    def _llm_guard_default_scanners_when_enabled_but_empty(self) -> Self:
        """Older profiles set ``llm_guard.enabled`` with no scanner rows, which skips all checks and breaks automation.

        Fill with lightweight scanners (InvisibleText + TokenLimit on input; BanSubstrings with an empty list on output —
        InvisibleText exists only under input scanners in llm-guard).
        """
        lg = self.llm_guard
        if not lg.enabled:
            return self
        if any(s.enabled for s in lg.input_scanners) or any(s.enabled for s in lg.output_scanners):
            return self
        lim = max(64, min(int(lg.token_limit), 200_000))
        new_lg = lg.model_copy(
            update={
                "input_scanners": [
                    LlmGuardScannerItem(name="InvisibleText", enabled=True, params={}),
                    LlmGuardScannerItem(
                        name="TokenLimit",
                        enabled=True,
                        params={"limit": lim, "encoding_name": "cl100k_base"},
                    ),
                ],
                "output_scanners": [
                    LlmGuardScannerItem(name="BanSubstrings", enabled=True, params={"substrings": []}),
                ],
            },
        )
        return self.model_copy(update={"llm_guard": new_lg})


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
