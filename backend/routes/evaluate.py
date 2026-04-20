from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query
from sqlalchemy import select

from deps import SessionDep, get_profile_by_id
from evaluation.route_policy import evaluation_routes_for_job
from evaluation.runner import run_evaluation_job
from models.evaluation import EvaluationJob, EvaluationReport
from schemas.evaluation import EvaluateJobStatus, EvaluateRunRequest, EvaluationReportRead

router = APIRouter(prefix="/evaluate", tags=["evaluate"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


@router.post("/run", response_model=EvaluateJobStatus)
async def start_eval(
    body: EvaluateRunRequest,
    session: SessionDep,
    background_tasks: BackgroundTasks,
) -> EvaluateJobStatus:
    p = await get_profile_by_id(body.profile_id, session)
    if p.status != "published":
        raise HTTPException(status_code=400, detail="Profile must be published to evaluate")

    try:
        resolved_routes = evaluation_routes_for_job(body.stage, body.routes)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    job = EvaluationJob(
        profile_id=body.profile_id,
        stage=body.stage,
        dataset_split=body.dataset_split,
        dataset_name=body.dataset_name,
        max_samples=body.max_samples,
        evaluation_routes=list(resolved_routes),
        category_filters=body.category_filters,
        status="pending",
        error_message=None,
        created_at=_now(),
        updated_at=_now(),
    )
    session.add(job)
    await session.flush()
    await session.refresh(job)

    background_tasks.add_task(run_evaluation_job, job.id)
    return EvaluateJobStatus(job_id=job.id, status=job.status)


@router.get("/status/{job_id}", response_model=EvaluateJobStatus)
async def eval_status(job_id: UUID, session: SessionDep) -> EvaluateJobStatus:
    r = await session.execute(select(EvaluationJob).where(EvaluationJob.id == job_id))
    job = r.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return EvaluateJobStatus(job_id=job.id, status=job.status, error_message=job.error_message)


@router.get("/report/{profile_id}/{stage}", response_model=EvaluationReportRead)
async def get_report(profile_id: UUID, stage: str, session: SessionDep) -> EvaluationReportRead:
    r = await session.execute(
        select(EvaluationReport)
        .where(EvaluationReport.profile_id == profile_id, EvaluationReport.stage == stage)
        .order_by(EvaluationReport.created_at.desc())
        .limit(1)
    )
    rep = r.scalar_one_or_none()
    if not rep:
        raise HTTPException(status_code=404, detail="Report not found")
    return EvaluationReportRead(
        profile_id=rep.profile_id,
        stage=rep.stage,
        profile_version=rep.profile_version,
        dataset_split=rep.dataset_split,
        dataset_name=rep.dataset_name,
        metrics=rep.metrics,
        per_category=rep.per_category,
        per_endpoint=rep.per_endpoint,
        latency_ms=rep.latency_ms,
        confusion_matrix=rep.confusion_matrix,
        created_at=rep.created_at,
    )


@router.get("/compare")
async def compare_reports(
    session: SessionDep,
    profile_ids: list[UUID] = Query(...),
    stage: str = Query(...),
) -> list[dict]:
    out: list[dict] = []
    for pid in profile_ids:
        r = await session.execute(
            select(EvaluationReport)
            .where(EvaluationReport.profile_id == pid, EvaluationReport.stage == stage)
            .order_by(EvaluationReport.created_at.desc())
            .limit(1)
        )
        rep = r.scalar_one_or_none()
        if rep:
            out.append(
                {
                    "profile_id": str(rep.profile_id),
                    "metrics": rep.metrics,
                    "created_at": rep.created_at.isoformat(),
                }
            )
    return out
