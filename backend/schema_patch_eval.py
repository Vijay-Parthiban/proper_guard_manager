"""Lightweight additive migrations for dev/test DBs (no Alembic in this repo)."""

from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection


async def patch_evaluation_tables(conn: AsyncConnection) -> None:
    """Add columns introduced after initial deploy; safe to run repeatedly."""
    dialect = conn.engine.dialect.name
    if dialect == "sqlite":
        rows = (await conn.execute(text("PRAGMA table_info(evaluation_jobs)"))).fetchall()
        col_names = {r[1] for r in rows}
        if "max_samples" not in col_names:
            await conn.execute(
                text(
                    "ALTER TABLE evaluation_jobs ADD COLUMN max_samples INTEGER NOT NULL DEFAULT 10"
                )
            )
        if "dataset_name" not in col_names:
            await conn.execute(
                text(
                    "ALTER TABLE evaluation_jobs ADD COLUMN dataset_name VARCHAR(256) NOT NULL DEFAULT 'budecosystem/guardrail-training-data'"
                )
            )
        if "evaluation_routes" not in col_names:
            await conn.execute(text("ALTER TABLE evaluation_jobs ADD COLUMN evaluation_routes JSON"))
        rows_r = (await conn.execute(text("PRAGMA table_info(evaluation_reports)"))).fetchall()
        rcols = {r[1] for r in rows_r}
        if "per_endpoint" not in rcols:
            await conn.execute(text("ALTER TABLE evaluation_reports ADD COLUMN per_endpoint JSON"))
        if "dataset_name" not in rcols:
            await conn.execute(
                text(
                    "ALTER TABLE evaluation_reports ADD COLUMN dataset_name VARCHAR(256) NOT NULL DEFAULT 'budecosystem/guardrail-training-data'"
                )
            )
        return

    if dialect in ("postgresql", "postgres"):
        await conn.execute(
            text(
                "ALTER TABLE evaluation_jobs ADD COLUMN IF NOT EXISTS max_samples INTEGER NOT NULL DEFAULT 10"
            )
        )
        await conn.execute(
            text(
                "ALTER TABLE evaluation_jobs ADD COLUMN IF NOT EXISTS dataset_name VARCHAR(256) NOT NULL DEFAULT 'budecosystem/guardrail-training-data'"
            )
        )
        await conn.execute(
            text("ALTER TABLE evaluation_jobs ADD COLUMN IF NOT EXISTS evaluation_routes JSONB")
        )
        await conn.execute(
            text("ALTER TABLE evaluation_reports ADD COLUMN IF NOT EXISTS per_endpoint JSONB")
        )
        await conn.execute(
            text(
                "ALTER TABLE evaluation_reports ADD COLUMN IF NOT EXISTS dataset_name VARCHAR(256) NOT NULL DEFAULT 'budecosystem/guardrail-training-data'"
            )
        )
