"""Async persistence for dumps and inbox items."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.inbox.domain import drafts_from_result
from app.inbox.models import Dump, InboxItem
from app.inbox.schemas import DumpIn, ItemStatus, ParseDumpResult


async def save_dump_with_items(
    session: AsyncSession,
    data: DumpIn,
    result: ParseDumpResult,
) -> tuple[Dump, list[InboxItem]]:
    """Persist a dump and its parsed items in one transaction."""
    dump = Dump(raw_text=data.raw_text, source=data.source.value)
    session.add(dump)
    await session.flush()

    drafts = drafts_from_result(dump.id, result)
    items = [InboxItem(**draft) for draft in drafts]
    for item in items:
        session.add(item)

    await session.flush()
    return dump, items


async def items_for_dump(session: AsyncSession, dump_id) -> list[InboxItem]:
    """Load the items belonging to a dump."""
    stmt = select(InboxItem).where(InboxItem.dump_id == dump_id)
    result = await session.execute(stmt)
    return list(result.scalars().all())


async def list_new_items(
    session: AsyncSession,
    now: datetime,
) -> list[InboxItem]:
    """Newest-first new items, plus snoozed items whose wake time has passed."""
    stmt = (
        select(InboxItem)
        .where(
            or_(
                InboxItem.status == ItemStatus.NEW.value,
                and_(
                    InboxItem.status == ItemStatus.SNOOZED.value,
                    InboxItem.snoozed_until <= now,
                ),
            )
        )
        .order_by(InboxItem.created_at.desc(), InboxItem.id.desc())
    )
    result = await session.execute(stmt)
    return list(result.scalars().all())


async def get_item(session: AsyncSession, item_id: UUID) -> InboxItem | None:
    return await session.get(InboxItem, item_id)


async def set_item_status(
    session: AsyncSession,
    item: InboxItem,
    status: ItemStatus,
    *,
    snoozed_until: datetime | None = None,
) -> InboxItem:
    """Update an inbox item status. Caller must commit."""
    item.status = status.value
    item.snoozed_until = snoozed_until
    await session.flush()
    await session.refresh(item)
    return item
