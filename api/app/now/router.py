"""Protected /now routes: suggest one task, then record what was done with it."""

from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.inbox.domain import today_in
from app.now.domain import TaskSnapshot, is_candidate
from app.now.repository import (
    get_suggestion,
    recent_skipped_task_ids,
    record_suggestion,
    set_action,
)
from app.now.schemas import ActionIn, NowRequest, SuggestionAction
from app.now.scoring import pick, rank, score, without_recent_skips
from app.now.why import why_line
from app.tasks import repository as task_repository
from app.tasks.domain import transition
from app.tasks.models import Task
from app.tasks.schemas import (
    Energy,
    TaskContext,
    TaskEvent,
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


class ActionResponse(_CamelModel):
    suggestion_id: UUID
    action: SuggestionAction
    task: TaskOut


def _conflict(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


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
        for task in without_recent_skips(candidates, recent_skips)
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


@now_router.post(
    "/{suggestion_id}/action",
    response_model=ActionResponse,
    summary="Record what was done with a suggestion",
)
async def post_action(
    session: Session, suggestion_id: UUID, body: ActionIn
) -> ActionResponse:
    suggestion = await get_suggestion(session, suggestion_id)
    if suggestion is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Suggestion not found"
        )
    if suggestion.action is not None:
        raise _conflict("This suggestion already has an answer")

    task = await task_repository.get_task(session, suggestion.task_id)
    if body.action == SuggestionAction.NOT_TODAY:
        snoozed = transition(TaskStatus(task.status), TaskEvent.SNOOZE)
        if snoozed is None:
            raise _conflict(f"Can't snooze a task that is {task.status}")
        tomorrow = today_in(_TIMEZONE, datetime.now(UTC)) + timedelta(days=1)
        task = await task_repository.apply_status(
            session, task, snoozed, snoozed_until=tomorrow
        )

    await set_action(session, suggestion, body.action)
    return ActionResponse(
        suggestion_id=suggestion.id,
        action=body.action,
        task=TaskOut.model_validate(task),
    )
