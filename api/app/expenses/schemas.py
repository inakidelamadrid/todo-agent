"""API schemas for expenses.

Frozen Pydantic models, snake_case internally, camelCase on the wire
(matching EPIC-002 §5.1). Categories and payment types are fixed in code,
like a bill's `line`.
"""

from datetime import date, datetime
from enum import StrEnum
from typing import Annotated, Any
from uuid import UUID

from pydantic import AfterValidator, ConfigDict, Field

from app.bills.schemas import (
    MAX_CENTS,
    Currency,
    Line,
    PaymentType,
    _CamelModel,
    _strip,
)


class ExpenseCategory(StrEnum):
    """One fixed list (EPIC-002 §5.1); a bill's `line` is its expense's category."""

    GROCERIES = "groceries"
    DINING = "dining"
    TRANSPORT = "transport"
    FUEL = "fuel"
    HEALTH = "health"
    KIDS = "kids"
    HOME = "home"
    PERSONAL_CARE = "personal-care"
    ENTERTAINMENT = "entertainment"
    SHOPPING = "shopping"
    TRAVEL = "travel"
    GIFTS = "gifts"
    EDUCATION = "education"
    OTHER = "other"
    # Shared with bills, kept in sync with `Line`.
    UTILITIES = Line.UTILITIES
    TELECOM = Line.TELECOM
    STREAMING = Line.STREAMING
    SOFTWARE = Line.SOFTWARE


class _Unset:
    """Sentinel for a field the caller did not send.

    Distinct from an explicit `null`: on update, only `payment_type`
    accepts `null`; any other field sent as `null` answers 422.
    """

    def __repr__(self) -> str:  # pragma: no cover
        return "UNSET"


UNSET: Any = _Unset()


class ExpenseCreate(_CamelModel):
    """A parsed, trusted expense: JSON in, defaults filled."""

    model_config = ConfigDict(extra="forbid")

    description: Annotated[str, AfterValidator(_strip), Field(min_length=1, max_length=120)]
    amount_cents: Annotated[int, Field(ge=1, le=MAX_CENTS)]
    currency: Currency
    category: ExpenseCategory = ExpenseCategory.OTHER
    payment_type: PaymentType | None = None
    spent_on: date
    note: Annotated[str, AfterValidator(_strip), Field(max_length=200)] = ""


class ExpenseUpdate(_CamelModel):
    """The same fields, all optional; absent is sentinel `UNSET`."""

    model_config = ConfigDict(extra="forbid")

    description: Annotated[str, AfterValidator(_strip), Field(min_length=1, max_length=120)] = UNSET
    amount_cents: Annotated[int, Field(ge=1, le=MAX_CENTS)] = UNSET
    currency: Currency = UNSET
    category: ExpenseCategory = UNSET
    payment_type: PaymentType | None = UNSET
    spent_on: date = UNSET
    note: Annotated[str, AfterValidator(_strip), Field(max_length=200)] = UNSET


class ExpenseOut(_CamelModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    description: Annotated[str, Field(max_length=120)]
    amount_cents: Annotated[int, Field(ge=1, le=MAX_CENTS)]
    currency: Currency
    category: ExpenseCategory
    payment_type: PaymentType | None
    spent_on: date
    note: Annotated[str, Field(max_length=200)]
    inbox_item_id: UUID | None
    bill_id: UUID | None
    bill_period: str | None
    created_at: datetime
    updated_at: datetime
