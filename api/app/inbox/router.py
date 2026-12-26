"""Protected /inbox routes.

Thin layer: validate → parser → repository → schema. Mounted with
``dependencies=[Depends(require_principal)]`` in ``app/main.py``.
"""

import logging
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.inbox import repository
from app.inbox.accept import (
    NotAcceptable,
    TaskCreateError,
    is_auto_acceptable,
    task_from_item,
)
from app.inbox.domain import fallback_result, today_in
from app.inbox.models import InboxItem
from app.inbox.parser import DumpParser, ParserNotConfigured, get_parser
from app.inbox.schemas import (
    DumpIn,
    InboxItemOut,
    ItemStatus,
    ItemType,
    SnoozeIn,
    TaskEdits,
)
from app.inbox.snooze import snooze_until
from app.tasks import repository as task_repository
from app.tasks.schemas import TaskOut

Session = Annotated[AsyncSession, Depends(get_session)]
Parser = Annotated[DumpParser, Depends(get_parser)]

inbox_router = APIRouter(prefix="/inbox", tags=["inbox"])

_TIMEZONE = "America/Mexico_City"

logger = logging.getLogger(__name__)


def _today() -> datetime:
    """UTC now for the route; ``today_in`` turns it into a calendar date."""
    return datetime.now(UTC)


def _not_found() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")


async def _item_or_404(session: AsyncSession, item_id: UUID) -> InboxItem:
    item = await repository.get_item(session, item_id)
    if item is None:
        raise _not_found()
    return item


@inbox_router.post(
    "/dumps",
    status_code=status.HTTP_201_CREATED,
    response_model=list[InboxItemOut],
    summary="Dump raw text into the inbox",
)
async def create_dump(
    session: Session,
    data: DumpIn,
    parser: Parser,
    response: Response,
) -> list[InboxItem]:
    today = today_in(_TIMEZONE, _today())
    try:
        result = await parser(data.raw_text, today)
    except ParserNotConfigured:
        result = fallback_result(data.raw_text)
    except Exception as error:  # noqa: BLE001 - any parser failure becomes a fallback item
        logger.warning(
            "inbox.parser_failed %s %s",
            type(error).__name__,
            getattr(error, "kind", "-"),
        )
        result = fallback_result(data.raw_text)

    dump, items = await repository.save_dump_with_items(session, data, result)
    response.headers["Location"] = f"/inbox/dumps/{dump.id}"
    return items


@inbox_router.get(
    "",
    response_model=list[InboxItemOut],
    summary="List new inbox items (newest first, hides snoozed)",
)
async def list_inbox(session: Session) -> list[InboxItem]:
    return await repository.list_new_items(session, _today())


@inbox_router.post(
    "/{item_id}/accept",
    response_model=dict,
    summary="Accept an inbox item and create its task",
)
async def accept_item(
    session: Session,
    item_id: UUID,
    edits: TaskEdits | None = None,
) -> dict[str, object]:
    item = await _item_or_404(session, item_id)
    if item.status in (ItemStatus.ACCEPTED.value, ItemStatus.DISCARDED.value):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Item has already been accepted or discarded",
        )

    payload = _item_payload(item)
    created_or_reason = task_from_item(payload, edits, item.id)
    if isinstance(created_or_reason, NotAcceptable):
        detail = (
            "Notes can be accepted in a later update"
            if created_or_reason == NotAcceptable.NOTE
            else "Expenses will go to the expenses flow"
        )
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)
    if isinstance(created_or_reason, TaskCreateError):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=created_or_reason.error.errors(),
        )

    task_result = await task_repository.create_task(session, created_or_reason)
    if task_result == task_repository.ParentProblem.NOT_FOUND:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Parent task not found",
        )
    if task_result == task_repository.ParentProblem.TOO_DEEP:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Subtasks can only be one level deep",
        )

    await repository.set_item_status(session, item, ItemStatus.ACCEPTED)
    return {
        "item": InboxItemOut.model_validate(item),
        "task": TaskOut.model_validate(task_result),
    }


@inbox_router.post(
    "/{item_id}/discard",
    response_model=InboxItemOut,
    summary="Discard an inbox item",
)
async def discard_item(session: Session, item_id: UUID) -> InboxItem:
    item = await _item_or_404(session, item_id)
    if item.status == ItemStatus.ACCEPTED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Accepted items cannot be discarded",
        )
    if item.status == ItemStatus.DISCARDED.value:
        return InboxItemOut.model_validate(item)

    await repository.set_item_status(session, item, ItemStatus.DISCARDED)
    return InboxItemOut.model_validate(item)


@inbox_router.post(
    "/{item_id}/snooze",
    response_model=InboxItemOut,
    summary="Snooze an inbox item",
)
async def snooze_item(session: Session, item_id: UUID, body: SnoozeIn) -> InboxItem:
    item = await _item_or_404(session, item_id)
    if item.status in (ItemStatus.ACCEPTED.value, ItemStatus.DISCARDED.value):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Accepted and discarded items cannot be snoozed",
        )

    now = _today()
    try:
        until = snooze_until(
            body.option,
            now,
            ZoneInfo(_TIMEZONE),
            on=body.date,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    await repository.set_item_status(session, item, ItemStatus.SNOOZED, snoozed_until=until)
    return InboxItemOut.model_validate(item)


@inbox_router.post(
    "/accept-all",
    response_model=dict,
    summary="Accept all visible task and reminder items above a confidence threshold",
)
async def accept_all(
    session: Session,
    min_confidence: Annotated[float, Query(ge=0.0, le=1.0, alias="minConfidence")] = 0.8,
) -> dict[str, list[dict[str, UUID]]]:
    items = await repository.list_new_items(session, _today())
    accepted: list[dict[str, UUID]] = []

    for item in items:
        confidence_value = _confidence_value(item.confidence)
        if not is_auto_acceptable(ItemType(item.type), confidence_value, min_confidence):
            continue

        if item.status in (ItemStatus.ACCEPTED.value, ItemStatus.DISCARDED.value):
            continue

        payload = _item_payload(item)
        created_or_reason = task_from_item(payload, None, item.id)
        if isinstance(created_or_reason, NotAcceptable):
            continue
        if isinstance(created_or_reason, TaskCreateError):
            continue

        task_result = await task_repository.create_task(session, created_or_reason)
        if isinstance(task_result, task_repository.ParentProblem):
            continue

        await repository.set_item_status(session, item, ItemStatus.ACCEPTED)
        accepted.append({"itemId": item.id, "taskId": task_result.id})

    return {"accepted": accepted, "skipped": len(items) - len(accepted)}


def _confidence_value(confidence: str) -> float:
    from app.inbox.schemas import Confidence

    mapping = {
        Confidence.HIGH.value: 1.0,
        Confidence.MEDIUM.value: 0.5,
        Confidence.LOW.value: 0.0,
    }
    return mapping.get(confidence, 0.0)


def _item_payload(item: InboxItem):
    """Build the CandidateItem Pydantic model from an InboxItem row."""
    from app.inbox.schemas import (
        ExpenseCandidate,
        NoteCandidate,
        ReminderCandidate,
        TaskCandidate,
    )

    match item.type:
        case "task":
            return TaskCandidate(
                summary=item.summary,
                size=item.size,
                energy=item.energy,
                context=item.context,
                do_date=item.do_date,
                due_date=item.due_date,
                first_step=item.first_step or "",
            )
        case "reminder":
            return ReminderCandidate(summary=item.summary, do_date=item.do_date)
        case "note":
            return NoteCandidate(summary=item.summary, body=item.body or "")
        case "expense":
            return ExpenseCandidate(
                summary=item.summary,
                amount_cents=item.amount_cents,
                currency=item.currency,
            )
        case _:
            raise ValueError(f"unknown item type: {item.type}")
