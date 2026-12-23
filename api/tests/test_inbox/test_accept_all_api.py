"""Integration tests for /inbox/accept-all (BE-100)."""

import asyncio
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from app.inbox import router as inbox_routes
from app.inbox.parser import get_parser
from app.inbox.parsers.fake import fake_parser
from app.inbox.schemas import (
    Confidence,
    ItemType,
    NoteCandidate,
    ReminderCandidate,
    TaskCandidate,
)
from app.settings import Settings
from tests.conftest import KEY_ONE

AUTH = {"X-API-Key": KEY_ONE}
DUMP = {"rawText": "mixed", "source": "web"}


@pytest.fixture(autouse=True)
def _clean_inbox(migrated_test_db: str) -> None:
    from tests.conftest import _admin_exec

    settings = Settings(api_keys="test-suite")
    asyncio.run(_admin_exec(settings, "DELETE FROM inbox_items", database=migrated_test_db))
    asyncio.run(_admin_exec(settings, "DELETE FROM dumps", database=migrated_test_db))


def _create_items(client: TestClient, *candidates):
    client.app.dependency_overrides[get_parser] = lambda: fake_parser(*candidates)
    return client.post("/inbox/dumps", json=DUMP, headers=AUTH).json()


def test_accept_all_takes_only_confident_tasks_and_reminders(db_client: TestClient) -> None:
    items = _create_items(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="High task", confidence=Confidence.HIGH),
        TaskCandidate(type=ItemType.TASK, summary="Low task", confidence=Confidence.LOW),
        ReminderCandidate(type=ItemType.REMINDER, summary="High reminder", do_date="2026-12-01", confidence=Confidence.HIGH),
        NoteCandidate(type=ItemType.NOTE, summary="Note", body="Body"),
    )
    assert len(items) == 4

    response = db_client.post("/inbox/accept-all?minConfidence=0.8", headers=AUTH)
    assert response.status_code == 200
    body = response.json()
    assert len(body["accepted"]) == 2
    assert body["skipped"] == 2
    titles = {db_client.get(f"/tasks/{entry['taskId']}", headers=AUTH).json()["title"] for entry in body["accepted"]}
    assert titles == {"High task", "High reminder"}


def test_accept_all_default_threshold(db_client: TestClient) -> None:
    items = _create_items(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Medium task", confidence=Confidence.MEDIUM),
        TaskCandidate(type=ItemType.TASK, summary="High task", confidence=Confidence.HIGH),
    )

    response = db_client.post("/inbox/accept-all", headers=AUTH)
    assert response.status_code == 200
    body = response.json()
    assert len(body["accepted"]) == 1
    assert body["accepted"][0]["itemId"] == items[1]["id"]


def test_accept_all_bad_threshold_422(db_client: TestClient) -> None:
    response = db_client.post("/inbox/accept-all?minConfidence=1.5", headers=AUTH)
    assert response.status_code == 422

    response = db_client.post("/inbox/accept-all?minConfidence=-0.1", headers=AUTH)
    assert response.status_code == 422


def test_accept_all_nothing_qualifies(db_client: TestClient) -> None:
    _create_items(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Low task", confidence=Confidence.LOW),
        NoteCandidate(type=ItemType.NOTE, summary="Note", body="Body"),
    )

    response = db_client.post("/inbox/accept-all", headers=AUTH)
    assert response.status_code == 200
    body = response.json()
    assert body["accepted"] == []
    assert body["skipped"] == 2


def test_accept_all_skips_item_snoozed_for_later_today(
    db_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    now = datetime(2026, 12, 1, 15, 0, tzinfo=UTC)  # 09:00 in Mexico City
    monkeypatch.setattr(inbox_routes, "_today", lambda: now)
    items = _create_items(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Later", confidence=Confidence.HIGH),
    )
    response = db_client.post(
        f"/inbox/{items[0]['id']}/snooze",
        json={"option": "later-today"},
        headers=AUTH,
    )
    assert response.status_code == 200

    later = datetime(2026, 12, 1, 15, 1, tzinfo=UTC)
    monkeypatch.setattr(inbox_routes, "_today", lambda: later)
    response = db_client.post("/inbox/accept-all", headers=AUTH)

    assert response.status_code == 200
    assert response.json() == {"accepted": [], "skipped": 0}
    assert db_client.get("/inbox", headers=AUTH).json() == []


def test_accept_all_requires_credentials(db_client: TestClient) -> None:
    assert db_client.post("/inbox/accept-all").status_code == 401
    assert db_client.post("/inbox/accept-all", headers={"X-API-Key": "wrong"}).status_code == 401
