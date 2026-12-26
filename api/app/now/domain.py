"""Pure candidate rules for "What now?". No I/O or database models."""

from dataclasses import dataclass
from datetime import date, datetime
from uuid import UUID

from app.now.schemas import NowRequest
from app.tasks.domain import SIZE_MINUTES, is_awake
from app.tasks.schemas import Energy, TaskContext, TaskSize, TaskStatus


@dataclass(frozen=True)
class TaskSnapshot:
    id: UUID
    title: str
    first_step: str
    size: TaskSize
    energy: Energy
    context: TaskContext
    status: TaskStatus
    snoozed_until: date | None
    do_date: date | None
    due_date: date | None
    parent_id: UUID | None
    created_at: datetime
    has_open_children: bool


def fits_time(size: TaskSize, minutes: int | None) -> bool:
    return size != TaskSize.XL and (
        minutes is None or minutes == 60 or SIZE_MINUTES[size] <= minutes
    )


def fits_context(task_ctx: TaskContext, wanted: TaskContext | None) -> bool:
    return wanted is None or TaskContext.ANYWHERE in (task_ctx, wanted)


def is_planned_by(do_date: date | None, today: date) -> bool:
    return do_date is None or do_date <= today


def is_candidate(task: TaskSnapshot, req: NowRequest, today: date) -> bool:
    return (
        is_awake(task.status, task.snoozed_until, today)
        and fits_time(task.size, req.available_minutes)
        and fits_context(task.context, req.context)
        and is_planned_by(task.do_date, today)
        and not task.has_open_children
    )
