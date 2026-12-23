"""Migration coverage for timestamped inbox snooze deadlines."""

import asyncio
from datetime import UTC, date, datetime
from pathlib import Path
from uuid import UUID, uuid4

from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.settings import Settings

_API_DIR = Path(__file__).parents[2]
_PREVIOUS_REVISION = "40bb439f8e73"


def _config(database: str) -> Config:
    cfg = Config(str(_API_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(_API_DIR / "migrations"))
    cfg.set_main_option(
        "sqlalchemy.url",
        Settings(api_keys="test-suite", postgres_db=database).database_url,
    )
    return cfg


async def _insert_legacy_item(database: str, dump_id: UUID, item_id: UUID) -> None:
    engine = create_async_engine(_config(database).get_main_option("sqlalchemy.url"))
    try:
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "INSERT INTO dumps (id, raw_text, source) VALUES (:id, 'legacy', 'web')"
                ),
                {"id": dump_id},
            )
            await conn.execute(
                text(
                    "INSERT INTO inbox_items "
                    "(id, dump_id, type, status, summary, confidence, snoozed_until) "
                    "VALUES (:id, :dump_id, 'task', 'snoozed', 'Legacy', 'high', :until)"
                ),
                {"id": item_id, "dump_id": dump_id, "until": date(2026, 12, 1)},
            )
    finally:
        await engine.dispose()


async def _read_snoozed_until(database: str, item_id: UUID):
    engine = create_async_engine(_config(database).get_main_option("sqlalchemy.url"))
    try:
        async with engine.connect() as conn:
            result = await conn.execute(
                text("SELECT snoozed_until FROM inbox_items WHERE id = :id"),
                {"id": item_id},
            )
            return result.scalar_one()
    finally:
        await engine.dispose()


async def _delete_item(database: str, dump_id: UUID, item_id: UUID) -> None:
    engine = create_async_engine(_config(database).get_main_option("sqlalchemy.url"))
    try:
        async with engine.begin() as conn:
            await conn.execute(
                text("DELETE FROM inbox_items WHERE id = :id"), {"id": item_id}
            )
            await conn.execute(
                text("DELETE FROM dumps WHERE id = :id"), {"id": dump_id}
            )
    finally:
        await engine.dispose()


def test_snooze_migration_runs_up_and_down_and_preserves_local_date(
    migrated_test_db: str,
) -> None:
    cfg = _config(migrated_test_db)
    dump_id = uuid4()
    item_id = uuid4()
    try:
        command.downgrade(cfg, _PREVIOUS_REVISION)
        asyncio.run(_insert_legacy_item(migrated_test_db, dump_id, item_id))

        command.upgrade(cfg, "head")
        assert asyncio.run(_read_snoozed_until(migrated_test_db, item_id)) == datetime(
            2026, 12, 1, 14, 0, tzinfo=UTC
        )

        command.downgrade(cfg, _PREVIOUS_REVISION)
        assert asyncio.run(_read_snoozed_until(migrated_test_db, item_id)) == date(
            2026, 12, 1
        )
    finally:
        command.upgrade(cfg, "head")
        asyncio.run(_delete_item(migrated_test_db, dump_id, item_id))
