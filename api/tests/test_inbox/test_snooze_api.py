"""Integration tests for /inbox snooze (BE-099)."""

import asyncio
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app.inbox import router as inbox_routes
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
APP_TZ = ZoneInfo("America/Mexico_City")


@pytest.fixture(autouse=True)
def _clean_inbox(migrated_test_db: str) -> None:
    from tests.conftest import _admin_exec

    settings = Settings(api_keys="test-suite")
    asyncio.run(
        _admin_exec(settings, "DELETE FROM inbox_items", database=migrated_test_db)
    )
    asyncio.run(_admin_exec(settings, "DELETE FROM dumps", database=migrated_test_db))


def _create_item(client: TestClient, candidate):
    client.app.dependency_overrides[get_parser] = lambda: fake_parser(candidate)
    items = client.post("/inbox/dumps", json=DUMP, headers=AUTH).json()
    return items[0]


def _until(response) -> datetime:
    return datetime.fromisoformat(response.json()["snoozedUntil"])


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


def test_later_today_in_the_morning_hides_item_for_three_hours(
    db_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    now = datetime(2026, 12, 1, 15, 0, tzinfo=UTC)  # 09:00 in Mexico City
    monkeypatch.setattr(inbox_routes, "_today", lambda: now)
    item = _create_item(
        db_client,
        TaskCandidate(
            type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH
        ),
    )

    response = db_client.post(
        f"/inbox/{item['id']}/snooze", json={"option": "later-today"}, headers=AUTH
    )

    assert response.status_code == 200
    assert _until(response) == now + timedelta(hours=3)
    monkeypatch.setattr(inbox_routes, "_today", lambda: now + timedelta(minutes=1))
    assert db_client.get("/inbox", headers=AUTH).json() == []
    monkeypatch.setattr(inbox_routes, "_today", lambda: now + timedelta(hours=3))
    assert [
        visible["id"] for visible in db_client.get("/inbox", headers=AUTH).json()
    ] == [item["id"]]


def test_later_today_in_the_afternoon_returns_the_same_day(
    db_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    now = datetime(2026, 12, 1, 21, 0, tzinfo=UTC)  # 15:00 in Mexico City
    monkeypatch.setattr(inbox_routes, "_today", lambda: now)
    item = _create_item(
        db_client,
        TaskCandidate(
            type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH
        ),
    )

    response = db_client.post(
        f"/inbox/{item['id']}/snooze", json={"option": "later-today"}, headers=AUTH
    )

    assert response.status_code == 200
    until = _until(response)
    assert until == datetime(2026, 12, 2, 0, 0, tzinfo=UTC)
    assert until.astimezone(APP_TZ) == datetime(2026, 12, 1, 18, 0, tzinfo=APP_TZ)
    monkeypatch.setattr(inbox_routes, "_today", lambda: until)
    assert [
        visible["id"] for visible in db_client.get("/inbox", headers=AUTH).json()
    ] == [item["id"]]


def test_tomorrow_returns_at_8am_not_midnight(
    db_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    now = datetime(2026, 12, 1, 15, 0, tzinfo=UTC)
    monkeypatch.setattr(inbox_routes, "_today", lambda: now)
    item = _create_item(
        db_client,
        TaskCandidate(
            type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH
        ),
    )

    response = db_client.post(
        f"/inbox/{item['id']}/snooze", json={"option": "tomorrow"}, headers=AUTH
    )

    assert response.status_code == 200
    until = _until(response)
    assert until == datetime(2026, 12, 2, 14, 0, tzinfo=UTC)
    assert until.astimezone(APP_TZ) == datetime(2026, 12, 2, 8, 0, tzinfo=APP_TZ)
    monkeypatch.setattr(inbox_routes, "_today", lambda: until - timedelta(minutes=1))
    assert db_client.get("/inbox", headers=AUTH).json() == []
    monkeypatch.setattr(inbox_routes, "_today", lambda: until)
    assert [
        visible["id"] for visible in db_client.get("/inbox", headers=AUTH).json()
    ] == [item["id"]]


def test_snooze_date_option_422_for_today(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(
            type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH
        ),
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
        TaskCandidate(
            type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH
        ),
    )
    assert (
        db_client.post(f"/inbox/{item['id']}/accept", headers=AUTH).status_code == 200
    )

    response = db_client.post(
        f"/inbox/{item['id']}/snooze",
        json={"option": "tomorrow"},
        headers=AUTH,
    )
    assert response.status_code == 409


def test_snooze_requires_credentials(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(
            type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH
        ),
    )
    assert (
        db_client.post(
            f"/inbox/{item['id']}/snooze", json={"option": "tomorrow"}
        ).status_code
        == 401
    )
    assert (
        db_client.post(
            f"/inbox/{item['id']}/snooze",
            json={"option": "tomorrow"},
            headers={"X-API-Key": "wrong"},
        ).status_code
        == 401
    )
