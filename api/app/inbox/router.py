"""Protected /inbox routes.

Thin layer: validate → parser → repository → schema. Mounted with
``dependencies=[Depends(require_principal)]`` in ``app/main.py``.
"""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.inbox import repository
from app.inbox.domain import fallback_result, today_in
from app.inbox.models import InboxItem
from app.inbox.parser import DumpParser, get_parser
from app.inbox.schemas import DumpIn, InboxItemOut

Session = Annotated[AsyncSession, Depends(get_session)]
Parser = Annotated[DumpParser, Depends(get_parser)]

inbox_router = APIRouter(prefix="/inbox", tags=["inbox"])

_TIMEZONE = "America/Mexico_City"


def _today() -> datetime:
    """UTC now for the route; ``today_in`` turns it into a calendar date."""
    return datetime.now(UTC)


@inbox_router.post(
    "/dumps",
    status_code=status.HTTP_201_CREATED,
    response_model=list[InboxItemOut],
    summary="Dump raw text into the inbox",
)
async def create_dump(
    session: Session,
    data: DumpIn,
    parser: Parser,
    response: Response,
) -> list[InboxItem]:
    today = today_in(_TIMEZONE, _today())
    try:
        result = await parser(data.raw_text, today)
    except Exception:  # noqa: BLE001 - any parser failure becomes a fallback item
        result = fallback_result(data.raw_text)

    dump, items = await repository.save_dump_with_items(session, data, result)
    response.headers["Location"] = f"/inbox/dumps/{dump.id}"
    return items


@inbox_router.get(
    "",
    response_model=list[InboxItemOut],
    summary="List new inbox items (newest first, hides snoozed)",
)
async def list_inbox(session: Session) -> list[InboxItem]:
    today = today_in(_TIMEZONE, _today())
    return await repository.list_new_items(session, today)
