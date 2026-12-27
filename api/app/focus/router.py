"""Protected /focus-sessions routes.

Thin layer: validate → repository → schema. Mounted with
``dependencies=[Depends(require_principal)]`` in ``app/main.py``.
"""

from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi import status as http_status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.focus import repository
from app.focus.schemas import (
    FocusOutcome,
    FocusSessionCreate,
    FocusSessionEnd,
    FocusSessionOut,
)
from app.tasks import repository as tasks_repository
from app.tasks.domain import TaskEvent, is_awake, transition
from app.tasks.schemas import TaskStatus

Session = Annotated[AsyncSession, Depends(get_session)]

focus_router = APIRouter(
    prefix="/focus-sessions",
    tags=["focus"],
)


def _not_found(detail: str) -> HTTPException:
    return HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail=detail)


@focus_router.post(
    "",
    status_code=http_status.HTTP_201_CREATED,
    response_model=FocusSessionOut,
    summary="Start a focus session for a task",
)
async def start_focus_session(
    session: Session, data: FocusSessionCreate, response: Response
) -> FocusSessionOut:
    task = await tasks_repository.get_task(session, data.task_id)
    if task is None:
        raise _not_found("Task not found")
    if not is_awake(TaskStatus(task.status), task.snoozed_until, datetime.now(UTC).date()):
        raise HTTPException(
            status_code=http_status.HTTP_409_CONFLICT,
            detail="This task isn't active",
        )
    focus_session = await repository.start_session(session, task.id, data.planned_minutes)
    response.headers["Location"] = f"/focus-sessions/{focus_session.id}"
    return FocusSessionOut.model_validate(focus_session)


@focus_router.patch(
    "/{focus_session_id}",
    response_model=FocusSessionOut,
    summary="End a focus session with an outcome",
)
async def end_focus_session(
    session: Session, focus_session_id: UUID, body: FocusSessionEnd
) -> FocusSessionOut:
    focus_session = await repository.get_session_by_id(session, focus_session_id)
    if focus_session is None:
        raise _not_found("Focus session not found")
    if focus_session.outcome is not None:
        raise HTTPException(
            status_code=http_status.HTTP_409_CONFLICT,
            detail="This session already ended",
        )
    ended = await repository.end_session(session, focus_session, body.outcome)
    if body.outcome is FocusOutcome.DONE:
        task = await tasks_repository.get_task(session, focus_session.task_id)
        if task is not None:
            new_status = transition(TaskStatus(task.status), TaskEvent.COMPLETE)
            if new_status is not None:
                # Same session, same transaction: get_session commits once at
                # the edge, so ending the session and completing the task are
                # one write.
                await tasks_repository.apply_status(session, task, new_status)
    return FocusSessionOut.model_validate(ended)
