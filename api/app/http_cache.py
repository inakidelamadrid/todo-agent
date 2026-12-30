"""Cache-Control on every answer (BE-161).

Netlify may cache forwarded answers, and its own header rules don't apply
to them (EPIC-016 §5.6), so the API itself forbids caching. One middleware
wraps every route, so a new route can't forget the header; a route that
sets its own value keeps it. An unhandled crash (``500``) is answered
outside this middleware, and holds no data.
"""

from collections.abc import Awaitable, Callable

from fastapi import Request, Response

_NO_STORE = "no-store"


async def no_store(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Add ``Cache-Control: no-store`` unless the route already set a value."""
    response = await call_next(request)
    response.headers.setdefault("Cache-Control", _NO_STORE)
    return response
