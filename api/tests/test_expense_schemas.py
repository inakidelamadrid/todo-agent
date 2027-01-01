"""Unit tests for expense schemas (no database)."""

import warnings
from datetime import date, datetime
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from pydantic import MISSING, ValidationError

from app.bills.schemas import Line
from app.expenses.schemas import (
    ExpenseCategory,
    ExpenseCreate,
    ExpenseOut,
    ExpenseUpdate,
)

VALID = {
    "description": "Coffee",
    "amountCents": 6500,
    "currency": "MXN",
    "spentOn": "2026-01-05",
}


def _create(**overrides):
    return ExpenseCreate.model_validate({**VALID, **overrides})


def test_every_bill_line_is_a_category() -> None:
    lines = {line.value for line in Line}
    categories = {category.value for category in ExpenseCategory}
    assert lines <= categories, "a Line without an ExpenseCategory"


def test_amount_must_be_at_least_one_cent() -> None:
    for cents in (0, -1):
        with pytest.raises(ValidationError):
            _create(amountCents=cents)


def test_description_is_trimmed_and_limited() -> None:
    assert _create(description="  Coffee  ").description == "Coffee"
    for bad in ("   ", "x" * 121):
        with pytest.raises(ValidationError):
            _create(description=bad)


def test_payment_type_defaults_to_none() -> None:
    expense = _create()
    assert expense.payment_type is None
    assert expense.category is ExpenseCategory.OTHER
    assert expense.note == ""


def test_update_accepts_null_payment_type_only() -> None:
    update = ExpenseUpdate.model_validate({"paymentType": None})
    assert update.payment_type is None
    assert update.description is MISSING

    for field, value in (
        ("description", None),
        ("amountCents", None),
        ("currency", None),
        ("category", None),
        ("spentOn", None),
        ("note", None),
    ):
        with pytest.raises(ValidationError):
            ExpenseUpdate.model_validate({field: value})


def test_unknown_field_is_rejected() -> None:
    for model in (ExpenseCreate, ExpenseUpdate):
        with pytest.raises(ValidationError):
            model.model_validate({**VALID, "bogus": 1})


def test_wire_format_is_camel_case() -> None:
    expense = _create()
    assert set(expense.model_dump(by_alias=True)) >= {
        "amountCents",
        "paymentType",
        "spentOn",
    }


def _out_record(**overrides):
    """A plain object as a repository row would look: snake_case attributes."""

    fields = {
        "id": uuid4(),
        "description": "Coffee",
        "amount_cents": 6500,
        "currency": "MXN",
        "category": "dining",
        "payment_type": None,
        "spent_on": date(2026, 1, 5),
        "note": "",
        "inbox_item_id": None,
        "bill_id": None,
        "bill_period": None,
        "created_at": datetime(2026, 1, 6, 12, 0),
        "updated_at": datetime(2026, 1, 6, 12, 0),
    }
    fields.update(overrides)
    return SimpleNamespace(**fields)


def test_out_reads_snake_case_attributes() -> None:
    detached = ExpenseOut.model_validate(_out_record())
    assert detached.inbox_item_id is None
    assert detached.bill_id is None and detached.bill_period is None

    linked = ExpenseOut.model_validate(
        _out_record(inbox_item_id=uuid4(), bill_id=uuid4(), bill_period="2026-01")
    )
    assert isinstance(linked.inbox_item_id, UUID)
    assert isinstance(linked.bill_id, UUID) and linked.bill_period == "2026-01"


def test_out_wire_format_is_camel_case() -> None:
    linked = ExpenseOut.model_validate(
        _out_record(inbox_item_id=uuid4(), bill_id=uuid4(), bill_period="2026-01")
    )
    data = linked.model_dump(by_alias=True, mode="json")
    assert data["inboxItemId"] == str(linked.inbox_item_id)
    assert data["billId"] == str(linked.bill_id)
    assert data["billPeriod"] == "2026-01"


def test_update_json_schema_builds_without_warnings() -> None:
    # A MISSING default must not leak into or break the schema: FastAPI
    # builds it for /docs, and a warning here would spam every request.
    with warnings.catch_warnings():
        warnings.simplefilter("error")
        schemas = [
            ExpenseUpdate.model_json_schema(),
            ExpenseUpdate.model_json_schema(mode="serialization"),
            ExpenseCreate.model_json_schema(),
            ExpenseOut.model_json_schema(),
        ]
    update_schema = schemas[0]
    assert "paymentType" in update_schema["properties"]
    # The sentinel is invisible: no field advertises a default.
    assert "description" in update_schema["properties"]
    assert "default" not in update_schema["properties"]["description"]
