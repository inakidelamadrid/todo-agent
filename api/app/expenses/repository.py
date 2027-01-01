"""Async persistence for expenses.

Functions take a session and do exactly one thing. No HTTP, no FastAPI.
"""

from dataclasses import dataclass
from datetime import date
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.bills.schemas import Currency, PaymentType
from app.expenses.models import Expense
from app.expenses.schemas import ExpenseCategory, ExpenseCreate, ExpenseUpdate


@dataclass(frozen=True)
class ExpenseFilters:
    start: date  # inclusive
    end: date  # inclusive
    currency: Currency | None = None
    category: ExpenseCategory | None = None
    payment_type: PaymentType | None = None


_ORDER = (Expense.spent_on.desc(), Expense.created_at.desc(), Expense.id)


async def create_expense(
    session: AsyncSession,
    data: ExpenseCreate,
    *,
    inbox_item_id: UUID | None = None,
) -> Expense:
    expense = Expense(**data.model_dump(), inbox_item_id=inbox_item_id)
    session.add(expense)
    await session.flush()
    return expense


async def list_expenses(session: AsyncSession, filters: ExpenseFilters) -> list[Expense]:
    """Newest first: spent_on, then created_at, then id, so order never flips."""
    stmt = (
        select(Expense)
        .where(Expense.spent_on >= filters.start, Expense.spent_on <= filters.end)
        .order_by(*_ORDER)
    )
    if filters.currency is not None:
        stmt = stmt.where(Expense.currency == filters.currency)
    if filters.category is not None:
        stmt = stmt.where(Expense.category == filters.category)
    if filters.payment_type is not None:
        stmt = stmt.where(Expense.payment_type == filters.payment_type)
    return list((await session.scalars(stmt)).all())


async def get_expense(session: AsyncSession, expense_id: UUID) -> Expense | None:
    return await session.get(Expense, expense_id)


async def update_expense(
    session: AsyncSession, expense: Expense, patch: ExpenseUpdate
) -> Expense:
    for field, value in patch.model_dump(exclude_unset=True).items():
        setattr(expense, field, value)
    await session.flush()
    await session.refresh(expense)  # reload server-side onupdate columns (updated_at)
    return expense


async def delete_expense(session: AsyncSession, expense: Expense) -> None:
    await session.delete(expense)
