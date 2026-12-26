"""Make-backed DumpParser adapter."""

from datetime import date

import httpx2
from pydantic import ValidationError

from app.inbox.parser import DumpParser
from app.inbox.schemas import ParseDumpRequest, ParseDumpResult
from app.make.client import MakeError, post_to_make

OPERATION = "parse_dump"
TIMEZONE = "America/Mexico_City"
TIMEOUT_SECONDS = 20


def make_dump_parser(http: httpx2.AsyncClient, url: str, key: str) -> DumpParser:
    """Send dumps to Make and validate its answer at the trust boundary."""

    async def _parse(raw_text: str, today: date) -> ParseDumpResult:
        try:
            request = ParseDumpRequest(
                raw_text=raw_text,
                today=today,
                timezone=TIMEZONE,
                languages=("es", "en"),
            )
            payload = await post_to_make(
                http,
                url,
                key,
                OPERATION,
                request.model_dump(mode="json", by_alias=True),
                timeout=TIMEOUT_SECONDS,
            )
            return ParseDumpResult.model_validate(payload)
        except MakeError:
            raise
        except ValidationError:
            # Validation errors can repeat the dump or Make's response.
            raise MakeError(OPERATION, "schema") from None

    return _parse
