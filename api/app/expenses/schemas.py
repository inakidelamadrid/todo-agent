"""API schemas for expenses.

Frozen Pydantic models, snake_case internally, camelCase on the wire
(matching EPIC-002 §5.1). Categories and payment types are fixed in code,
like a bill's `line`.
"""

from datetime import date, datetime
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import MISSING, AfterValidator, ConfigDict, Field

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


# A field the caller did not send holds pydantic's `MISSING` sentinel,
# distinct from an explicit `null`: on update, only `payment_type`
# accepts `null`; any other field sent as `null` answers 422.
# Handlers must read changes with `model_dump(exclude_unset=True)`.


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
    """The same fields, all optional; absent fields hold the `MISSING` sentinel."""

    model_config = ConfigDict(extra="forbid")

    description: Annotated[str, AfterValidator(_strip), Field(min_length=1, max_length=120)] = MISSING
    amount_cents: Annotated[int, Field(ge=1, le=MAX_CENTS)] = MISSING
    currency: Currency = MISSING
    category: ExpenseCategory = MISSING
    payment_type: PaymentType | None = MISSING
    spent_on: date = MISSING
    note: Annotated[str, AfterValidator(_strip), Field(max_length=200)] = MISSING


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
