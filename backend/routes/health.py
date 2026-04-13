from fastapi import APIRouter, HTTPException
from sqlalchemy import text

from config import get_settings
from database import engine
from deps import get_litellm

router = APIRouter(tags=["health"])


@router.get("/health")
async def health() -> dict:
    return {"status": "ok"}


@router.get("/ready")
async def ready() -> dict:
    settings = get_settings()
    db_ok = False
    try:
        async with engine.begin() as conn:
            await conn.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    litellm_ok = await get_litellm().ping()
    return {
        "ready": db_ok and litellm_ok,
        "database": db_ok,
        "litellm": litellm_ok,
        "litellm_base_url": settings.litellm_base_url,
    }


@router.get("/models")
async def list_models() -> dict:
    try:
        models = await get_litellm().list_filtered_models()
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"LiteLLM unavailable: {e!s}") from e
    return {"data": models}
