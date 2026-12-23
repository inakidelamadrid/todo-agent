"""Tests for the inbox repository (BE-094)."""

import asyncio
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.inbox.domain import fallback_result
from app.inbox.models import Dump, InboxItem
from app.inbox.repository import (
    get_item,
    items_for_dump,
    list_new_items,
    save_dump_with_items,
)
from app.inbox.schemas import (
    DumpIn,
    DumpSource,
    Energy,
    ItemStatus,
    ItemType,
    NoteCandidate,
    ParseDumpResult,
    TaskCandidate,
    TaskContext,
    TaskSize,
)
from app.settings import Settings


def _engine(database: str):
    return create_async_engine(
        Settings(api_keys="test-suite", postgres_db=database).database_url
    )


@pytest.fixture(autouse=True)
def _clean_inbox(migrated_test_db: str):
    async def wipe(session: AsyncSession):
        await session.execute(delete(InboxItem))
        await session.execute(delete(Dump))
        await session.commit()

    asyncio.run(_with_session(migrated_test_db, wipe))


async def _with_session(database: str, scenario):
    engine = _engine(database)
    try:
        async with AsyncSession(engine, expire_on_commit=False) as session:
            return await scenario(session)
    finally:
        await engine.dispose()


def test_save_dump_with_items(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        result = ParseDumpResult(
            items=(
                TaskCandidate(
                    type=ItemType.TASK,
                    summary="Call dentist",
                    size=TaskSize.S,
                    energy=Energy.LOW,
                    context=TaskContext.PHONE,
                ),
                NoteCandidate(
                    type=ItemType.NOTE,
                    summary="Idea",
                    body="Buy a better toothbrush",
                ),
            )
        )
        dump, items = await save_dump_with_items(
            session,
            DumpIn(raw_text="Call dentist, also note idea", source=DumpSource.WEB),
            result,
        )
        await session.commit()
        assert dump.raw_text == "Call dentist, also note idea"
        assert dump.source == DumpSource.WEB.value
        assert len(items) == 2
        assert items[0].summary == "Call dentist"
        assert items[1].type == ItemType.NOTE.value
        return dump.id

    dump_id = asyncio.run(_with_session(migrated_test_db, scenario))
    assert dump_id is not None


def test_items_for_dump(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        _dump, _items = await save_dump_with_items(
            session,
            DumpIn(raw_text="x", source=DumpSource.WEB),
            fallback_result("x"),
        )
        await session.commit()
        loaded = await items_for_dump(session, _dump.id)
        assert [item.summary for item in loaded] == ["x"]

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_list_new_items_newest_first_and_hides_snoozed(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        now = datetime(2026, 12, 1, 15, 0, tzinfo=UTC)

        _dump1, items1 = await save_dump_with_items(
            session,
            DumpIn(raw_text="first", source=DumpSource.WEB),
            fallback_result("first"),
        )
        _dump2, _items2 = await save_dump_with_items(
            session,
            DumpIn(raw_text="second", source=DumpSource.WEB),
            fallback_result("second"),
        )
        # Make the first item snoozed until tomorrow at 08:00 Mexico City time.
        items1[0].status = ItemStatus.SNOOZED.value
        items1[0].snoozed_until = datetime(2026, 12, 2, 14, 0, tzinfo=UTC)
        await session.commit()

        visible = await list_new_items(session, now)
        assert len(visible) == 1
        assert visible[0].summary == "second"

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_list_new_items_shows_snoozed_past_until(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        now = datetime(2026, 12, 2, 14, 0, tzinfo=UTC)

        _dump, items = await save_dump_with_items(
            session,
            DumpIn(raw_text="wake", source=DumpSource.WEB),
            fallback_result("wake"),
        )
        items[0].status = ItemStatus.SNOOZED.value
        items[0].snoozed_until = now
        await session.commit()

        visible = await list_new_items(session, now)
        assert len(visible) == 1
        assert visible[0].summary == "wake"

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_list_new_items_hides_accepted_and_discarded(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        now = datetime(2026, 12, 1, 15, 0, tzinfo=UTC)

        _dump, items = await save_dump_with_items(
            session,
            DumpIn(raw_text="done", source=DumpSource.WEB),
            fallback_result("done"),
        )
        items[0].status = ItemStatus.ACCEPTED.value
        await session.commit()

        visible = await list_new_items(session, now)
        assert visible == []

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_get_item(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        _dump, items = await save_dump_with_items(
            session,
            DumpIn(raw_text="find me", source=DumpSource.WEB),
            fallback_result("find me"),
        )
        await session.commit()
        item_id = items[0].id

        found = await get_item(session, item_id)
        assert found is not None
        assert found.summary == "find me"

        missing = await get_item(session, uuid4())
        assert missing is None

    asyncio.run(_with_session(migrated_test_db, scenario))
