import asyncio
import os
import sys
from pathlib import Path

import pytest

_root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(_root))

from providers.llm_runtime_env import configure_llm_guard_runtime_env

configure_llm_guard_runtime_env()

os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./test_guardrails.db")
os.environ.setdefault("LITELLM_BASE_URL", "http://127.0.0.1:9")
os.environ.setdefault("LITELLM_MASTER_KEY", "test-key")


@pytest.fixture(scope="session", autouse=True)
def _ensure_sqlite_schema() -> None:
    import models.evaluation  # noqa: F401
    import models.profile  # noqa: F401
    from database import Base, engine

    async def init() -> None:
        from schema_patch_eval import patch_evaluation_tables

        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            await patch_evaluation_tables(conn)

    asyncio.run(init())
