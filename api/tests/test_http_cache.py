"""Every answer carries ``Cache-Control: no-store`` (BE-161).

One middleware in ``create_app`` adds the header unless a route set its
own value. Nothing here touches the database except ``db_client``.
"""

import uuid

from fastapi import FastAPI, Response
from fastapi.testclient import TestClient

from app.http_cache import no_store
from tests.conftest import KEY_ONE

AUTH = {"X-API-Key": KEY_ONE}


def test_public_route_is_not_cached(client: TestClient) -> None:
    response = client.get("/ping")

    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "no-store"


def test_refused_request_is_not_cached(client: TestClient) -> None:
    response = client.get("/bills")  # no credentials

    assert response.status_code == 401
    assert response.headers["Cache-Control"] == "no-store"


def test_protected_route_is_not_cached(
    db_client: TestClient, migrated_test_db: str
) -> None:
    response = db_client.get("/bills", headers=AUTH)

    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "no-store"


def test_not_found_is_not_cached(client: TestClient) -> None:
    response = client.get("/no-such-route")  # FastAPI's own 404, middleware still adds

    assert response.status_code == 404
    assert response.headers["Cache-Control"] == "no-store"


def test_validation_error_is_not_cached(
    db_client: TestClient, migrated_test_db: str
) -> None:
    # Dependencies resolve before the body is checked, so the engine must exist.
    response = db_client.post("/bills", json={"dueDay": 99}, headers=AUTH)

    assert response.status_code == 422
    assert response.headers["Cache-Control"] == "no-store"


def test_ready_is_not_cached(db_client: TestClient, migrated_test_db: str) -> None:
    """The header the route used to set by hand comes from the middleware."""
    response = db_client.get("/ready")

    assert response.headers["Cache-Control"] == "no-store"


def test_a_route_that_sets_its_own_value_keeps_it() -> None:
    app = FastAPI()
    app.middleware("http")(no_store)

    @app.get("/empty")
    def _empty(response: Response) -> Response:
        response.status_code = 204
        response.headers["Cache-Control"] = "max-age=60"
        return response

    with TestClient(app) as probe:
        kept = probe.get("/empty")
        added = probe.get("/absent")

    assert kept.status_code == 204
    assert kept.headers["Cache-Control"] == "max-age=60"
    assert added.status_code == 404
    assert added.headers["Cache-Control"] == "no-store"


def test_the_header_is_set_in_one_place() -> None:
    import inspect

    from app.routes import public

    source = inspect.getsource(public.ready)
    assert "Cache-Control" not in source, "set the header in the middleware only"
