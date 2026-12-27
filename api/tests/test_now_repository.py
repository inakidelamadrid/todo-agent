"""Integration tests for suggestion persistence against disposable databases."""

import asyncio
from collections.abc import Awaitable, Callable
from datetime import UTC, date, datetime, timedelta
from uuid import UUID

import pytest
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.now.domain import TaskSnapshot
from app.now.models import Suggestion
from app.now.repository import (
    get_suggestion,
    recent_skipped_task_ids,
    record_suggestion,
    set_action,
)
from app.now.schemas import NowRequest, SuggestionAction
from app.now.scoring import Factors, Scored
from app.settings import Settings
from app.tasks.models import Task
from app.tasks.repository import create_task, delete_task
from app.tasks.schemas import Energy, TaskContext, TaskCreate, TaskSize, TaskStatus

REQ = NowRequest(energy=Energy.LOW, available_minutes=15, context=TaskContext.COMPUTER)


def _run[T](database: str, scenario: Callable[[AsyncSession], Awaitable[T]]) -> T:
    async def with_session() -> T:
        engine = create_async_engine(
            Settings(api_keys="test-suite", postgres_db=database).database_url
        )
        try:
            async with AsyncSession(engine) as session:
                return await scenario(session)
        finally:
            await engine.dispose()

    return asyncio.run(with_session())


async def _new_task(session: AsyncSession) -> Task:
    task = await create_task(session, TaskCreate(title="Write spec"))
    assert isinstance(task, Task)
    return task


def _scored(task_id: UUID) -> Scored:
    snapshot = TaskSnapshot(
        id=task_id,
        title="Write spec",
        first_step="Start",
        size=TaskSize.S,
        energy=Energy.LOW,
        context=TaskContext.COMPUTER,
        status=TaskStatus.ACTIVE,
        snoozed_until=None,
        do_date=None,
        due_date=date(2026, 12, 27),
        parent_id=None,
        created_at=datetime(2026, 12, 12, tzinfo=UTC),
        has_open_children=False,
    )
    factors = Factors(urgency=0.8, fit=1, age=0.5, momentum=0, skip_penalty=0)
    return Scored(snapshot, factors, 4.9)


@pytest.fixture(autouse=True)
def _clean_suggestions(migrated_test_db: str) -> None:
    """Each test starts from an empty suggestions table.

    The per-worker database is shared: action tests elsewhere (for example
    in test_now_actions_api.py) leave rerolled and not-today suggestions
    behind, and the exact-set tests below must not see them.
    """

    async def wipe(session: AsyncSession) -> None:
        await session.execute(delete(Suggestion))
        await session.commit()

    _run(migrated_test_db, wipe)


def test_record_stores_factors_json(migrated_test_db: str) -> None:
    async def scenario(session: AsyncSession) -> None:
        task = await _new_task(session)
        suggestion = await record_suggestion(session, task.id, REQ, _scored(task.id))
        loaded = await get_suggestion(session, suggestion.id)
        assert loaded is not None
        assert loaded.task_id == task.id
        assert loaded.energy == "low"
        assert loaded.context == "computer"
        assert loaded.available_minutes == 15
        assert loaded.requested_at.tzinfo is not None
        assert loaded.score_factors == {
            "urgency": 0.8,
            "fit": 1,
            "age": 0.5,
            "momentum": 0,
            "skip_penalty": 0,
            "total": 4.9,
        }

    _run(migrated_test_db, scenario)


def test_recent_skips_only_within_window(migrated_test_db: str) -> None:
    async def scenario(session: AsyncSession) -> None:
        old_task, recent_task = await _new_task(session), await _new_task(session)
        old = await record_suggestion(session, old_task.id, REQ, _scored(old_task.id))
        recent = await record_suggestion(
            session, recent_task.id, REQ, _scored(recent_task.id)
        )
        now = datetime.now(UTC)
        await set_action(session, old, SuggestionAction.REROLLED)
        await set_action(session, recent, SuggestionAction.REROLLED)
        old.acted_at = now - timedelta(days=8)
        recent.acted_at = now - timedelta(days=1)
        await session.flush()
        skipped = await recent_skipped_task_ids(session, now - timedelta(days=7))
        assert skipped == frozenset({recent_task.id})

    _run(migrated_test_db, scenario)


def test_recent_skips_ignore_started(migrated_test_db: str) -> None:
    async def scenario(session: AsyncSession) -> None:
        started_task, skipped_task = await _new_task(session), await _new_task(session)
        started = await record_suggestion(
            session, started_task.id, REQ, _scored(started_task.id)
        )
        skipped = await record_suggestion(
            session, skipped_task.id, REQ, _scored(skipped_task.id)
        )
        await set_action(session, started, SuggestionAction.STARTED)
        await set_action(session, skipped, SuggestionAction.NOT_TODAY)
        since = datetime.now(UTC) - timedelta(hours=1)
        assert await recent_skipped_task_ids(session, since) == frozenset(
            {skipped_task.id}
        )

    _run(migrated_test_db, scenario)


def test_deleting_task_deletes_suggestions(migrated_test_db: str) -> None:
    async def scenario(session: AsyncSession) -> None:
        task = await _new_task(session)
        suggestion = await record_suggestion(session, task.id, REQ, _scored(task.id))
        await delete_task(session, task)
        await session.flush()
        session.expunge(suggestion)
        assert await get_suggestion(session, suggestion.id) is None

    _run(migrated_test_db, scenario)
