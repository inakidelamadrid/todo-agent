"""Database engine and session plumbing.

All I/O lives here at the edge: the engine is created once in the app
lifespan and disposed on shutdown; ``get_session`` gives each request one
transaction.
"""

import asyncio
import logging
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.settings import Settings

READY_TIMEOUT_SECONDS = 2.0

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    pass


def build_engine(settings: Settings) -> AsyncEngine:
    return create_async_engine(settings.database_url, pool_pre_ping=True)


async def dispose_engine(engine: AsyncEngine) -> None:
    await engine.dispose()


async def check_database(
    engine: AsyncEngine, timeout: float = READY_TIMEOUT_SECONDS
) -> bool:
    try:
        async with asyncio.timeout(timeout):
            async with engine.connect() as connection:
                await connection.execute(text("SELECT 1"))
    except (SQLAlchemyError, OSError, TimeoutError) as exc:
        logger.warning("database.ready_check_failed %s", type(exc).__name__)
        return False
    return True


def _engine(request: Request) -> AsyncEngine:
    return request.app.state.db_engine


async def database_ready(engine: Annotated[AsyncEngine, Depends(_engine)]) -> bool:
    return await check_database(engine)


async def get_session(
    engine: Annotated[AsyncEngine, Depends(_engine)],
) -> AsyncIterator[AsyncSession]:
    """One session per request: commits on success, rolls back on error.

    The session is handed over unbegun so repository functions may commit
    mid-request when a statement must outlive a later failure (the telegram
    update claim, BE-011/BE-012: the row has to survive a failing handler).
    """
    async with AsyncSession(engine, expire_on_commit=False) as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        else:
            await session.commit()
