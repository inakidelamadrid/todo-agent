"""Protected /expenses routes.

Thin layer: check the pure rules → repository → schema. Mounted with
``dependencies=[Depends(require_principal)]`` in ``app/main.py``.
"""

from datetime import UTC, date, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import MISSING
from sqlalchemy.ext.asyncio import AsyncSession

from app.bills.schemas import Currency, PaymentType
from app.db import get_session
from app.expenses import repository
from app.expenses.domain import (
    bill_edit_refused,
    is_bill_expense,
    month_range,
    range_problem,
)
from app.expenses.models import Expense
from app.expenses.repository import ExpenseFilters
from app.expenses.schemas import (
    ExpenseCategory,
    ExpenseCreate,
    ExpenseOut,
    ExpenseUpdate,
)
from app.inbox.domain import today_in

Session = Annotated[AsyncSession, Depends(get_session)]

expenses_router = APIRouter(prefix="/expenses", tags=["expenses"])

_MEXICO_CITY_TZ = "America/Mexico_City"
def _bill_conflict() -> HTTPException:
    """A fresh exception per raise, like the other error factories."""
    return HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="This expense comes from a bill. Change or undo the payment in Bills.",
    )


def _now_utc() -> datetime:
    """Pin the clock here; tests monkeypatch it."""
    return datetime.now(UTC)


def _today_in_mexico_city() -> date:
    return today_in(_MEXICO_CITY_TZ, _now_utc())


def _not_found() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found"
    )


async def _expense_or_404(session: AsyncSession, expense_id: UUID) -> Expense:
    expense = await repository.get_expense(session, expense_id)
    if expense is None:
        raise _not_found()
    return expense


def _future_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail=[
            {
                "type": "value_error",
                "loc": ["body", "spentOn"],
                "msg": "must not be in the future",
            }
        ],
    )


def _range(from_: date | None, to: date | None) -> tuple[date, date]:
    """Both ends together, else the current month in Mexico City."""
    if (from_ is None) != (to is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="from and to go together",
        )
    if from_ is None or to is None:
        return month_range(_today_in_mexico_city())
    message = range_problem(from_, to)
    if message is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=message
        )
    return from_, to


@expenses_router.get("", response_model=list[ExpenseOut], summary="List expenses")
async def list_expenses(
    session: Session,
    from_: Annotated[date | None, Query(alias="from")] = None,
    to: Annotated[date | None, Query(alias="to")] = None,
    category: Annotated[ExpenseCategory | None, Query()] = None,
    payment_type: Annotated[PaymentType | None, Query(alias="paymentType")] = None,
    currency: Annotated[Currency | None, Query()] = None,
) -> list[Expense]:
    start, end = _range(from_, to)
    return await repository.list_expenses(
        session,
        ExpenseFilters(
            start=start,
            end=end,
            currency=currency,
            category=category,
            payment_type=payment_type,
        ),
    )


@expenses_router.post(
    "", status_code=status.HTTP_201_CREATED, summary="Create an expense"
)
async def create_expense(
    session: Session, data: ExpenseCreate, response: Response
) -> ExpenseOut:
    if data.spent_on > _today_in_mexico_city():
        raise _future_error()
    expense = await repository.create_expense(session, data)
    response.headers["Location"] = f"/expenses/{expense.id}"
    return ExpenseOut.model_validate(expense)


@expenses_router.get(
    "/{expense_id}", response_model=ExpenseOut, summary="Read an expense"
)
async def get_expense(session: Session, expense_id: UUID) -> ExpenseOut:
    return ExpenseOut.model_validate(await _expense_or_404(session, expense_id))


@expenses_router.patch(
    "/{expense_id}", response_model=ExpenseOut, summary="Change an expense"
)
async def update_expense(
    session: Session, expense_id: UUID, patch: ExpenseUpdate
) -> ExpenseOut:
    expense = await _expense_or_404(session, expense_id)
    changed = frozenset(patch.model_fields_set)
    if bill_edit_refused(is_bill_expense(expense), changed):
        raise _bill_conflict()
    # An unchanged date is never re-checked (absent is the MISSING sentinel,
    # distinct from an explicit `null`, which the schema already refused).
    if patch.spent_on is not MISSING and patch.spent_on > _today_in_mexico_city():
        raise _future_error()
    return ExpenseOut.model_validate(
        await repository.update_expense(session, expense, patch)
    )


@expenses_router.delete(
    "/{expense_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an expense",
)
async def delete_expense(session: Session, expense_id: UUID) -> None:
    expense = await _expense_or_404(session, expense_id)
    if is_bill_expense(expense):
        raise _bill_conflict()
    await repository.delete_expense(session, expense)
