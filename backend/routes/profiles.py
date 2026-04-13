import secrets
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import delete, select

from deps import SessionDep, get_profile_by_id
from models.evaluation import EvaluationJob, EvaluationReport
from models.profile import Profile, ProfileVersion
from schemas.profile import (
    ProfileConfig,
    ProfileCreate,
    ProfileDelete,
    ProfileRead,
    ProfileSummary,
    ProfileUpdate,
    ProfileVersionRead,
)

router = APIRouter(prefix="/profiles", tags=["profiles"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


@router.post("", response_model=ProfileRead, status_code=status.HTTP_201_CREATED)
async def create_profile(body: ProfileCreate, session: SessionDep) -> ProfileRead:
    now = _now()
    p = Profile(
        name=body.name,
        description=body.description,
        domain_label=body.domain_label,
        status="draft",
        version=1,
        config=body.config.model_dump(mode="json"),
        endpoint_token=None,
        created_at=now,
        updated_at=now,
    )
    session.add(p)
    await session.flush()
    await session.refresh(p)
    return ProfileRead(
        id=p.id,
        name=p.name,
        description=p.description,
        domain_label=p.domain_label,
        status=p.status,
        version=p.version,
        config=ProfileConfig.model_validate(p.config),
        endpoint_token=p.endpoint_token,
        created_at=p.created_at,
        updated_at=p.updated_at,
    )


@router.get("", response_model=list[ProfileSummary])
async def list_profiles(session: SessionDep) -> list[ProfileSummary]:
    r = await session.execute(select(Profile).order_by(Profile.updated_at.desc()))
    rows = r.scalars().all()
    return [
        ProfileSummary(
            id=p.id,
            name=p.name,
            status=p.status,
            version=p.version,
            updated_at=p.updated_at,
        )
        for p in rows
    ]


async def _delete_profile_row(profile_id: UUID, session: SessionDep) -> None:
    """Delete profile and dependent rows in FK-safe order.

    Explicit deletes avoid relying on DB-level CASCADE alone (older DBs from create_all
    may not have matching ON DELETE rules). Idempotent: missing profile is fine.
    """
    await session.execute(delete(EvaluationReport).where(EvaluationReport.profile_id == profile_id))
    await session.execute(delete(EvaluationJob).where(EvaluationJob.profile_id == profile_id))
    await session.execute(delete(ProfileVersion).where(ProfileVersion.profile_id == profile_id))
    await session.execute(delete(Profile).where(Profile.id == profile_id))


@router.post("/delete", status_code=status.HTTP_204_NO_CONTENT)
async def delete_profile_by_body(body: ProfileDelete, session: SessionDep) -> Response:
    """Same as DELETE /profiles/{id}. Prefer this when proxies return 405 on DELETE and 404 on /{id}/delete."""

    await _delete_profile_row(body.profile_id, session)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{profile_id}", response_model=ProfileRead)
async def get_profile(profile_id: UUID, session: SessionDep) -> ProfileRead:
    p = await get_profile_by_id(profile_id, session)
    return ProfileRead(
        id=p.id,
        name=p.name,
        description=p.description,
        domain_label=p.domain_label,
        status=p.status,
        version=p.version,
        config=ProfileConfig.model_validate(p.config),
        endpoint_token=p.endpoint_token,
        created_at=p.created_at,
        updated_at=p.updated_at,
    )


@router.put("/{profile_id}", response_model=ProfileRead)
async def update_profile(profile_id: UUID, body: ProfileUpdate, session: SessionDep) -> ProfileRead:
    p = await get_profile_by_id(profile_id, session)
    if p.status == "archived":
        raise HTTPException(status_code=400, detail="Cannot update archived profile")

    snap = ProfileVersion(
        profile_id=p.id,
        version=p.version,
        config=p.config,
        created_at=_now(),
    )
    session.add(snap)

    if body.name is not None:
        p.name = body.name
    if body.description is not None:
        p.description = body.description
    if body.domain_label is not None:
        p.domain_label = body.domain_label
    if body.config is not None:
        p.config = body.config.model_dump(mode="json")
    p.version = p.version + 1
    p.updated_at = _now()

    await session.flush()
    await session.refresh(p)
    return ProfileRead(
        id=p.id,
        name=p.name,
        description=p.description,
        domain_label=p.domain_label,
        status=p.status,
        version=p.version,
        config=ProfileConfig.model_validate(p.config),
        endpoint_token=p.endpoint_token,
        created_at=p.created_at,
        updated_at=p.updated_at,
    )


@router.post("/{profile_id}/publish", response_model=ProfileRead)
async def publish_profile(profile_id: UUID, session: SessionDep) -> ProfileRead:
    p = await get_profile_by_id(profile_id, session)
    if p.status == "archived":
        raise HTTPException(status_code=400, detail="Cannot publish archived profile")
    p.status = "published"
    p.endpoint_token = secrets.token_urlsafe(32)
    p.updated_at = _now()
    await session.flush()
    await session.refresh(p)
    return ProfileRead(
        id=p.id,
        name=p.name,
        description=p.description,
        domain_label=p.domain_label,
        status=p.status,
        version=p.version,
        config=ProfileConfig.model_validate(p.config),
        endpoint_token=p.endpoint_token,
        created_at=p.created_at,
        updated_at=p.updated_at,
    )


@router.post("/{profile_id}/archive", response_model=ProfileRead)
async def archive_profile(profile_id: UUID, session: SessionDep) -> ProfileRead:
    p = await get_profile_by_id(profile_id, session)
    p.status = "archived"
    p.updated_at = _now()
    await session.flush()
    await session.refresh(p)
    return ProfileRead(
        id=p.id,
        name=p.name,
        description=p.description,
        domain_label=p.domain_label,
        status=p.status,
        version=p.version,
        config=ProfileConfig.model_validate(p.config),
        endpoint_token=p.endpoint_token,
        created_at=p.created_at,
        updated_at=p.updated_at,
    )


@router.delete("/{profile_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_profile(profile_id: UUID, session: SessionDep) -> Response:
    await _delete_profile_row(profile_id, session)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{profile_id}/delete", status_code=status.HTTP_204_NO_CONTENT)
async def delete_profile_post(profile_id: UUID, session: SessionDep) -> Response:
    """Same as DELETE /profiles/{id}. Use this when the client stack blocks DELETE (405)."""
    await _delete_profile_row(profile_id, session)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{profile_id}/versions", response_model=list[ProfileVersionRead])
async def list_versions(profile_id: UUID, session: SessionDep) -> list[ProfileVersionRead]:
    await get_profile_by_id(profile_id, session)
    r = await session.execute(
        select(ProfileVersion).where(ProfileVersion.profile_id == profile_id).order_by(ProfileVersion.version.desc())
    )
    rows = r.scalars().all()
    return [
        ProfileVersionRead(version=v.version, config=ProfileConfig.model_validate(v.config), created_at=v.created_at)
        for v in rows
    ]
