"""Public endpoints — the only routes reachable without an API key.

A route is public only when a ticket explicitly says so; everything else
lives on routers protected by ``require_api_key``.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, ConfigDict

from app.db import database_ready
from app.settings import Settings, get_settings

router = APIRouter(tags=["public"])


class HealthResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    status: str
    version: str


class PingResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    ping: str


class ReadyResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    status: str


@router.get("/health")
def health(settings: Annotated[Settings, Depends(get_settings)]) -> HealthResponse:
    return HealthResponse(status="ok", version=settings.app_version)


@router.get("/ping")
def ping() -> PingResponse:
    return PingResponse(ping="pong")


@router.get("/ready", responses={503: {"model": ReadyResponse}})
async def ready(
    response: Response,
    database_is_ready: Annotated[bool, Depends(database_ready)],
) -> ReadyResponse:
    # The header comes from the app-wide middleware (BE-161).
    if not database_is_ready:
        response.status_code = 503
    return ReadyResponse(status="ready" if database_is_ready else "unavailable")
