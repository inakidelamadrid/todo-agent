"""Readiness reports only whether the fixed database query succeeds."""

import asyncio
import logging
import time
from typing import NoReturn, cast

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from app.db import check_database, database_ready


def test_ready_is_200_with_a_working_database(db_client: TestClient) -> None:
    response = db_client.get("/ready")

    assert response.status_code == 200
    assert response.json() == {"status": "ready"}
    assert response.headers["Cache-Control"] == "no-store"


def test_ready_is_503_when_database_refuses(client: TestClient) -> None:
    engine = create_async_engine(
        "postgresql+asyncpg://ready_user:ready_password@127.0.0.1:1/ready_test"
    )

    async def refused() -> bool:
        return await check_database(engine)

    client.app.dependency_overrides[database_ready] = refused

    response = client.get("/ready")

    assert response.status_code == 503
    assert response.json() == {"status": "unavailable"}
    assert response.headers["Cache-Control"] == "no-store"


class _SlowConnection:
    async def execute(self, statement: object) -> None:
        await asyncio.sleep(10)


class _SlowConnectionContext:
    async def __aenter__(self) -> _SlowConnection:
        return _SlowConnection()

    async def __aexit__(self, *args: object) -> None:
        pass


class _SlowEngine:
    def connect(self) -> _SlowConnectionContext:
        return _SlowConnectionContext()


def test_ready_gives_up_after_the_timeout() -> None:
    engine = cast(AsyncEngine, _SlowEngine())
    started = time.monotonic()

    ready = asyncio.run(check_database(engine, timeout=0.001))

    assert ready is False
    assert time.monotonic() - started < 0.5


class _RefusingEngine:
    def connect(self) -> NoReturn:
        raise SQLAlchemyError("connection refused for readiness-user at db.internal")


def test_503_body_and_log_have_no_details(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    engine = cast(AsyncEngine, _RefusingEngine())

    async def refused() -> bool:
        return await check_database(engine)

    client.app.dependency_overrides[database_ready] = refused

    with caplog.at_level(logging.WARNING, logger="app.db"):
        response = client.get("/ready")

    assert response.status_code == 503
    assert response.json() == {"status": "unavailable"}
    exposed = f"{response.text}\n{caplog.text}"
    assert "connection refused for readiness-user at db.internal" not in exposed
    assert "readiness-user" not in exposed
    assert "db.internal" not in exposed
    warnings = [record for record in caplog.records if record.name == "app.db"]
    assert len(warnings) == 1
    assert warnings[0].message == "database.ready_check_failed SQLAlchemyError"


def test_ready_needs_no_credentials(client: TestClient) -> None:
    async def available() -> bool:
        return True

    client.app.dependency_overrides[database_ready] = available

    response = client.get("/ready")

    assert response.status_code == 200
    assert response.json() == {"status": "ready"}


def test_health_is_200_when_database_is_down(client: TestClient) -> None:
    async def unavailable() -> bool:
        return False

    client.app.dependency_overrides[database_ready] = unavailable

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
