"""Development dump splitter and its production guard (BE-113)."""

import asyncio
from datetime import date
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from app.inbox.dev_parser import dev_split_parser
from app.inbox.schemas import (
    Confidence,
    ExpenseCandidate,
    ReminderCandidate,
    TaskCandidate,
)
from app.main import create_app
from app.settings import get_settings

TODAY = date(2026, 1, 1)


def _parse(raw_text: str):
    return asyncio.run(dev_split_parser()(raw_text, TODAY)).items


def test_splits_on_commas_also_and_newlines() -> None:
    items = _parse(
        "call dentist, also buy cat food and also water plants\nstretch;walk dog, y también read"
    )
    assert [item.summary for item in items] == [
        "call dentist",
        "buy cat food",
        "water plants",
        "stretch",
        "walk dog",
        "read",
    ]


def test_money_part_becomes_expense_in_cents() -> None:
    item = _parse("pay gym 600")[0]
    assert isinstance(item, ExpenseCandidate)
    assert item.amount_cents == 60000
    assert item.currency == "MXN"
    assert item.summary == "pay gym"
    assert item.confidence == Confidence.HIGH


def test_plain_part_becomes_task() -> None:
    item = _parse("call dentist")[0]
    assert isinstance(item, TaskCandidate)
    assert item.summary == "call dentist"
    assert item.size == "S"
    assert item.confidence == Confidence.HIGH


def test_remember_with_iso_date_becomes_reminder() -> None:
    item = _parse("remember dentist on 2026-02-03")[0]
    assert isinstance(item, ReminderCandidate)
    assert item.do_date == date(2026, 2, 3)


def test_lifespan_selects_dev_parser(monkeypatch: pytest.MonkeyPatch) -> None:
    info = Mock()
    monkeypatch.setattr("app.main.logger.info", info)
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("DUMP_PARSER", "dev")
    get_settings.cache_clear()
    try:
        with TestClient(create_app()) as client:
            items = asyncio.run(
                client.app.state.dump_parser("one, also two", TODAY)
            ).items
        assert [item.summary for item in items] == ["one", "two"]
        info.assert_called_once_with(
            "app.starting app_env=%s dump_parser=%s", "development", "dev"
        )
    finally:
        get_settings.cache_clear()


def test_dev_parser_refused_in_production(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("DUMP_PARSER", "dev")
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="DUMP_PARSER"):
            create_app()
    finally:
        get_settings.cache_clear()
