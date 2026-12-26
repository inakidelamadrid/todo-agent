"""Async persistence for tasks.

Functions take a session and do exactly one thing. No HTTP, no FastAPI.
"""

from datetime import UTC, date, datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.tasks.models import Task
from app.tasks.schemas import TaskCreate, TaskStatus, TaskUpdate


class ParentProblem(StrEnum):
    NOT_FOUND = "parent-not-found"
    TOO_DEEP = "parent-is-a-subtask"


async def list_tasks(
    session: AsyncSession,
    statuses: tuple[TaskStatus, ...] = (TaskStatus.ACTIVE, TaskStatus.SNOOZED),
    parent_id: UUID | None = None,
) -> list[Task]:
    stmt = select(Task).where(Task.status.in_(status.value for status in statuses))
    if parent_id is not None:
        stmt = stmt.where(Task.parent_id == parent_id)
    else:
        stmt = stmt.where(Task.parent_id.is_(None))
    stmt = stmt.order_by(
        Task.due_date.asc().nulls_last(),
        Task.do_date.asc().nulls_last(),
        Task.created_at,
        Task.id,
    )
    result = await session.execute(stmt)
    return list(result.scalars().all())


async def list_open_tasks(session: AsyncSession) -> list[Task]:
    """Every active or snoozed task, including subtasks, for What now?."""
    statement = select(Task).where(
        Task.status.in_((TaskStatus.ACTIVE.value, TaskStatus.SNOOZED.value))
    )
    return list((await session.scalars(statement)).all())


async def open_child_parent_ids(session: AsyncSession) -> frozenset[UUID]:
    statement = (
        select(Task.parent_id)
        .where(
            Task.parent_id.is_not(None),
            Task.status.in_((TaskStatus.ACTIVE.value, TaskStatus.SNOOZED.value)),
        )
        .distinct()
    )
    return frozenset((await session.scalars(statement)).all())


async def started_parent_ids(session: AsyncSession) -> frozenset[UUID]:
    statement = (
        select(Task.parent_id)
        .where(Task.parent_id.is_not(None), Task.status == TaskStatus.DONE.value)
        .distinct()
    )
    return frozenset((await session.scalars(statement)).all())


async def get_task(session: AsyncSession, task_id: UUID) -> Task | None:
    return await session.get(Task, task_id)


async def create_task(session: AsyncSession, data: TaskCreate) -> Task | ParentProblem:
    parent_id = data.parent_id
    if parent_id is not None:
        parent = await get_task(session, parent_id)
        if parent is None:
            return ParentProblem.NOT_FOUND
        if parent.parent_id is not None:
            return ParentProblem.TOO_DEEP

    task = Task(**data.model_dump(), status=TaskStatus.ACTIVE.value)
    session.add(task)
    await session.flush()
    return task


async def update_task(session: AsyncSession, task: Task, patch: TaskUpdate) -> Task:
    for field, value in patch.model_dump(exclude_unset=True).items():
        setattr(task, field, value)
    await session.flush()
    await session.refresh(task)
    return task


async def apply_status(
    session: AsyncSession,
    task: Task,
    status: TaskStatus,
    *,
    snoozed_until: date | None = None,
) -> Task:
    now = datetime.now(UTC).replace(tzinfo=None)
    task.status = status.value
    if status == TaskStatus.DONE:
        task.completed_at = now
    else:
        task.completed_at = None
    if status == TaskStatus.DROPPED:
        task.dropped_at = now
    else:
        task.dropped_at = None
    if status == TaskStatus.SNOOZED:
        task.snoozed_until = snoozed_until
    else:
        task.snoozed_until = None
    await session.flush()
    await session.refresh(task)
    return task


async def delete_task(session: AsyncSession, task: Task) -> None:
    await session.delete(task)
