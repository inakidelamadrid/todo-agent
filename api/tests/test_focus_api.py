"""Integration tests for /focus-sessions routes."""

from collections.abc import Callable
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.settings import Settings
from tests.conftest import KEY_ONE, _admin_exec

AUTH = {"X-API-Key": KEY_ONE}

TASK = {
    "title": "Write the report",
    "size": "S",
    "energy": "low",
    "context": "phone",
}


@pytest.fixture(autouse=True)
def _clean_tasks(migrated_test_db: str) -> None:
    """Isolation per test: worker DB is shared, tasks table starts empty."""
    import asyncio

    settings = Settings(api_keys="test-suite")
    asyncio.run(
        _admin_exec(settings, "TRUNCATE tasks CASCADE", database=migrated_test_db)
    )


def _create_task(client: TestClient, **overrides) -> dict:
    response = client.post("/tasks", json={**TASK, **overrides}, headers=AUTH)
    assert response.status_code == 201, response.text
    return response.json()


def _start_session(client: TestClient, task_id: str, planned: int = 25) -> dict:
    response = client.post(
        "/focus-sessions",
        json={"taskId": task_id, "plannedMinutes": planned},
        headers=AUTH,
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_start_session_201(db_client: TestClient) -> None:
    task = _create_task(db_client)
    body = _start_session(db_client, task["id"], planned=45)
    assert body["taskId"] == task["id"]
    assert body["plannedMinutes"] == 45
    assert body["outcome"] is None
    assert body["endedAt"] is None
    assert body["startedAt"] is not None


def test_start_on_done_task_409(db_client: TestClient) -> None:
    task = _create_task(db_client)
    db_client.post(f"/tasks/{task['id']}/complete", headers=AUTH)
    response = db_client.post(
        "/focus-sessions", json={"taskId": task["id"], "plannedMinutes": 25}, headers=AUTH
    )
    assert response.status_code == 409
    assert response.json() == {"detail": "This task isn't active"}


def test_start_on_unknown_task_404(db_client: TestClient) -> None:
    response = db_client.post(
        "/focus-sessions", json={"taskId": str(uuid4()), "plannedMinutes": 25}, headers=AUTH
    )
    assert response.status_code == 404


def test_start_rejects_bad_planned_minutes(db_client: TestClient) -> None:
    task = _create_task(db_client)
    for planned in (0, 181):
        response = db_client.post(
            "/focus-sessions",
            json={"taskId": task["id"], "plannedMinutes": planned},
            headers=AUTH,
        )
        assert response.status_code == 422


def test_end_done_completes_task(db_client: TestClient) -> None:
    task = _create_task(db_client)
    session_row = _start_session(db_client, task["id"])
    response = db_client.patch(
        f"/focus-sessions/{session_row['id']}", json={"outcome": "done"}, headers=AUTH
    )
    assert response.status_code == 200
    assert response.json()["outcome"] == "done"
    assert response.json()["endedAt"] is not None
    after = db_client.get(f"/tasks/{task['id']}", headers=AUTH).json()
    assert after["status"] == "done"


def test_end_stuck_leaves_task_active(db_client: TestClient) -> None:
    task = _create_task(db_client)
    session_row = _start_session(db_client, task["id"])
    response = db_client.patch(
        f"/focus-sessions/{session_row['id']}", json={"outcome": "stuck"}, headers=AUTH
    )
    assert response.status_code == 200
    after = db_client.get(f"/tasks/{task['id']}", headers=AUTH).json()
    assert after["status"] == "active"
    assert after["completedAt"] is None


def test_end_twice_409(db_client: TestClient) -> None:
    task = _create_task(db_client)
    session_row = _start_session(db_client, task["id"])
    first = db_client.patch(
        f"/focus-sessions/{session_row['id']}", json={"outcome": "more-time"}, headers=AUTH
    )
    assert first.status_code == 200
    second = db_client.patch(
        f"/focus-sessions/{session_row['id']}", json={"outcome": "stuck"}, headers=AUTH
    )
    assert second.status_code == 409
    assert second.json() == {"detail": "This session already ended"}


def test_end_unknown_session_404(db_client: TestClient) -> None:
    response = db_client.patch(
        f"/focus-sessions/{uuid4()}", json={"outcome": "done"}, headers=AUTH
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "Focus session not found"}


SESSION_ID = str(uuid4())


@pytest.mark.parametrize(
    "do_request",
    [
        lambda c, h: c.post(
            "/focus-sessions", json={"taskId": str(uuid4()), "plannedMinutes": 25}, headers=h
        ),
        lambda c, h: c.patch(f"/focus-sessions/{SESSION_ID}", json={"outcome": "done"}, headers=h),
    ],
    ids=["start", "end"],
)
def test_focus_requires_credentials(db_client: TestClient, do_request: Callable) -> None:
    assert do_request(db_client, {}).status_code == 401
    assert do_request(db_client, {"X-API-Key": "wrong"}).status_code == 401
