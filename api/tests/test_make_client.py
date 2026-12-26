"""Tests for the secret-safe Make webhook client (BE-038)."""

import asyncio
import json
import logging

import httpx2
import pytest

from app.make.client import MakeError, make_http_client, post_to_make
from app.settings import Settings

URL = "https://hook.us1.make.com/private-scenario"
KEY = "k" * 32
BODY = {"rawText": "private dump text"}
OPERATION = "parse_dump"


def _post(handler) -> object:
    async def scenario():
        transport = httpx2.MockTransport(handler)
        async with make_http_client(transport=transport) as http:
            return await post_to_make(http, URL, KEY, OPERATION, BODY, timeout=1.0)

    return asyncio.run(scenario())


def test_request_carries_the_key_header() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        assert request.method == "POST"
        assert request.headers["x-make-apikey"] == KEY
        assert json.loads(request.read()) == BODY
        return httpx2.Response(200, json={"ok": True})

    assert _post(handler) == {"ok": True}


def test_json_response_is_returned() -> None:
    result = {"items": [{"summary": "Call dentist"}]}
    assert _post(lambda request: httpx2.Response(200, json=result)) == result


def test_accepted_text_with_200_raises_not_json() -> None:
    with pytest.raises(MakeError) as caught:
        _post(lambda request: httpx2.Response(200, text="Accepted"))
    assert caught.value.kind == "not-json"
    assert caught.value.operation == OPERATION


def test_non_2xx_raises_status() -> None:
    with pytest.raises(MakeError) as caught:
        _post(lambda request: httpx2.Response(503, text="private response"))
    assert caught.value.kind == "status"
    assert "private response" not in str(caught.value)


def test_redirect_is_not_followed() -> None:
    requests = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        requests.append(request)
        return httpx2.Response(302, headers={"Location": "https://evil.test"})

    with pytest.raises(MakeError) as caught:
        _post(handler)
    assert caught.value.kind == "status"
    assert len(requests) == 1


def test_timeout_raises_timeout() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ReadTimeout(f"slow {URL}", request=request)

    with pytest.raises(MakeError) as caught:
        _post(handler)
    assert caught.value.kind == "timeout"


def test_connection_error_raises_network() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError(f"offline {URL}", request=request)

    with pytest.raises(MakeError) as caught:
        _post(handler)
    assert caught.value.kind == "network"


def test_error_and_logs_have_no_address_key_or_content(caplog) -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError(
            f"failed {URL} {KEY} {BODY['rawText']}", request=request
        )

    caplog.set_level(logging.DEBUG, logger="app")
    caplog.set_level(logging.INFO, logger="httpx2")
    with pytest.raises(MakeError) as caught:
        _post(handler)

    exposed = f"{caught.value!s}\n{caught.value!r}\n{caplog.text}"
    assert URL not in exposed
    assert KEY not in exposed
    assert BODY["rawText"] not in exposed


@pytest.mark.parametrize(
    "url",
    [
        "http://hook.us1.make.com/scenario",
        "https://make.com.evil.test/scenario",
        "https://evilmake.com/scenario",
        "https://make.com/scenario",
        "https://user@hook.us1.make.com/scenario",
    ],
)
def test_url_outside_make_is_rejected(url: str) -> None:
    with pytest.raises(ValueError):
        Settings(_env_file=None, make_parse_dump_url=url)


@pytest.mark.parametrize("port", ["abc", "99999"])
def test_malformed_port_is_rejected(port: str) -> None:
    url = f"https://hook.us1.make.com:{port}/scenario"
    with pytest.raises(ValueError) as caught:
        Settings(_env_file=None, make_parse_dump_url=url)
    assert url not in str(caught.value)


@pytest.mark.parametrize("key", ["k" * 31, "k" * 513, "é" * 32])
def test_short_key_is_rejected(key: str) -> None:
    with pytest.raises(ValueError):
        Settings(_env_file=None, make_webhook_key=key)


def test_make_settings_are_optional() -> None:
    settings = Settings(_env_file=None)
    assert settings.make_webhook_key.get_secret_value() == ""
    assert settings.make_parse_dump_url.get_secret_value() == ""
