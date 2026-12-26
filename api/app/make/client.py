"""Minimal, secret-safe client for Make webhooks."""

import json
import logging
from collections.abc import Mapping
from typing import Any

import httpx2


class MakeError(Exception):
    """A Make failure with safe metadata only."""

    def __init__(self, operation: str, kind: str) -> None:
        self.operation = operation
        self.kind = kind
        super().__init__(f"Make operation {operation!r} failed: {kind}")


def make_http_client(
    transport: httpx2.AsyncBaseTransport | None = None,
) -> httpx2.AsyncClient:
    """Build the shared client without request-address logs or redirects."""
    logging.getLogger("httpx2").setLevel(logging.WARNING)
    return httpx2.AsyncClient(transport=transport, follow_redirects=False)


async def post_to_make(
    http: httpx2.AsyncClient,
    url: str,
    key: str,
    operation: str,
    body: Mapping[str, Any],
    timeout: float,
) -> Any:
    """POST JSON to Make and return its JSON result, or raise ``MakeError``."""
    try:
        response = await http.post(
            url,
            headers={"x-make-apikey": key},
            json=dict(body),
            timeout=timeout,
            follow_redirects=False,
        )
    except httpx2.TimeoutException:
        raise MakeError(operation, "timeout") from None
    except httpx2.RequestError:
        raise MakeError(operation, "network") from None

    if not 200 <= response.status_code < 300:
        raise MakeError(operation, "status")

    try:
        return response.json()
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise MakeError(operation, "not-json") from None
