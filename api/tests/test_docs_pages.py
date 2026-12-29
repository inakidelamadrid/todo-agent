"""API documentation pages are available only outside production."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from tests.conftest import KEY_ONE

DOC_PATHS = ("/docs", "/redoc", "/openapi.json")


@pytest.fixture()
def production_client(
    make_client: Callable[[str], TestClient], monkeypatch: pytest.MonkeyPatch
) -> TestClient:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("DUMP_PARSER", "off")
    monkeypatch.setenv("TELEGRAM_PLAYGROUND_ENABLED", "false")
    return make_client(KEY_ONE)


def test_docs_pages_are_404_in_production(production_client: TestClient) -> None:
    for path in DOC_PATHS:
        response = production_client.get(path)
        assert response.status_code == 404


def test_docs_pages_work_in_development(
    make_client: Callable[[str], TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("APP_ENV", "development")
    client = make_client(KEY_ONE)

    for path in DOC_PATHS:
        response = client.get(path)
        assert response.status_code == 200

    schema = client.get("/openapi.json").json()
    security_schemes = schema["components"]["securitySchemes"]
    assert {"APIKeyHeader", "BearerAuth"} <= set(security_schemes)


def test_health_still_works_in_production(production_client: TestClient) -> None:
    response = production_client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
