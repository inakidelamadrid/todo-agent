"""Tests for expense model constraints against the real test database."""

import asyncio
from datetime import date
from uuid import uuid4

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.bills.schemas import MAX_CENTS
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
        await session.execute(text("DELETE FROM bills"))  # cascades to payments
        await session.execute(text("DELETE FROM inbox_items"))
        await session.execute(text("DELETE FROM dumps"))
        await session.commit()

    asyncio.run(_with_session(migrated_test_db, wipe))


_EXPENSE_SQL = text(
    "INSERT INTO expenses (id, description, amount_cents, currency, category, spent_on, "
    "note, payment_type, inbox_item_id, bill_id, bill_period) "
    "VALUES (:id, :description, :amount_cents, :currency, :category, :spent_on, "
    ":note, :payment_type, :inbox_item_id, :bill_id, :bill_period)"
)
_SPENT_ON = date(2026, 1, 5)


def _expense_values(**overrides) -> dict:
    values = {
        "id": uuid4(),
        "note": "",
        "description": "Coffee",
        "amount_cents": 6500,
        "currency": "MXN",
        "category": "dining",
        "spent_on": _SPENT_ON,
        "payment_type": None,
        "inbox_item_id": None,
        "bill_id": None,
        "bill_period": None,
    }
    values.update(overrides)
    return values


async def _seed_bill_payment(session: AsyncSession):
    bill_id = uuid4()
    await session.execute(
        text(
            "INSERT INTO bills (id, name, note, line, currency, estimated_cents, due_day, "
            "recurrence, start_month) "
            "VALUES (:id, 'Electricity', '', 'utilities', 'MXN', 150000, 15, 'monthly', '2026-01')"
        ),
        {"id": bill_id},
    )
    await session.execute(
        text(
            "INSERT INTO payments (bill_id, period, actual_cents, paid_at) "
            "VALUES (:bill_id, '2026-01', 150500, :paid_at)"
        ),
        {"bill_id": bill_id, "paid_at": date(2026, 1, 14)},
    )
    return bill_id, "2026-01"


async def _seed_inbox_item(session: AsyncSession):
    dump_id = uuid4()
    item_id = uuid4()
    await session.execute(
        text(
            "INSERT INTO dumps (id, raw_text, source) VALUES (:id, 'coffee 65', 'telegram')"
        ),
        {"id": dump_id},
    )
    await session.execute(
        text(
            "INSERT INTO inbox_items (id, dump_id, type, status, summary, confidence) "
            "VALUES (:id, :dump_id, 'expense', 'new', 'Coffee', 'high')"
        ),
        {"id": item_id, "dump_id": dump_id},
    )
    return item_id


def test_two_expenses_for_one_inbox_item_are_refused(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        item_id = await _seed_inbox_item(session)
        await session.commit()

        await session.execute(_EXPENSE_SQL, _expense_values(inbox_item_id=item_id))
        await session.commit()

        with pytest.raises(IntegrityError):
            await session.execute(_EXPENSE_SQL, _expense_values(inbox_item_id=item_id))
            await session.commit()

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_two_expenses_for_one_bill_payment_are_refused(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        bill_id, period = await _seed_bill_payment(session)
        await session.commit()

        await session.execute(_EXPENSE_SQL, _expense_values(bill_id=bill_id, bill_period=period))
        await session.commit()

        with pytest.raises(IntegrityError):
            await session.execute(_EXPENSE_SQL, _expense_values(bill_id=bill_id, bill_period=period))
            await session.commit()

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_many_expenses_without_links_are_allowed(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        await session.execute(_EXPENSE_SQL, _expense_values(description="Coffee"))
        await session.execute(_EXPENSE_SQL, _expense_values(description="Groceries"))
        await session.execute(_EXPENSE_SQL, _expense_values(description="Taxi"))
        await session.commit()

        count = await session.execute(text("SELECT count(*) FROM expenses"))
        assert count.scalar_one() == 3

    asyncio.run(_with_session(migrated_test_db, scenario))


@pytest.mark.parametrize("side", ["bill_id", "bill_period"])
def test_half_a_bill_link_is_refused(migrated_test_db: str, side: str):
    async def scenario(session: AsyncSession):
        bill_id, period = await _seed_bill_payment(session)
        await session.commit()

        half = {"bill_id": bill_id} if side == "bill_id" else {"bill_period": period}

        with pytest.raises(IntegrityError):
            await session.execute(_EXPENSE_SQL, _expense_values(**half))
            await session.commit()

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_deleting_a_bill_keeps_its_expense_and_clears_both_columns(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        bill_id, period = await _seed_bill_payment(session)
        await session.commit()
        await session.execute(_EXPENSE_SQL, _expense_values(bill_id=bill_id, bill_period=period))
        await session.commit()

        await session.execute(text("DELETE FROM bills"))
        await session.commit()

        row = await session.execute(text("SELECT bill_id, bill_period FROM expenses"))
        assert row.one() == (None, None)
        count = await session.execute(text("SELECT count(*) FROM expenses"))
        assert count.scalar_one() == 1

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_unknown_category_is_refused(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        with pytest.raises(IntegrityError):
            await session.execute(_EXPENSE_SQL, _expense_values(category="luxury"))
            await session.commit()

    asyncio.run(_with_session(migrated_test_db, scenario))


@pytest.mark.parametrize("cents", [0, MAX_CENTS + 1])
def test_amount_out_of_range_is_refused(migrated_test_db: str, cents: int):
    async def scenario(session: AsyncSession):
        with pytest.raises(IntegrityError):
            await session.execute(_EXPENSE_SQL, _expense_values(amount_cents=cents))
            await session.commit()

    asyncio.run(_with_session(migrated_test_db, scenario))


def test_unknown_currency_is_refused(migrated_test_db: str):
    async def scenario(session: AsyncSession):
        with pytest.raises(IntegrityError):
            await session.execute(_EXPENSE_SQL, _expense_values(currency="EUR"))
            await session.commit()

    asyncio.run(_with_session(migrated_test_db, scenario))
