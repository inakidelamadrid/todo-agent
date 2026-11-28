"""Integration tests for /inbox accept and discard (BE-098)."""

import asyncio

import pytest
from fastapi.testclient import TestClient

from app.inbox.parser import get_parser
from app.inbox.parsers.fake import fake_parser
from app.inbox.schemas import (
    Confidence,
    Energy,
    ExpenseCandidate,
    ItemType,
    NoteCandidate,
    ReminderCandidate,
    TaskCandidate,
    TaskContext,
    TaskSize,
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


def test_accept_creates_task_and_marks_item(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(
            type=ItemType.TASK,
            summary="Call dentist",
            size=TaskSize.S,
            energy=Energy.LOW,
            context=TaskContext.PHONE,
            confidence=Confidence.HIGH,
        ),
    )

    response = db_client.post(f"/inbox/{item['id']}/accept", headers=AUTH)
    assert response.status_code == 200
    body = response.json()
    assert body["item"]["status"] == "accepted"
    assert body["task"]["title"] == "Call dentist"
    assert body["task"]["size"] == "S"
    assert body["task"]["createdFrom"] == item["id"]

    # Item no longer appears in the inbox list.
    list_response = db_client.get("/inbox", headers=AUTH)
    assert list_response.status_code == 200
    assert list_response.json() == []


def test_reminder_accept_becomes_dated_xs_task(db_client: TestClient) -> None:
    from datetime import date

    item = _create_item(
        db_client,
        ReminderCandidate(
            type=ItemType.REMINDER,
            summary="Permission slip",
            do_date=date(2026, 12, 1),
            confidence=Confidence.HIGH,
        ),
    )

    response = db_client.post(f"/inbox/{item['id']}/accept", headers=AUTH)
    assert response.status_code == 200
    task = response.json()["task"]
    assert task["size"] == "XS"
    assert task["dueDate"] == "2026-12-01"
    assert task["doDate"] == "2026-12-01"


def test_accept_with_edits_uses_them(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH),
    )

    response = db_client.post(
        f"/inbox/{item['id']}/accept",
        json={"title": "Call dentist tomorrow", "size": "L"},
        headers=AUTH,
    )
    assert response.status_code == 200
    task = response.json()["task"]
    assert task["title"] == "Call dentist tomorrow"
    assert task["size"] == "L"


def test_accept_note_or_expense_409(db_client: TestClient) -> None:
    note_item = _create_item(db_client, NoteCandidate(type=ItemType.NOTE, summary="Idea", body="Body"))
    response = db_client.post(f"/inbox/{note_item['id']}/accept", headers=AUTH)
    assert response.status_code == 409
    assert "later" in response.json()["detail"]

    expense_item = _create_item(
        db_client,
        ExpenseCandidate(
            type=ItemType.EXPENSE,
            summary="Gym",
            amount_cents=100,
            currency="MXN",
        ),
    )
    response = db_client.post(f"/inbox/{expense_item['id']}/accept", headers=AUTH)
    assert response.status_code == 409
    assert "Expenses" in response.json()["detail"]


def test_accept_twice_409(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH),
    )
    assert db_client.post(f"/inbox/{item['id']}/accept", headers=AUTH).status_code == 200
    response = db_client.post(f"/inbox/{item['id']}/accept", headers=AUTH)
    assert response.status_code == 409


def test_discard_is_idempotent(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH),
    )
    response = db_client.post(f"/inbox/{item['id']}/discard", headers=AUTH)
    assert response.status_code == 200
    assert response.json()["status"] == "discarded"

    response = db_client.post(f"/inbox/{item['id']}/discard", headers=AUTH)
    assert response.status_code == 200
    assert response.json()["status"] == "discarded"


def test_discard_keeps_dump(db_client: TestClient, migrated_test_db: str) -> None:
    from sqlalchemy import select
    from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

    from app.inbox.models import Dump

    item = _create_item(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH),
    )
    assert db_client.post(f"/inbox/{item['id']}/discard", headers=AUTH).status_code == 200

    async def _check():
        engine = create_async_engine(
            Settings(api_keys="test-suite", postgres_db=migrated_test_db).database_url
        )
        async with AsyncSession(engine, expire_on_commit=False) as session:
            result = await session.execute(select(Dump))
            assert len(list(result.scalars().all())) == 1
        await engine.dispose()

    asyncio.run(_check())


def test_discard_accepted_item_409(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH),
    )
    assert db_client.post(f"/inbox/{item['id']}/accept", headers=AUTH).status_code == 200
    response = db_client.post(f"/inbox/{item['id']}/discard", headers=AUTH)
    assert response.status_code == 409


def test_accept_discard_require_credentials(db_client: TestClient) -> None:
    item = _create_item(
        db_client,
        TaskCandidate(type=ItemType.TASK, summary="Call dentist", confidence=Confidence.HIGH),
    )
    assert db_client.post(f"/inbox/{item['id']}/accept").status_code == 401
    assert (
        db_client.post(f"/inbox/{item['id']}/accept", headers={"X-API-Key": "wrong"}).status_code
        == 401
    )
    assert db_client.post(f"/inbox/{item['id']}/discard").status_code == 401
    assert (
        db_client.post(f"/inbox/{item['id']}/discard", headers={"X-API-Key": "wrong"}).status_code
        == 401
    )
