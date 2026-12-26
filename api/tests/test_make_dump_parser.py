"""Make DumpParser adapter, startup and fallback behavior (BE-091)."""

import asyncio
import json
from datetime import date

import httpx2
import pytest
from fastapi.testclient import TestClient

from app.inbox.parsers.make import make_dump_parser
from app.inbox.schemas import TaskCandidate
from app.main import create_app
from app.make.client import MakeError, make_http_client
from app.settings import get_settings
from tests.conftest import KEY_ONE

URL = "https://hook.us1.make.com/private-scenario"
KEY = "k" * 32
RAW = "private dump text"
TODAY = date(2026, 12, 23)
VALID = {"items": [{"type": "task", "summary": "Call dentist", "confidence": "high"}]}


def _parse(handler) -> object:
    async def scenario():
        transport = httpx2.MockTransport(handler)
        async with make_http_client(transport=transport) as http:
            return await make_dump_parser(http, URL, KEY)(RAW, TODAY)

    return asyncio.run(scenario())


def test_sends_dump_with_today_and_timezone() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        assert request.headers["x-make-apikey"] == KEY
        assert json.loads(request.read()) == {
            "rawText": RAW,
            "today": "2026-12-23",
            "timezone": "America/Mexico_City",
            "languages": ["es", "en"],
        }
        return httpx2.Response(200, json=VALID)

    assert len(_parse(handler).items) == 1


def test_valid_response_returns_result() -> None:
    result = _parse(lambda request: httpx2.Response(200, json=VALID))
    assert isinstance(result.items[0], TaskCandidate)
    assert result.items[0].summary == "Call dentist"


def test_extra_field_in_response_raises_schema_error() -> None:
    response = {**VALID, "unexpected": True}
    with pytest.raises(MakeError) as caught:
        _parse(lambda request: httpx2.Response(200, json=response))
    assert caught.value.kind == "schema"


def test_schema_error_has_no_dump_text() -> None:
    with pytest.raises(MakeError) as caught:
        _parse(lambda request: httpx2.Response(200, json={"items": RAW}))
    assert caught.value.kind == "schema"
    assert caught.value.__cause__ is None
    assert RAW not in str(caught.value)
    assert RAW not in repr(caught.value)


def test_make_failure_saves_a_fallback_item(
    monkeypatch: pytest.MonkeyPatch, migrated_test_db: str
) -> None:
    monkeypatch.setenv("API_KEYS", KEY_ONE)
    monkeypatch.setenv("POSTGRES_DB", migrated_test_db)
    monkeypatch.setenv("DUMP_PARSER", "make")
    monkeypatch.setenv("MAKE_WEBHOOK_KEY", KEY)
    monkeypatch.setenv("MAKE_PARSE_DUMP_URL", URL)
    transport = httpx2.MockTransport(lambda request: httpx2.Response(503))
    monkeypatch.setattr(
        "app.main.make_http_client", lambda: make_http_client(transport=transport)
    )
    get_settings.cache_clear()
    try:
        with TestClient(create_app()) as client:
            response = client.post(
                "/inbox/dumps",
                json={"rawText": RAW, "source": "web"},
                headers={"X-API-Key": KEY_ONE},
            )
    finally:
        get_settings.cache_clear()

    assert response.status_code == 201
    items = response.json()
    assert len(items) == 1
    assert items[0]["summary"] == RAW
    assert items[0]["confidence"] == "low"


def test_startup_names_missing_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DUMP_PARSER", "make")
    monkeypatch.setenv("MAKE_WEBHOOK_KEY", "")
    monkeypatch.setenv("MAKE_PARSE_DUMP_URL", "")
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError) as caught:
            create_app()
    finally:
        get_settings.cache_clear()
    assert "MAKE_WEBHOOK_KEY" in str(caught.value)
    assert "MAKE_PARSE_DUMP_URL" in str(caught.value)
