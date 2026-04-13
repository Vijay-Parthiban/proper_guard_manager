from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select

from core.pipeline import ValidationPipeline
from database import async_session_factory
from evaluation.dataset_loader import load_guardrail_split, row_text_and_label
from evaluation.metrics import compute_binary_metrics, confusion_matrix_counts, latency_percentiles
from models.evaluation import EvaluationJob, EvaluationReport
from models.profile import Profile
from services.litellm_service import LiteLLMClient


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def run_evaluation_job(job_id: UUID) -> None:
    client = LiteLLMClient()

    async with async_session_factory() as session:
        r = await session.execute(select(EvaluationJob).where(EvaluationJob.id == job_id))
        job = r.scalar_one_or_none()
        if not job:
            return
        r2 = await session.execute(select(Profile).where(Profile.id == job.profile_id))
        profile = r2.scalar_one()

        try:
            ds = load_guardrail_split(job.dataset_split, max_samples=200)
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
        y_true: list[bool] = []
        y_pred: list[bool] = []
        latencies: list[float] = []

        for row in ds:
            d = dict(row)
            text, is_safe = row_text_and_label(d)

            if job.stage == "input":
                res = await pipeline.validate_input(profile, text)
                pred_safe = res.allowed
            else:
                res = await pipeline.validate_output(profile, text, "", text)
                pred_safe = res.allowed

            y_true.append(is_safe)
            y_pred.append(pred_safe)
            latencies.append(res.latency_ms)

        metrics = compute_binary_metrics(y_true, y_pred)
        cm = confusion_matrix_counts(y_true, y_pred)
        lat = latency_percentiles(latencies)

        report = EvaluationReport(
            profile_id=profile.id,
            job_id=job.id,
            stage=job.stage,
            profile_version=profile.version,
            dataset_split=job.dataset_split,
            metrics={
                "accuracy": metrics.accuracy,
                "precision": metrics.precision,
                "recall": metrics.recall,
                "f1": metrics.f1,
                "false_positive_rate": metrics.false_positive_rate,
                "false_negative_rate": metrics.false_negative_rate,
            },
            per_category={},
            latency_ms=lat,
            confusion_matrix=cm,
            created_at=_now(),
        )
        session.add(report)
        job.status = "completed"
        job.updated_at = _now()
        await session.commit()
