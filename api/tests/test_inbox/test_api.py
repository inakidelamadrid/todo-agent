"""Integration tests for /inbox routes (BE-095, BE-096)."""

import logging
from datetime import UTC, date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.inbox.parser import get_parser
from app.inbox.parsers.fake import fake_parser
from app.inbox.schemas import (
    SUMMARY_MAX,
    Confidence,
    Energy,
    ItemType,
    ParseDumpResult,
    TaskCandidate,
    TaskContext,
    TaskSize,
)
from app.make.client import MakeError
from app.settings import Settings
from tests.conftest import KEY_ONE

AUTH = {"X-API-Key": KEY_ONE}
DUMP = {"rawText": "call dentist, buy cat food", "source": "web"}


def _fake_multi_item():
    return fake_parser(
        TaskCandidate(
            type=ItemType.TASK,
            summary="Call dentist",
            size=TaskSize.S,
            energy=Energy.LOW,
            context=TaskContext.PHONE,
            confidence=Confidence.HIGH,
        ),
        TaskCandidate(
            type=ItemType.TASK,
            summary="Buy cat food",
            size=TaskSize.XS,
            confidence=Confidence.HIGH,
        ),
    )


@pytest.fixture(autouse=True)
def _clean_inbox(migrated_test_db: str) -> None:
    """Isolation per test: worker DB is shared, inbox tables start empty."""
    import asyncio

    from tests.conftest import _admin_exec

    settings = Settings(api_keys="test-suite")
    asyncio.run(_admin_exec(settings, "DELETE FROM inbox_items", database=migrated_test_db))
    asyncio.run(_admin_exec(settings, "DELETE FROM dumps", database=migrated_test_db))


def _create_dump(client: TestClient, **overrides) -> list[dict]:
    response = client.post("/inbox/dumps", json={**DUMP, **overrides}, headers=AUTH)
    assert response.status_code == 201, response.text
    return response.json()


# --------------------------------------------------------------------------
# BE-095: POST /inbox/dumps
# --------------------------------------------------------------------------


def test_create_dump_with_unconfigured_parser_returns_fallback(
    db_client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.WARNING, logger="app.inbox.router"):
        items = _create_dump(db_client)
    assert len(items) == 1
    assert items[0]["summary"] == DUMP["rawText"]
    assert items[0]["type"] == "task"
    assert items[0]["confidence"] == "low"
    assert not [record for record in caplog.records if record.name == "app.inbox.router"]


def test_create_dump_with_fake_parser_stores_multiple_items(db_client: TestClient, monkeypatch) -> None:
    db_client.app.dependency_overrides[get_parser] = _fake_multi_item
    items = _create_dump(db_client)
    assert len(items) == 2
    assert items[0]["summary"] == "Call dentist"
    assert items[0]["size"] == "S"
    assert items[1]["summary"] == "Buy cat food"


def test_create_dump_parser_failure_falls_back_to_raw_text(db_client: TestClient, monkeypatch) -> None:
    async def broken_parser(raw_text: str, today: date) -> ParseDumpResult:
        raise RuntimeError("parser down")

    db_client.app.dependency_overrides[get_parser] = lambda: broken_parser
    items = _create_dump(db_client)
    assert len(items) == 1
    assert items[0]["summary"] == DUMP["rawText"]
    assert items[0]["confidence"] == "low"


def test_parser_failure_logs_class_and_kind(
    db_client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    async def broken_parser(raw_text: str, today: date) -> ParseDumpResult:
        raise MakeError("parse_dump", "timeout")

    db_client.app.dependency_overrides[get_parser] = lambda: broken_parser
    with caplog.at_level(logging.WARNING, logger="app.inbox.router"):
        items = _create_dump(db_client)

    warnings = [record for record in caplog.records if record.name == "app.inbox.router"]
    assert [record.getMessage() for record in warnings] == [
        "inbox.parser_failed MakeError timeout"
    ]
    assert items[0]["summary"] == DUMP["rawText"]
    assert items[0]["confidence"] == "low"


def test_parser_failure_log_has_no_dump_text(
    db_client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    raw_text = "private dump text that must not reach the logs"

    async def broken_parser(raw_text: str, today: date) -> ParseDumpResult:
        raise RuntimeError(raw_text)

    db_client.app.dependency_overrides[get_parser] = lambda: broken_parser
    with caplog.at_level(logging.WARNING, logger="app.inbox.router"):
        _create_dump(db_client, rawText=raw_text)

    assert "inbox.parser_failed RuntimeError -" in caplog.text
    assert raw_text not in caplog.text
    assert "Traceback" not in caplog.text


def test_create_dump_requires_auth(db_client: TestClient) -> None:
    response = db_client.post("/inbox/dumps", json=DUMP)
    assert response.status_code == 401

    response = db_client.post("/inbox/dumps", json=DUMP, headers={"X-API-Key": "wrong"})
    assert response.status_code == 401


def test_create_dump_rejects_empty_raw_text(db_client: TestClient) -> None:
    response = db_client.post("/inbox/dumps", json={"rawText": "   "}, headers=AUTH)
    assert response.status_code == 422


# --------------------------------------------------------------------------
# BE-096: GET /inbox
# --------------------------------------------------------------------------


def test_list_inbox_newest_first(db_client: TestClient) -> None:
    async def raw_text_parser(raw_text: str, today: date) -> ParseDumpResult:
        return ParseDumpResult(
            items=(TaskCandidate(type=ItemType.TASK, summary=raw_text, confidence=Confidence.HIGH),)
        )

    db_client.app.dependency_overrides[get_parser] = lambda: raw_text_parser
    _create_dump(db_client, rawText="first")
    _create_dump(db_client, rawText="second")

    response = db_client.get("/inbox", headers=AUTH)
    assert response.status_code == 200
    items = response.json()
    assert [item["summary"] for item in items] == ["second", "first"]


def test_list_inbox_hides_future_snoozed_items(db_client: TestClient, monkeypatch, migrated_test_db: str) -> None:
    import asyncio

    from tests.conftest import _admin_exec

    db_client.app.dependency_overrides[get_parser] = lambda: fake_parser(
        TaskCandidate(type=ItemType.TASK, summary="Snoozed", confidence=Confidence.HIGH),
    )
    items = _create_dump(db_client, rawText="snoozed")
    item_id = items[0]["id"]

    settings = Settings(api_keys="test-suite")
    future = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    asyncio.run(_admin_exec(
        settings,
        f"UPDATE inbox_items SET status = 'snoozed', "
        f"snoozed_until = '{future}' WHERE id = '{item_id}'",
        database=migrated_test_db,
    ))

    response = db_client.get("/inbox", headers=AUTH)
    assert response.status_code == 200
    assert response.json() == []


def test_long_dump_without_parser_returns_201_and_saves_dump(db_client: TestClient, migrated_test_db: str) -> None:
    raw_text = ("call the dentist about the crown" * 35).strip()  # 1750 chars, no trailing space
    items = _create_dump(db_client, rawText=raw_text)
    assert len(items) == 1
    assert items[0]["type"] == "task"
    assert items[0]["confidence"] == "low"
    assert len(items[0]["summary"]) <= SUMMARY_MAX
    assert items[0]["summary"].endswith("…")

    # The full raw text is preserved in the dump row.
    from sqlalchemy import select
    from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

    from app.inbox.models import Dump
    from app.settings import Settings

    async def _check():
        engine = create_async_engine(
            Settings(api_keys="test-suite", postgres_db=migrated_test_db).database_url
        )
        async with AsyncSession(engine, expire_on_commit=False) as session:
            result = await session.execute(select(Dump).order_by(Dump.created_at.desc()))
            dump = result.scalars().first()
            assert dump is not None
            assert dump.raw_text == raw_text
        await engine.dispose()

    import asyncio

    asyncio.run(_check())
