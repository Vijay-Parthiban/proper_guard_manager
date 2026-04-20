from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field


class EvaluateRunRequest(BaseModel):
    profile_id: UUID
    stage: str
    dataset_split: str = "test"
    """Hugging Face dataset id (default: budecosystem/guardrail-training-data)."""
    dataset_name: str = "budecosystem/guardrail-training-data"
    category_filters: list[str] | None = None
    max_samples: int = Field(default=10, ge=1, le=10000)
    """Validate-route keys to evaluate for this stage. Omit or null to run all routes for the stage."""
    routes: list[str] | None = None


class EvaluateJobStatus(BaseModel):
    job_id: UUID
    status: str
    error_message: str | None = None


class MetricsBlock(BaseModel):
    accuracy: float | None = None
    precision: float | None = None
    recall: float | None = None
    f1: float | None = None
    false_positive_rate: float | None = None
    false_negative_rate: float | None = None


class EvaluationReportRead(BaseModel):
    profile_id: UUID
    stage: str
    profile_version: int
    dataset_split: str
    dataset_name: str = "budecosystem/guardrail-training-data"
    metrics: dict[str, Any]
    per_category: dict[str, Any] | None = None
    """Per validate-route metrics (input vs output job stage). Keys: route name → metrics + latency + confusion_matrix."""
    per_endpoint: dict[str, Any] | None = None
    latency_ms: dict[str, float] | None = None
    confusion_matrix: dict[str, Any] | None = None
    created_at: datetime


class EvaluateCompareQuery(BaseModel):
    profile_ids: list[UUID]
    stage: str
