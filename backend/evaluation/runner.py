import time
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from sqlalchemy import select

from config import get_settings
from core.pipeline import ValidationPipeline
from database import async_session_factory
from evaluation.dataset_loader import load_guardrail_split, row_text_and_label
from evaluation.endpoint_dispatch import INPUT_EVAL_ROUTE_KEYS, OUTPUT_EVAL_ROUTE_KEYS, validate_sample_for_route
from evaluation.metrics import compute_binary_metrics, confusion_matrix_counts, latency_percentiles
from models.evaluation import EvaluationJob, EvaluationReport
from models.profile import Profile
from services.litellm_service import LiteLLMClient


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def run_evaluation_job(job_id: UUID) -> None:
    client = LiteLLMClient()
    settings = get_settings()

    async with async_session_factory() as session:
        r = await session.execute(select(EvaluationJob).where(EvaluationJob.id == job_id))
        job = r.scalar_one_or_none()
        if not job:
            return
        r2 = await session.execute(select(Profile).where(Profile.id == job.profile_id))
        profile = r2.scalar_one()

        try:
            ds = load_guardrail_split(
                job.dataset_split,
                max_samples=job.max_samples,
                dataset_name=job.dataset_name,
                token=settings.huggingface_token,
            )
        except Exception as e:
            job.status = "failed"
            job.error_message = str(e)
            job.updated_at = _now()
            await session.commit()
            return

        job.status = "running"
        job.updated_at = _now()
        await session.commit()

    async with async_session_factory() as session:
        r = await session.execute(select(EvaluationJob).where(EvaluationJob.id == job_id))
        job = r.scalar_one()
        r2 = await session.execute(select(Profile).where(Profile.id == job.profile_id))
        profile = r2.scalar_one()

        pipeline = ValidationPipeline(client)
        rows_data = [dict(r) for r in ds]
        if job.evaluation_routes:
            routes = tuple(job.evaluation_routes)
        else:
            routes = INPUT_EVAL_ROUTE_KEYS if job.stage == "input" else OUTPUT_EVAL_ROUTE_KEYS
        per_endpoint: dict[str, Any] = {}
        t0 = time.monotonic()

        try:
            for route_key in routes:
                y_true: list[bool] = []
                y_pred: list[bool] = []
                latencies: list[float] = []

                for d in rows_data:
                    text, is_safe = row_text_and_label(d)
                    allowed, latency_ms = await validate_sample_for_route(
                        pipeline,
                        profile,
                        text,
                        route_key,
                        job_stage=job.stage,
                    )
                    y_true.append(is_safe)
                    y_pred.append(allowed)
                    latencies.append(latency_ms)

                m = compute_binary_metrics(y_true, y_pred)
                per_endpoint[route_key] = {
                    "metrics": {
                        "accuracy": m.accuracy,
                        "precision": m.precision,
                        "recall": m.recall,
                        "f1": m.f1,
                        "false_positive_rate": m.false_positive_rate,
                        "false_negative_rate": m.false_negative_rate,
                    },
                    "confusion_matrix": confusion_matrix_counts(y_true, y_pred),
                    "latency_ms": latency_percentiles(latencies),
                }

            wall_ms = (time.monotonic() - t0) * 1000.0
            total_calls = len(rows_data) * len(routes)
            eval_meta = {
                "row_count": len(rows_data),
                "route_count": len(routes),
                "routes": list(routes),
                "total_pipeline_calls": total_calls,
                "wall_clock_ms": round(wall_ms, 1),
                "note": (
                    "Each pipeline call runs the full validation stack for one selected validate route; "
                    "total work = rows × selected routes."
                ),
            }

            primary_route = "input" if job.stage == "input" else "output"
            primary = per_endpoint.get(primary_route)
            if primary is None and per_endpoint:
                primary = next(iter(per_endpoint.values()))
            if primary is None:
                primary = {}
            pm = primary.get("metrics", {}) if isinstance(primary, dict) else {}

            report = EvaluationReport(
                profile_id=profile.id,
                job_id=job.id,
                stage=job.stage,
                profile_version=profile.version,
                dataset_split=job.dataset_split,
                dataset_name=job.dataset_name,
                metrics=pm,
                per_category={"eval_run": eval_meta},
                per_endpoint=per_endpoint,
                latency_ms=primary.get("latency_ms") if isinstance(primary, dict) else None,
                confusion_matrix=primary.get("confusion_matrix") if isinstance(primary, dict) else None,
                created_at=_now(),
            )
            session.add(report)
            job.status = "completed"
            job.updated_at = _now()
            await session.commit()
        except Exception as e:
            job.status = "failed"
            job.error_message = str(e)
            job.updated_at = _now()
            await session.commit()
