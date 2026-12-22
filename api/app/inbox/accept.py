"""Pure conversion from an inbox item candidate into a task create."""

from enum import StrEnum
from uuid import UUID

from pydantic import ValidationError

from app.inbox.schemas import (
    CandidateItem,
    ExpenseCandidate,
    ItemType,
    NoteCandidate,
    ReminderCandidate,
    TaskCandidate,
    TaskEdits,
)
from app.tasks.schemas import TaskCreate, TaskSize


class NotAcceptable(StrEnum):
    NOTE = "notes-arrive-later"
    EXPENSE = "expenses-go-to-epic-002"


class TaskCreateError:
    """A validation failure surfaced by re-validating edits."""

    def __init__(self, error: ValidationError):
        self.error = error


def _edits_dict(edits: TaskEdits | None) -> dict | None:
    if edits is None:
        return None
    return edits.model_dump(exclude_unset=True, by_alias=False)


def task_from_item(
    payload: CandidateItem,
    edits: TaskEdits | None,
    item_id: UUID,
) -> TaskCreate | NotAcceptable | TaskCreateError:
    """Return the TaskCreate for accepting this item, or a reason it cannot be accepted.

    The result is validated through TaskCreate so edits cannot bypass limits.
    """
    base: dict
    match payload:
        case TaskCandidate():
            base = {
                "title": payload.summary,
                "size": payload.size,
                "energy": payload.energy,
                "context": payload.context,
                "do_date": payload.do_date,
                "due_date": payload.due_date,
                "first_step": payload.first_step,
                "created_from": item_id,
            }
        case ReminderCandidate():
            d = payload.do_date
            base = {
                "title": payload.summary,
                "size": TaskSize.XS,
                "do_date": d,
                "due_date": d,
                "created_from": item_id,
            }
        case NoteCandidate():
            return NotAcceptable.NOTE
        case ExpenseCandidate():
            return NotAcceptable.EXPENSE
        case _:
            raise ValueError(f"unknown payload type: {type(payload).__name__}")

    edits_dict = _edits_dict(edits)
    if edits_dict:
        base.update(edits_dict)

    try:
        return TaskCreate.model_validate(base)
    except ValidationError as exc:
        return TaskCreateError(exc)


def is_auto_acceptable(item_type: ItemType, confidence_value: float, threshold: float) -> bool:
    """True if an item can be auto-accepted at the given confidence threshold.

    Fallback items (confidence == 0.0) are never auto-accepted.
    """
    if item_type not in (ItemType.TASK, ItemType.REMINDER):
        return False
    if confidence_value <= 0.0:
        return False
    return confidence_value >= threshold
