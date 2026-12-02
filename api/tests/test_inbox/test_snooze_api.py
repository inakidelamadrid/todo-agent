"""Integration tests for /inbox snooze (BE-099)."""

import asyncio
from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.inbox.parser import get_parser
from app.inbox.parsers.fake import fake_parser
from app.inbox.schemas import (
    Confidence,
    ItemType,
    TaskCandidate,
)
from app.settings import Settings
from tests.conftest import KEY_ONE

AUTH = {"X-API-Key": KEY_ONE}
DUMP = {"rawText": "call dentist", "source": "web"}


@pytest.fixture(autouse=True)
def _clean_inbox(migrated_test_db: str) -> None:
    from tests.conftest import _admin_exec

    settings = Settings(api_keys="test-suite")
    asyncio.run(_admin_exec(settings, "DELETE FROM inbox_items", database=migrated_test_db))
    asyncio.run(_admin_exec(settings, "DELETE FROM dumps", database=migrated_test_db))


def _create_item(client: TestClient, candidate):
    client.app.dependency_overrides[get_parser] = lambda: fake_parser(candidate)
    items = client.post("/inbox/dumps", json=DUMP, headers=AUTH).json()
    return items[0]


def test_snooze_tomorrow_hides_from_inbox(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(
            type=ItemType.TASK,
            summary="Call dentist",
            confidence=Confidence.HIGH,
        ),
    )

    response = db_client.post(
        f"/inbox/{item['id']}/snooze",
        json={"option": "tomorrow"},
        headers=AUTH,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "snoozed"
    assert body["snoozedUntil"] is not None

    list_response = db_client.get("/inbox", headers=AUTH)
    assert list_response.json() == []


def test_snooze_later_today_then_reappears(db_client: TestClient, monkeypatch, migrated_test_db: str) -> None:
    from datetime import date

    from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

    from app.inbox.models import InboxItem
    from app.settings import Settings

    item = _create_item(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH),
    )

    # Snooze until tomorrow (in router's real now). Then manually back-date
    # the snoozed_until column to yesterday so the repository query shows it.
    response = db_client.post(
        f"/inbox/{item['id']}/snooze",
        json={"option": "tomorrow"},
        headers=AUTH,
    )
    assert response.status_code == 200

    async def _backdate():
        engine = create_async_engine(
            Settings(api_keys="test-suite", postgres_db=migrated_test_db).database_url
        )
        async with AsyncSession(engine, expire_on_commit=False) as session:
            row = await session.get(InboxItem, item["id"])
            assert row is not None
            row.snoozed_until = date(2020, 1, 1)
            await session.commit()
        await engine.dispose()

    asyncio.run(_backdate())

    list_response = db_client.get("/inbox", headers=AUTH)
    assert len(list_response.json()) == 1


def test_snooze_date_option_422_for_today(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH),
    )
    response = db_client.post(
        f"/inbox/{item['id']}/snooze",
        json={"option": "date", "date": str(date.today())},
        headers=AUTH,
    )
    assert response.status_code == 422


def test_snooze_accepted_or_discarded_409(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH),
    )
    assert db_client.post(f"/inbox/{item['id']}/accept", headers=AUTH).status_code == 200

    response = db_client.post(
        f"/inbox/{item['id']}/snooze",
        json={"option": "tomorrow"},
        headers=AUTH,
    )
    assert response.status_code == 409


def test_snooze_requires_credentials(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH),
    )
    assert db_client.post(f"/inbox/{item['id']}/snooze", json={"option": "tomorrow"}).status_code == 401
    assert (
        db_client.post(
            f"/inbox/{item['id']}/snooze",
            json={"option": "tomorrow"},
            headers={"X-API-Key": "wrong"},
        ).status_code
        == 401
    )
