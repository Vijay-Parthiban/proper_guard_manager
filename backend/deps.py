from typing import Annotated
from uuid import UUID

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models.profile import Profile
from services.litellm_service import LiteLLMClient

SessionDep = Annotated[AsyncSession, Depends(get_db)]


def get_litellm() -> LiteLLMClient:
    return LiteLLMClient()


async def get_profile_by_id(profile_id: UUID, session: SessionDep) -> Profile:
    r = await session.execute(select(Profile).where(Profile.id == profile_id))
    p = r.scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found")
    return p


async def resolve_runtime_profile(
    profile_id: UUID,
    session: AsyncSession,
    authorization: str | None,
) -> Profile:
    r = await session.execute(select(Profile).where(Profile.id == profile_id))
    p = r.scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found")
    if p.status != "published":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Profile is not published")
    if p.endpoint_token:
        if not authorization or not authorization.lower().startswith("bearer "):
            raise HTTPException(status_code=401, detail="Missing or invalid authorization")
        token = authorization.split(" ", 1)[1].strip()
        if token != p.endpoint_token:
            raise HTTPException(status_code=401, detail="Invalid token")
    return p
