"""Async persistence for focus sessions. No HTTP or FastAPI."""

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.focus.models import FocusSession
from app.focus.schemas import FocusOutcome


async def start_session(
    session: AsyncSession, task_id: UUID, planned_minutes: int
) -> FocusSession:
    focus_session = FocusSession(task_id=task_id, planned_minutes=planned_minutes)
    session.add(focus_session)
    await session.flush()
    await session.refresh(focus_session)
    return focus_session


async def get_session_by_id(
    session: AsyncSession, focus_session_id: UUID
) -> FocusSession | None:
    return await session.get(FocusSession, focus_session_id)


async def sessions_for_task(session: AsyncSession, task_id: UUID) -> list[FocusSession]:
    statement = select(FocusSession).where(FocusSession.task_id == task_id)
    return list((await session.scalars(statement)).all())


async def end_session(
    session: AsyncSession, focus_session: FocusSession, outcome: FocusOutcome
) -> FocusSession:
    focus_session.ended_at = datetime.now(UTC)
    focus_session.outcome = outcome.value
    await session.flush()
    await session.refresh(focus_session)
    return focus_session
