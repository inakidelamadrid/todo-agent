"""Integration tests for /expenses against real Postgres.

Each xdist worker runs against its own migrated database (see conftest).
The clock is pinned through ``app.expenses.router._now_utc``.
"""

from datetime import date, datetime
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from tests.conftest import KEY_ONE

AUTH = {"X-API-Key": KEY_ONE}

EXPENSE = {
    "description": "Coffee",
    "amountCents": 6500,
    "currency": "MXN",
    "spentOn": "2026-06-10",
}


@pytest.fixture(autouse=True)
def _clean_tables(migrated_test_db: str) -> None:
    from asyncio import run

    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import create_async_engine

    from app.settings import Settings

    async def wipe() -> None:
        engine = create_async_engine(
            Settings(api_keys="test-suite", postgres_db=migrated_test_db).database_url
        )
        try:
            async with engine.begin() as conn:
                for statement in (
                    "DELETE FROM expenses",
                    "DELETE FROM bills",  # cascades to payments
                    "DELETE FROM inbox_items",
                    "DELETE FROM dumps",
                ):
                    await conn.execute(text(statement))
        finally:
            await engine.dispose()

    run(wipe())


def _pin_now(monkeypatch: pytest.MonkeyPatch, iso: str) -> None:
    """The given UTC moment becomes 'now' (Mexico City math stays real)."""
    from app.expenses import router

    monkeypatch.setattr(router, "_now_utc", lambda: datetime.fromisoformat(iso))


def _sql_expense(client: TestClient, spent_on: date, description: str) -> None:
    """One expense row the way the database sees it, bypassing the API."""
    import asyncio

    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

    from app.settings import Settings

    async def insert() -> None:
        engine = create_async_engine(
            Settings(api_keys="test-suite", postgres_db=client._db_name).database_url
        )
        try:
            async with AsyncSession(engine) as session:
                await session.execute(
                    text(
                        "INSERT INTO expenses (id, description, amount_cents, currency, "
                        "category, spent_on, note, payment_type) "
                        "VALUES (:id, :description, 6500, 'MXN', 'other', :spent_on, '', null)"
                    ),
                    {"id": str(uuid4()), "description": description, "spent_on": spent_on},
                )
                await session.commit()
        finally:
            await engine.dispose()

    asyncio.run(insert())


def _create(client: TestClient, **overrides) -> dict:
    """Create one expense over the API."""
    response = client.post(
        "/expenses", json={**EXPENSE, **overrides}, headers=AUTH
    )
    assert response.status_code == 201, response.text
    return response.json()


# --------------------------------------------------------------------------
# Create and read
# --------------------------------------------------------------------------


def test_create_returns_201_location_and_camel_case(db_client: TestClient, monkeypatch) -> None:
    _pin_now(monkeypatch, "2026-06-11T12:00:00+00:00")
    response = db_client.post("/expenses", json=EXPENSE, headers=AUTH)

    assert response.status_code == 201
    assert response.headers["Location"].startswith("/expenses/")
    body = response.json()
    assert body == {
        "id": body["id"],
        "description": "Coffee",
        "amountCents": 6500,
        "currency": "MXN",
        "category": "other",
        "paymentType": None,
        "spentOn": "2026-06-10",
        "note": "",
        "inboxItemId": None,
        "billId": None,
        "billPeriod": None,
        "createdAt": body["createdAt"],
        "updatedAt": body["updatedAt"],
    }


def test_unknown_field_is_422(db_client: TestClient) -> None:
    response = db_client.post(
        "/expenses", json={**EXPENSE, "bogus": 1}, headers=AUTH
    )
    assert response.status_code == 422


def test_list_defaults_to_the_current_month(db_client: TestClient, monkeypatch) -> None:
    _pin_now(monkeypatch, "2026-06-15T12:00:00+00:00")
    _create(db_client, spentOn="2026-06-10", description="June coffee")
    _create(db_client, spentOn="2026-05-31", description="May coffee")
    # The future is refused over the wire, so seed July straight into the database.
    _sql_expense(db_client, date(2026, 7, 1), "July coffee")

    response = db_client.get("/expenses", headers=AUTH)

    assert response.status_code == 200
    assert [row["description"] for row in response.json()] == ["June coffee"]


def test_from_without_to_is_422(db_client: TestClient, monkeypatch) -> None:
    _pin_now(monkeypatch, "2026-06-15T12:00:00+00:00")
    response = db_client.get("/expenses", params={"from": "2026-06-01"}, headers=AUTH)
    assert response.status_code == 422

    response = db_client.get("/expenses", params={"to": "2026-06-30"}, headers=AUTH)
    assert response.status_code == 422


def test_both_ends_of_the_range_are_in_over_the_wire(db_client: TestClient, monkeypatch) -> None:
    _pin_now(monkeypatch, "2026-06-15T12:00:00+00:00")
    _create(db_client, spentOn="2026-01-01", description="New Year")
    _create(db_client, spentOn="2026-01-31", description="Month end")
    _create(db_client, spentOn="2026-02-01", description="February")

    response = db_client.get(
        "/expenses", params={"from": "2026-01-01", "to": "2026-01-31"}, headers=AUTH
    )
    assert [row["description"] for row in response.json()] == ["Month end", "New Year"]


def test_newest_comes_first(db_client: TestClient, monkeypatch) -> None:
    _pin_now(monkeypatch, "2026-06-15T12:00:00+00:00")
    _create(db_client, spentOn="2026-06-10", description="Older")
    _create(db_client, spentOn="2026-06-12", description="Newer")

    response = db_client.get("/expenses", headers=AUTH)
    assert [row["description"] for row in response.json()] == ["Newer", "Older"]


def test_future_spent_on_is_422_on_that_field(db_client: TestClient, monkeypatch) -> None:
    _pin_now(monkeypatch, "2026-06-15T12:00:00+00:00")
    response = db_client.post(
        "/expenses", json={**EXPENSE, "spentOn": "2026-06-16"}, headers=AUTH
    )
    assert response.status_code == 422
    assert any(e["loc"] == ["body", "spentOn"] for e in response.json()["detail"])


def test_today_in_mexico_city_is_allowed_when_utc_is_already_tomorrow(
    db_client: TestClient, monkeypatch
) -> None:
    # 2026-06-16 05:00 UTC is 23:00 on June 15 in Mexico City (no DST since 2022).
    _pin_now(monkeypatch, "2026-06-16T05:00:00+00:00")
    response = db_client.post(
        "/expenses", json={**EXPENSE, "spentOn": "2026-06-15"}, headers=AUTH
    )
    assert response.status_code == 201

    # …but June 16 is still the future for the form.
    response = db_client.post(
        "/expenses", json={**EXPENSE, "spentOn": "2026-06-16"}, headers=AUTH
    )
    assert response.status_code == 422


# --------------------------------------------------------------------------
# Patch and delete
# --------------------------------------------------------------------------


def test_update_changes_only_sent_fields(db_client: TestClient, monkeypatch) -> None:
    _pin_now(monkeypatch, "2026-06-15T12:00:00+00:00")
    created = _create(db_client, paymentType="cash")

    response = db_client.patch(
        f"/expenses/{created['id']}",
        json={"description": "  Tea  ", "paymentType": None},
        headers=AUTH,
    )
    body = response.json()
    assert response.status_code == 200
    assert body["description"] == "Tea"
    assert body["paymentType"] is None
    assert body["amountCents"] == 6500  # unset fields are untouched
    assert body["currency"] == "MXN"
    assert body["spentOn"] == "2026-06-10"


def test_update_and_delete_a_missing_expense_are_404(db_client: TestClient) -> None:
    expense_id = str(uuid4())
    assert (
        db_client.get(f"/expenses/{expense_id}", headers=AUTH).status_code == 404
    )
    assert (
        db_client.patch(
            f"/expenses/{expense_id}", json={"note": "x"}, headers=AUTH
        ).status_code
        == 404
    )
    assert (
        db_client.delete(f"/expenses/{expense_id}", headers=AUTH).status_code == 404
    )


# --------------------------------------------------------------------------
# A bill's expense (link seeded straight into the database)
# --------------------------------------------------------------------------


def _seed_bill_expense(client: TestClient) -> dict:
    """A bill payment and its expense, the way BE-145 will create them."""
    import asyncio

    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

    from app.settings import Settings

    bill_id, expense_id = str(uuid4()), str(uuid4())

    async def seed() -> None:
        engine = create_async_engine(
            Settings(api_keys="test-suite", postgres_db=client._db_name).database_url
        )
        try:
            async with AsyncSession(engine) as session:
                await session.execute(
                    text(
                        "INSERT INTO bills (id, name, note, line, currency, "
                        "estimated_cents, due_day, recurrence, start_month) "
                        "VALUES (:bill_id, 'Electricity', '', 'utilities', 'MXN', "
                        "150000, 15, 'monthly', '2026-06')"
                    ),
                    {"bill_id": bill_id},
                )
                await session.execute(
                    text(
                        "INSERT INTO payments (bill_id, period, actual_cents, paid_at) "
                        "VALUES (:bill_id, '2026-06', 150500, :paid_at)"
                    ),
                    {"bill_id": bill_id, "paid_at": date(2026, 6, 14)},
                )
                await session.execute(
                    text(
                        "INSERT INTO expenses (id, description, amount_cents, currency, "
                        "category, spent_on, note, payment_type, bill_id, bill_period) "
                        "VALUES (:id, 'Electricity', 150500, 'MXN', 'utilities', "
                        ":spent_on, '', null, :bill_id, '2026-06')"
                    ),
                    {"id": expense_id, "spent_on": date(2026, 6, 14), "bill_id": bill_id},
                )
                await session.commit()
        finally:
            await engine.dispose()

    asyncio.run(seed())
    return {"bill_id": bill_id, "expense_id": expense_id}


def test_bill_expense_note_can_be_edited(db_client: TestClient, monkeypatch) -> None:
    _pin_now(monkeypatch, "2026-06-15T12:00:00+00:00")
    seeded = _seed_bill_expense(db_client)

    response = db_client.patch(
        f"/expenses/{seeded['expense_id']}", json={"note": "CFE"}, headers=AUTH
    )
    body = response.json()
    assert response.status_code == 200
    assert body["note"] == "CFE"
    assert body["billId"] == seeded["bill_id"]
    assert body["billPeriod"] == "2026-06"


def test_bill_expense_note_plus_amount_is_409(db_client: TestClient, monkeypatch) -> None:
    """The mixed case the reviewer feared: even a valid note is refused when mixed."""
    _pin_now(monkeypatch, "2026-06-15T12:00:00+00:00")
    seeded = _seed_bill_expense(db_client)

    response = db_client.patch(
        f"/expenses/{seeded['expense_id']}",
        json={"note": "CFE", "amountCents": 9999},
        headers=AUTH,
    )
    assert response.status_code == 409
    assert response.json() == {
        "detail": "This expense comes from a bill. Change or undo the payment in Bills."
    }


def test_plain_expense_accepts_an_empty_patch(db_client: TestClient, monkeypatch) -> None:
    _pin_now(monkeypatch, "2026-06-15T12:00:00+00:00")
    created = _create(db_client)

    response = db_client.patch(f"/expenses/{created['id']}", json={}, headers=AUTH)
    body = response.json()
    assert response.status_code == 200
    assert body["description"] == "Coffee"
    assert body["amountCents"] == 6500
    assert body["category"] == "other"


def test_bill_expense_amount_and_delete_are_409(db_client: TestClient, monkeypatch) -> None:
    _pin_now(monkeypatch, "2026-06-15T12:00:00+00:00")
    seeded = _seed_bill_expense(db_client)
    conflict = "This expense comes from a bill. Change or undo the payment in Bills."

    response = db_client.patch(
        f"/expenses/{seeded['expense_id']}",
        json={"amountCents": 9999},
        headers=AUTH,
    )
    assert response.status_code == 409
    assert response.json() == {"detail": conflict}

    response = db_client.delete(f"/expenses/{seeded['expense_id']}", headers=AUTH)
    assert response.status_code == 409
    assert response.json() == {"detail": conflict}

    # An empty patch changes nothing, so it is allowed even here.
    assert (
        db_client.patch(f"/expenses/{seeded['expense_id']}", json={}, headers=AUTH).status_code
        == 200
    )


# --------------------------------------------------------------------------
# Security
# --------------------------------------------------------------------------


def test_missing_and_wrong_key_are_401(make_client) -> None:
    app_client = make_client(f"{KEY_ONE},other-key")
    expense_id = str(uuid4())
    for headers in ({}, {"X-API-Key": "nope"}):
        assert app_client.get(
            "/expenses", params={"from": "2026-01-01", "to": "2026-01-31"}, headers=headers
        ).status_code == 401
        assert (
            app_client.post("/expenses", json=EXPENSE, headers=headers).status_code == 401
        )
        for method in ("get", "patch", "delete"):
            call = getattr(app_client, method)
            assert call(f"/expenses/{expense_id}", headers=headers).status_code == 401
