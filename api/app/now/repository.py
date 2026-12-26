"""Async persistence for suggestions. No HTTP or FastAPI."""

from dataclasses import asdict
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.now.models import Suggestion
from app.now.schemas import NowRequest, SuggestionAction
from app.now.scoring import Scored

_SKIP_ACTIONS = (SuggestionAction.REROLLED.value, SuggestionAction.NOT_TODAY.value)


async def record_suggestion(
    session: AsyncSession, task_id: UUID, req: NowRequest, scored: Scored
) -> Suggestion:
    suggestion = Suggestion(
        task_id=task_id,
        energy=req.energy.value if req.energy is not None else None,
        context=req.context.value if req.context is not None else None,
        available_minutes=req.available_minutes,
        score_factors={**asdict(scored.factors), "total": scored.total},
    )
    session.add(suggestion)
    await session.flush()
    await session.refresh(suggestion)
    return suggestion


async def get_suggestion(
    session: AsyncSession, suggestion_id: UUID
) -> Suggestion | None:
    return await session.get(Suggestion, suggestion_id)


async def set_action(
    session: AsyncSession, suggestion: Suggestion, action: SuggestionAction
) -> Suggestion:
    suggestion.action = action.value
    suggestion.acted_at = datetime.now(UTC)
    await session.flush()
    return suggestion


async def recent_skipped_task_ids(
    session: AsyncSession, since: datetime
) -> frozenset[UUID]:
    statement = select(Suggestion.task_id).where(
        Suggestion.action.in_(_SKIP_ACTIONS), Suggestion.acted_at >= since
    )
    return frozenset((await session.scalars(statement)).all())
