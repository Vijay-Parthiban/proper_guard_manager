from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from providers.llm_runtime_env import configure_llm_guard_runtime_env

from config import get_settings
from database import Base, engine
from schema_patch_eval import patch_evaluation_tables
import models.evaluation  # noqa: F401
import models.profile  # noqa: F401
import providers.guardrails_document_format_validator  # noqa: F401 — registers DocumentFormat validator
from routes import evaluate, health, profiles, validate

configure_llm_guard_runtime_env()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await patch_evaluation_tables(conn)
    yield
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Guardrails Manager", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_origin_regex=settings.cors_origin_regex_active,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(profiles.router)
    app.include_router(validate.router)
    app.include_router(evaluate.router)
    app.include_router(health.router)
    return app


app = create_app()
