"""Tests for BE-097: turning an inbox item into a task."""

from datetime import date
from uuid import UUID, uuid4

import pytest
from pydantic import ValidationError

from app.inbox.accept import NotAcceptable, task_from_item
from app.inbox.schemas import (
    ExpenseCandidate,
    ItemType,
    NoteCandidate,
    ReminderCandidate,
    TaskCandidate,
    TaskContext,
    TaskEdits,
    TaskSize,
)
from app.tasks.schemas import Energy, TaskCreate


@pytest.fixture()
def item_id() -> UUID:
    return uuid4()


def test_task_payload_becomes_task_with_defaults(item_id: UUID):
    payload = TaskCandidate(type=ItemType.TASK, summary="Call dentist")
    result = task_from_item(payload, None, item_id)
    assert isinstance(result, TaskCreate)
    assert result.title == "Call dentist"
    assert result.size == TaskSize.S
    assert result.energy == Energy.MEDIUM
    assert result.context == TaskContext.ANYWHERE
    assert result.created_from == item_id


def test_reminder_becomes_dated_xs_task(item_id: UUID):
    payload = ReminderCandidate(
        type=ItemType.REMINDER,
        summary="Permission slip",
        do_date=date(2026, 11, 20),
    )
    result = task_from_item(payload, None, item_id)
    assert isinstance(result, TaskCreate)
    assert result.title == "Permission slip"
    assert result.size == TaskSize.XS
    assert result.do_date == date(2026, 11, 20)
    assert result.due_date == date(2026, 11, 20)


def test_edits_override_parsed_fields(item_id: UUID):
    payload = TaskCandidate(type=ItemType.TASK, summary="Call dentist")
    edits = TaskEdits(size="L", first_step="Find number")
    result = task_from_item(payload, edits, item_id)
    assert isinstance(result, TaskCreate)
    assert result.size == TaskSize.L
    assert result.first_step == "Find number"
    assert result.title == "Call dentist"


def test_edits_are_revalidated(item_id: UUID):
    """TaskEdits enforces the same limits as TaskCreate, so bad edits fail early."""
    with pytest.raises(ValidationError):
        TaskEdits(title="x" * 121)


def test_invalid_edit_value_rejected(item_id: UUID):
    """Edits cannot bypass TaskCreate validation via aliases or wrong types."""
    with pytest.raises(ValidationError):
        TaskEdits(size="XXL")


def test_note_and_expense_not_acceptable(item_id: UUID):
    note = NoteCandidate(type=ItemType.NOTE, summary="Idea", body="Body")
    assert task_from_item(note, None, item_id) == NotAcceptable.NOTE

    expense = ExpenseCandidate(
        type=ItemType.EXPENSE,
        summary="Gym",
        amount_cents=100,
        currency="MXN",
    )
    assert task_from_item(expense, None, item_id) == NotAcceptable.EXPENSE
