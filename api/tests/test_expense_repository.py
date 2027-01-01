"""Tests for the expense repository (real test database)."""

import asyncio
from datetime import date

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.bills.schemas import Currency, PaymentType
from app.expenses.repository import (
    ExpenseFilters,
    create_expense,
    delete_expense,
    get_expense,
    list_expenses,
    update_expense,
)
from app.expenses.schemas import ExpenseCategory, ExpenseCreate, ExpenseUpdate
from app.settings import Settings


def _engine(database: str):
    return create_async_engine(
        Settings(api_keys="test-suite", postgres_db=database).database_url
    )


async def _with_session(database: str, scenario):
    engine = _engine(database)
    try:
        async with AsyncSession(engine) as session:
            return await scenario(session)
    finally:
        await engine.dispose()


@pytest.fixture(autouse=True)
def _clean_tables(migrated_test_db: str):
    async def wipe(session: AsyncSession):
        await session.execute(text("DELETE FROM expenses"))
        await session.execute(text("DELETE FROM bills"))
        await session.commit()

    asyncio.run(_with_session(migrated_test_db, wipe))


def _create_data(**overrides) -> ExpenseCreate:
    payload = {
        "description": "Coffee",
        "amountCents": 6500,
        "currency": "MXN",
        "spentOn": "2026-01-05",
        **overrides,
    }
    return ExpenseCreate.model_validate(payload)


def _filters() -> ExpenseFilters:
    return ExpenseFilters(start=date(2026, 1, 1), end=date(2026, 1, 31))


def test_both_ends_of_the_range_are_included(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        await create_expense(session, _create_data(spentOn="2025-12-31"))
        await create_expense(session, _create_data(description="Tea", spentOn="2026-01-01"))
        await create_expense(session, _create_data(description="Taxi", spentOn="2026-01-31"))
        await create_expense(session, _create_data(description="Gym", spentOn="2026-02-01"))
        await session.commit()
        return [row.description for row in await list_expenses(session, _filters())]

    assert asyncio.run(_with_session(migrated_test_db, scenario)) == ["Taxi", "Tea"]


def test_filters_combine(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        await create_expense(session, _create_data(category="dining", paymentType="cash"))
        await create_expense(session, _create_data(category="groceries", paymentType="cash"))
        await create_expense(session, _create_data(currency="USD", category="dining"))
        await create_expense(
            session, _create_data(description="Bus", category="dining", paymentType="debit")
        )
        await session.commit()

        rows = await list_expenses(
            session,
            ExpenseFilters(
                start=date(2026, 1, 1),
                end=date(2026, 1, 31),
                currency=Currency.MXN,
                category=ExpenseCategory.DINING,
                payment_type=PaymentType.CASH,
            ),
        )
        return [row.description for row in rows]

    assert asyncio.run(_with_session(migrated_test_db, scenario)) == ["Coffee"]


def test_newest_day_comes_first(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        await create_expense(session, _create_data(spentOn="2026-01-10"))
        await create_expense(session, _create_data(description="Taxi", spentOn="2026-01-12"))
        await create_expense(session, _create_data(description="Tea", spentOn="2026-01-05"))
        await session.commit()  # each commit gets its own transaction timestamp,
        await create_expense(  # so same-day rows have distinct created_at values
            session, _create_data(description="Coffee 2", spentOn="2026-01-12")
        )
        await session.commit()
        await create_expense(
            session, _create_data(description="Bus", spentOn="2026-01-12")
        )
        await session.commit()

        return [
            row.description for row in await list_expenses(session, _filters())
        ]

    order = asyncio.run(_with_session(migrated_test_db, scenario))
    assert order == ["Bus", "Coffee 2", "Taxi", "Coffee", "Tea"]

    async def again(session: AsyncSession):
        # A second, fresh reading of the committed rows in the same order.
        return [row.description for row in await list_expenses(session, _filters())]

    assert asyncio.run(_with_session(migrated_test_db, again)) == order


def test_update_changes_only_sent_fields(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        expense = await create_expense(session, _create_data(category="dining", paymentType="cash"))
        await session.commit()

        patch = ExpenseUpdate.model_validate({"description": "  Tea  ", "note": "morning"})
        updated = await update_expense(session, expense, patch)

        assert updated.description == "Tea"
        assert updated.note == "morning"
        assert updated.amount_cents == 6500
        assert updated.currency == Currency.MXN
        assert updated.category == ExpenseCategory.DINING
        assert updated.payment_type == PaymentType.CASH
        assert updated.spent_on == date(2026, 1, 5)
        await session.commit()

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_update_can_clear_the_payment_type(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        expense = await create_expense(session, _create_data(paymentType="cash"))
        await session.commit()

        patch = ExpenseUpdate.model_validate({"paymentType": None})
        updated = await update_expense(session, expense, patch)

        assert updated.payment_type is None
        assert updated.description == "Coffee"  # unset fields are untouched
        await session.commit()

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_get_and_delete(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        created = await create_expense(session, _create_data())
        found = await get_expense(session, created.id)
        assert found.id == created.id

        await delete_expense(session, found)
        await session.commit()
        return await get_expense(session, created.id)

    assert asyncio.run(_with_session(migrated_test_db, scenario)) is None
