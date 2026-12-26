"""DumpParser port for the inbox.

A parser turns raw text and today's date into a strict ``ParseDumpResult``.
Adapters live in ``app/inbox/parsers/``; the inbox code only depends on
this port.
"""

from collections.abc import Awaitable, Callable
from datetime import date

from fastapi import Request

from app.inbox.schemas import ParseDumpResult

DumpParser = Callable[[str, date], Awaitable[ParseDumpResult]]


class ParserNotConfigured(RuntimeError):
    """The expected fallback when DUMP_PARSER=off."""


async def unconfigured_parser(raw_text: str, today: date) -> ParseDumpResult:
    """Default adapter: refuses to parse, forcing a fallback item."""
    raise ParserNotConfigured("No dump parser is configured")


def get_parser(request: Request) -> DumpParser:
    """Return the parser selected once in the application lifespan."""
    return request.app.state.dump_parser
