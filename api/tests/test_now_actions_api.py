"""Integration tests for POST /now/{suggestionId}/action."""

import asyncio
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.inbox.domain import today_in
from app.settings import Settings
from tests.conftest import KEY_ONE, _admin_exec

AUTH = {"X-API-Key": KEY_ONE}
TASK = {"title": "Write spec", "size": "S", "energy": "low", "context": "phone"}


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


def _suggest(client: TestClient) -> dict:
    response = client.post("/now", json={}, headers=AUTH)
    assert response.status_code == 200, response.text
    return response.json()


def _act(client: TestClient, suggestion_id: str, action: str):
    return client.post(
        f"/now/{suggestion_id}/action", json={"action": action}, headers=AUTH
    )


def _get_task(client: TestClient, task_id: str) -> dict:
    return client.get(f"/tasks/{task_id}", headers=AUTH).json()


def test_started_records_action(db_client: TestClient) -> None:
    task = _create_task(db_client)
    suggestion_id = _suggest(db_client)["suggestionId"]
    response = _act(db_client, suggestion_id, "started")
    assert response.status_code == 200, response.text
    assert response.json() == {
        "suggestionId": suggestion_id,
        "action": "started",
        "task": task,
    }
    assert _act(db_client, suggestion_id, "started").status_code == 409


def test_rerolled_makes_task_a_recent_skip(db_client: TestClient) -> None:
    _create_task(db_client, title="First")
    _create_task(db_client, title="Second")
    first = _suggest(db_client)
    response = _act(db_client, first["suggestionId"], "rerolled")
    assert response.status_code == 200, response.text
    assert response.json()["task"] == first["task"]
    assert _suggest(db_client)["task"]["id"] != first["task"]["id"]


def test_not_today_snoozes_until_tomorrow(db_client: TestClient) -> None:
    task = _create_task(db_client)
    suggestion_id = _suggest(db_client)["suggestionId"]
    response = _act(db_client, suggestion_id, "not-today")
    tomorrow = today_in("America/Mexico_City", datetime.now(UTC)) + timedelta(days=1)
    assert response.status_code == 200, response.text
    assert response.json()["task"]["status"] == "snoozed"
    assert response.json()["task"]["snoozedUntil"] == tomorrow.isoformat()
    assert _get_task(db_client, task["id"])["status"] == "snoozed"
    assert _suggest(db_client)["task"] is None


def test_second_action_409(db_client: TestClient) -> None:
    task = _create_task(db_client)
    suggestion_id = _suggest(db_client)["suggestionId"]
    _act(db_client, suggestion_id, "rerolled")
    response = _act(db_client, suggestion_id, "not-today")
    assert response.status_code == 409
    assert response.json() == {"detail": "This suggestion already has an answer"}
    assert _get_task(db_client, task["id"])["status"] == "active"


@pytest.mark.parametrize(("event", "state"), [("complete", "done"), ("drop", "dropped")])
def test_not_today_on_finished_task_409_and_records_nothing(
    db_client: TestClient, event: str, state: str
) -> None:
    task = _create_task(db_client)
    suggestion_id = _suggest(db_client)["suggestionId"]
    db_client.post(f"/tasks/{task['id']}/{event}", headers=AUTH)
    response = _act(db_client, suggestion_id, "not-today")
    assert response.status_code == 409
    assert response.json() == {"detail": f"Can't snooze a task that is {state}"}
    # Still unanswered, so another action is accepted.
    assert _act(db_client, suggestion_id, "started").status_code == 200


def test_unknown_suggestion_404(db_client: TestClient) -> None:
    assert _act(db_client, str(uuid4()), "started").status_code == 404


def test_actions_require_credentials(db_client: TestClient) -> None:
    url = f"/now/{uuid4()}/action"
    body = {"action": "started"}
    assert db_client.post(url, json=body).status_code == 401
    wrong = {"X-API-Key": "wrong"}
    assert db_client.post(url, json=body, headers=wrong).status_code == 401


def test_reroll_does_not_bring_an_urgent_task_straight_back(
    db_client: TestClient,
) -> None:
    today = today_in("America/Mexico_City", datetime.now(UTC))
    urgent = _create_task(
        db_client, title="Urgent", dueDate=(today + timedelta(days=1)).isoformat()
    )
    plain = _create_task(db_client, title="Plain")
    first = _suggest(db_client)
    assert first["task"]["id"] == urgent["id"]
    _act(db_client, first["suggestionId"], "rerolled")
    second = _suggest(db_client)
    assert second["task"]["id"] == plain["id"]
    assert second["alternates"] == []
    # Once everything has been skipped, suggestions come back rather than none.
    _act(db_client, second["suggestionId"], "rerolled")
    assert _suggest(db_client)["task"]["id"] == urgent["id"]
