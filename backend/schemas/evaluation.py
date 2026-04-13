from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field


class EvaluateRunRequest(BaseModel):
    profile_id: UUID
    stage: str
    dataset_split: str = "test"
    category_filters: list[str] | None = None
    max_samples: int | None = Field(default=None, ge=1, le=10000)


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
    metrics: dict[str, Any]
    per_category: dict[str, Any] | None = None
    latency_ms: dict[str, float] | None = None
    confusion_matrix: dict[str, Any] | None = None
    created_at: datetime


class EvaluateCompareQuery(BaseModel):
    profile_ids: list[UUID]
    stage: str
