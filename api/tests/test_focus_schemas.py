"""Tests for focus session schemas and the table's CHECK constraints."""

import asyncio
from uuid import uuid4

import pytest
from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.focus.schemas import FocusOutcome, FocusSessionCreate, FocusSessionEnd
from app.settings import Settings


def _engine(database: str):
    return create_async_engine(
        Settings(api_keys="test-suite", postgres_db=database).database_url
    )


@pytest.fixture(autouse=True)
def _clean_tables(migrated_test_db: str):
    # Deleting tasks cascades to focus_sessions, so one wipe clears both.
    asyncio.run(
        _commit_sql(migrated_test_db, "DELETE FROM tasks", {})
    )


async def _commit_sql(database: str, statement: str, params: dict) -> None:
    engine = _engine(database)
    try:
        async with AsyncSession(engine) as session:
            await session.execute(text(statement), params)
            await session.commit()
    finally:
        await engine.dispose()


async def _count_rows(database: str, table: str) -> int:
    engine = _engine(database)
    try:
        async with AsyncSession(engine) as session:
            result = await session.execute(text(f"SELECT count(*) FROM {table}"))
            return result.scalar_one()
    finally:
        await engine.dispose()


def _seed_task(db: str) -> str:
    task_id = str(uuid4())
    asyncio.run(
        _commit_sql(
            db,
            "INSERT INTO tasks (id, title, size, energy, context, status, notes, first_step) "
            "VALUES (:id, 'Write the report', 'S', 'low', 'phone', 'active', '', '')",
            {"id": task_id},
        )
    )
    return task_id


def test_planned_minutes_bounds():
    assert FocusSessionCreate(task_id=uuid4(), plannedMinutes=1).planned_minutes == 1
    assert FocusSessionCreate(task_id=uuid4(), plannedMinutes=180).planned_minutes == 180
    with pytest.raises(ValidationError):
        FocusSessionCreate(task_id=uuid4(), plannedMinutes=0)
    with pytest.raises(ValidationError):
        FocusSessionCreate(task_id=uuid4(), plannedMinutes=181)


def test_unknown_outcome_rejected():
    assert FocusSessionEnd(outcome="done").outcome is FocusOutcome.DONE
    assert FocusSessionEnd(outcome="more-time").outcome is FocusOutcome.MORE_TIME
    with pytest.raises(ValidationError):
        FocusSessionEnd(outcome="maybe")


def test_deleting_task_cascades_to_sessions(migrated_test_db: str):
    task_id = _seed_task(migrated_test_db)
    asyncio.run(
        _commit_sql(
            migrated_test_db,
            "INSERT INTO focus_sessions (id, task_id, planned_minutes, started_at) "
            "VALUES (:id, :task_id, 25, now())",
            {"id": str(uuid4()), "task_id": task_id},
        )
    )
    asyncio.run(
        _commit_sql(
            migrated_test_db, "DELETE FROM tasks WHERE id = :id", {"id": task_id}
        )
    )
    assert asyncio.run(_count_rows(migrated_test_db, "focus_sessions")) == 0


def test_outcome_and_ended_at_set_together(migrated_test_db: str):
    task_id = _seed_task(migrated_test_db)

    # outcome set without ended_at → rejected by the paired CHECK.
    with pytest.raises(IntegrityError):
        asyncio.run(
            _commit_sql(
                migrated_test_db,
                "INSERT INTO focus_sessions (id, task_id, planned_minutes, started_at, outcome) "
                "VALUES (:id, :task_id, 25, now(), 'done')",
                {"id": str(uuid4()), "task_id": task_id},
            )
        )

    # ended_at set without outcome → rejected too.
    with pytest.raises(IntegrityError):
        asyncio.run(
            _commit_sql(
                migrated_test_db,
                "INSERT INTO focus_sessions (id, task_id, planned_minutes, started_at, ended_at) "
                "VALUES (:id, :task_id, 25, now(), now())",
                {"id": str(uuid4()), "task_id": task_id},
            )
        )

    # Both unset (a running session) or both set → accepted.
    asyncio.run(
        _commit_sql(
            migrated_test_db,
            "INSERT INTO focus_sessions (id, task_id, planned_minutes, started_at) "
            "VALUES (:id, :task_id, 25, now())",
            {"id": str(uuid4()), "task_id": task_id},
        )
    )
    asyncio.run(
        _commit_sql(
            migrated_test_db,
            "INSERT INTO focus_sessions (id, task_id, planned_minutes, started_at, ended_at, outcome) "
            "VALUES (:id, :task_id, 25, now(), now(), 'done')",
            {"id": str(uuid4()), "task_id": task_id},
        )
    )
    assert asyncio.run(_count_rows(migrated_test_db, "focus_sessions")) == 2
