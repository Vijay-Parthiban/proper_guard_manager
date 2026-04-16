from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field, model_validator


class ExecutionCheck(BaseModel):
    """One row in the validation pipeline for clearer API responses."""

    layer: str
    """e.g. guardrails_ai, llm_guard"""

    step: str
    """Validator or rail name."""

    outcome: str
    """passed | blocked | skipped"""

    detail: str | None = None


class ViolationItem(BaseModel):
    source: str
    validator: str
    category: str | None = None
    score: float = 0.0
    detail: str = ""


class ValidationScores(BaseModel):
    toxicity: float | None = None
    injection: float | None = None
    grounding: float | None = None
    relevance: float | None = None
    pii_detected: float | None = None
    llm_guard_safe: float | None = None

    @model_validator(mode="before")
    @classmethod
    def _legacy_llama_score_field(cls, data: Any) -> Any:
        if isinstance(data, dict) and "llama_guard_safe" in data and "llm_guard_safe" not in data:
            d = dict(data)
            d["llm_guard_safe"] = d.pop("llama_guard_safe", None)
            return d
        return data


class ValidationResponse(BaseModel):
    allowed: bool
    action: str
    sanitized_text: str | None = None
    violations: list[ViolationItem] = Field(default_factory=list)
    scores: ValidationScores = Field(default_factory=ValidationScores)
    profile_id: UUID
    profile_version: int
    stage: str
    trace_id: str
    latency_ms: float
    result_summary: str = ""
    """Human-readable outcome for this stage."""

    execution_trace: list[ExecutionCheck] = Field(default_factory=list)
    """Ordered checks that ran (or were skipped) for this request."""


class InputValidateRequest(BaseModel):
    profile_id: UUID
    text: str


class ChunkItem(BaseModel):
    text: str
    metadata: dict[str, Any] = Field(default_factory=dict)


class RetrievalValidateRequest(BaseModel):
    profile_id: UUID
    chunks: list[ChunkItem]


class ContextValidateRequest(BaseModel):
    profile_id: UUID
    context_text: str


class OutputValidateRequest(BaseModel):
    profile_id: UUID
    user_query: str
    retrieved_context: str
    llm_response: str


class FullValidateRequest(BaseModel):
    profile_id: UUID
    user_query: str
    chunks: list[ChunkItem] = Field(default_factory=list)
    context_text: str = ""
    llm_response: str = ""


class DocumentIngestValidateRequest(BaseModel):
    """Validate raw document bytes (base64) for format policy before indexing or parsing."""

    profile_id: UUID
    filename: str = Field(..., description="Original filename (used for extension checks).")
    mime_type: str | None = Field(None, description="Declared MIME type from client or storage.")
    content_base64: str = Field(..., description="Base64-encoded file bytes (standard alphabet).")


class RetrievalChunkResult(BaseModel):
    index: int
    allowed: bool
    violations: list[ViolationItem] = Field(default_factory=list)


class RetrievalValidationResponse(BaseModel):
    allowed: bool
    action: str
    chunks: list[RetrievalChunkResult]
    violations: list[ViolationItem] = Field(default_factory=list)
    scores: ValidationScores = Field(default_factory=ValidationScores)
    profile_id: UUID
    profile_version: int
    stage: str
    trace_id: str
    latency_ms: float
    result_summary: str = ""
    execution_trace: list[ExecutionCheck] = Field(default_factory=list)


class FullStageResult(BaseModel):
    stage: str
    result: ValidationResponse | RetrievalValidationResponse | None = None


class FullValidationResponse(BaseModel):
    allowed: bool
    action: str
    sanitized_text: str | None = None
    stages: list[FullStageResult]
    profile_id: UUID
    profile_version: int
    trace_id: str
    latency_ms: float
