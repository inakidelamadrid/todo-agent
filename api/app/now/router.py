"""Protected POST /now: load → filter → score → rank → record → respond."""

from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.inbox.domain import today_in
from app.now.domain import TaskSnapshot, is_candidate
from app.now.repository import recent_skipped_task_ids, record_suggestion
from app.now.schemas import NowRequest
from app.now.scoring import pick, rank, score
from app.now.why import why_line
from app.tasks import repository as task_repository
from app.tasks.models import Task
from app.tasks.schemas import (
    Energy,
    TaskContext,
    TaskOut,
    TaskSize,
    TaskStatus,
    _CamelModel,
)

Session = Annotated[AsyncSession, Depends(get_session)]
now_router = APIRouter(prefix="/now", tags=["now"])
_TIMEZONE = "America/Mexico_City"


class NowAlternate(_CamelModel):
    task: TaskOut
    why: str


class NowResponse(_CamelModel):
    suggestion_id: UUID | None
    task: TaskOut | None
    why: str | None
    alternates: tuple[NowAlternate, ...] = ()


def _snapshot(task: Task, has_open_children: bool) -> TaskSnapshot:
    return TaskSnapshot(
        id=task.id,
        title=task.title,
        first_step=task.first_step,
        size=TaskSize(task.size),
        energy=Energy(task.energy),
        context=TaskContext(task.context),
        status=TaskStatus(task.status),
        snoozed_until=task.snoozed_until,
        do_date=task.do_date,
        due_date=task.due_date,
        parent_id=task.parent_id,
        created_at=task.created_at,
        has_open_children=has_open_children,
    )


@now_router.post("", response_model=NowResponse, summary="Suggest one task to do now")
async def post_now(session: Session, req: NowRequest) -> NowResponse:
    now = datetime.now(UTC)
    today = today_in(_TIMEZONE, now)
    tasks = await task_repository.list_open_tasks(session)
    open_children = await task_repository.open_child_parent_ids(session)
    started_parents = await task_repository.started_parent_ids(session)
    recent_skips = await recent_skipped_task_ids(session, now - timedelta(hours=6))

    snapshots = [_snapshot(task, task.id in open_children) for task in tasks]
    candidates = [task for task in snapshots if is_candidate(task, req, today)]
    scored = [
        score(
            task,
            req,
            today,
            recent_skips=recent_skips,
            started_parents=started_parents,
        )
        for task in candidates
    ]
    picked = pick(rank(scored))
    if picked is None:
        return NowResponse(suggestion_id=None, task=None, why=None)

    choice, alternates = picked
    why = why_line(choice, req, today)
    alternate_out = tuple(
        NowAlternate(
            task=TaskOut.model_validate(
                next(task for task in tasks if task.id == item.task.id)
            ),
            why=why_line(item, req, today),
        )
        for item in alternates
    )
    suggestion = await record_suggestion(session, choice.task.id, req, choice)
    selected = next(task for task in tasks if task.id == choice.task.id)
    return NowResponse(
        suggestion_id=suggestion.id,
        task=TaskOut.model_validate(selected),
        why=why,
        alternates=alternate_out,
    )
