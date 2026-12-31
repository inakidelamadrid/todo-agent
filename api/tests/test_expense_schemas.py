"""Unit tests for expense schemas (no database)."""

import pytest
from pydantic import ValidationError

from app.bills.schemas import Line
from app.expenses.schemas import UNSET, ExpenseCategory, ExpenseCreate, ExpenseUpdate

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
    assert update.description is UNSET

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
