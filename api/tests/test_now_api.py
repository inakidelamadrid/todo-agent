"""Integration tests for POST /now."""

import asyncio
import json
from datetime import UTC, datetime, timedelta
from uuid import UUID

import asyncpg
import pytest
from fastapi.testclient import TestClient

from app.inbox.domain import today_in
from app.settings import Settings
from tests.conftest import KEY_ONE, _admin_exec

AUTH = {"X-API-Key": KEY_ONE}
TASK = {
    "title": "Write spec",
    "size": "S",
    "energy": "low",
    "context": "phone",
    "firstStep": "Open editor",
}
LOW_15 = {"energy": "low", "availableMinutes": 15, "context": None}


@pytest.fixture(autouse=True)
def _clean_tasks(migrated_test_db: str) -> None:
    settings = Settings(api_keys="test-suite")
    asyncio.run(
        _admin_exec(settings, "TRUNCATE tasks CASCADE", database=migrated_test_db)
    )


def _create_task(client: TestClient, **overrides) -> dict:
    response = client.post("/tasks", json={**TASK, **overrides}, headers=AUTH)
    assert response.status_code == 201, response.text
    return response.json()


def _post_now(client: TestClient, body: dict = LOW_15) -> dict:
    response = client.post("/now", json=body, headers=AUTH)
    assert response.status_code == 200, response.text
    return response.json()


def _tomorrow() -> str:
    today = today_in("America/Mexico_City", datetime.now(UTC))
    return (today + timedelta(days=1)).isoformat()


def _suggestion(database: str, suggestion_id: UUID):
    async def fetch():
        settings = Settings(api_keys="test-suite", postgres_db=database)
        dsn = settings.database_url.replace("postgresql+asyncpg://", "postgresql://")
        conn = await asyncpg.connect(dsn=dsn)
        try:
            return await conn.fetchrow(
                "SELECT * FROM suggestions WHERE id = $1", suggestion_id
            )
        finally:
            await conn.close()

    return asyncio.run(fetch())


def _reroll(database: str, suggestion_id: UUID) -> None:
    settings = Settings(api_keys="test-suite")
    statement = (
        "UPDATE suggestions SET action = 'rerolled', acted_at = NOW() "
        f"WHERE id = '{suggestion_id}'"
    )
    asyncio.run(_admin_exec(settings, statement, database=database))


def test_now_returns_due_tomorrow_task_with_why(db_client: TestClient) -> None:
    expected = _create_task(db_client, dueDate=_tomorrow())
    _create_task(db_client, title="No date", size="M", energy="high")
    body = _post_now(db_client)
    assert body["task"]["id"] == expected["id"]
    assert body["why"] == "Due tomorrow, fits your 15 min, low energy is OK."
    assert len(body["alternates"]) <= 2


def test_now_respects_available_minutes(db_client: TestClient) -> None:
    large = _create_task(db_client, title="Large", size="L", dueDate=_tomorrow())
    small = _create_task(db_client, title="Small")
    body = _post_now(db_client)
    shown = {body["task"]["id"], *(item["task"]["id"] for item in body["alternates"])}
    assert body["task"]["id"] == small["id"]
    assert large["id"] not in shown


def test_now_can_suggest_a_step_of_a_larger_task(db_client: TestClient) -> None:
    parent = _create_task(db_client, title="Parent", size="L")
    step = _create_task(db_client, title="Tiny step", parentId=parent["id"])
    body = _post_now(db_client)
    assert body["task"]["id"] == step["id"]
    assert body["task"]["parentId"] == parent["id"]


def test_now_no_candidates_returns_nulls(db_client: TestClient) -> None:
    _create_task(db_client, size="L")
    assert _post_now(db_client) == {
        "suggestionId": None,
        "task": None,
        "why": None,
        "alternates": [],
    }


def test_now_records_suggestion_with_factors(
    db_client: TestClient, migrated_test_db: str
) -> None:
    task = _create_task(db_client, dueDate=_tomorrow())
    body = _post_now(db_client)
    row = _suggestion(migrated_test_db, UUID(body["suggestionId"]))
    factors = row["score_factors"]
    factors = json.loads(factors) if isinstance(factors, str) else factors
    assert row["task_id"] == UUID(task["id"])
    assert row["energy"] == "low"
    assert row["available_minutes"] == 15
    assert factors["urgency"] == 0.8
    assert factors["fit"] == 1
    assert "total" in factors


def test_now_skipped_task_ranks_lower_after_reroll(
    db_client: TestClient, migrated_test_db: str
) -> None:
    _create_task(db_client, title="First")
    _create_task(db_client, title="Second")
    first = _post_now(db_client)
    alternate = first["alternates"][0]["task"]["id"]
    _reroll(migrated_test_db, UUID(first["suggestionId"]))
    second = _post_now(db_client)
    assert second["task"]["id"] == alternate
    assert second["task"]["id"] != first["task"]["id"]


def test_now_requires_credentials(db_client: TestClient) -> None:
    assert db_client.post("/now", json={}).status_code == 401
    assert (
        db_client.post("/now", json={}, headers={"X-API-Key": "wrong"}).status_code
        == 401
    )


def test_now_rejects_invalid_values(db_client: TestClient) -> None:
    assert (
        db_client.post("/now", json={"energy": "wired"}, headers=AUTH).status_code
        == 422
    )
    assert (
        db_client.post("/now", json={"availableMinutes": 10}, headers=AUTH).status_code
        == 422
    )
