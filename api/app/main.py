"""App factory. Builds the FastAPI application and mounts routers.

Settings are resolved here so that misconfiguration (missing/empty
``API_KEYS``) fails at startup instead of serving unauthenticated traffic.

Protected by default: every non-public router must be mounted with
``dependencies=[Depends(require_principal)]`` (a person with a Clerk
session token or a machine with an API key).
"""

import logging
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI

from app.bills.router import bills_router, payments_router
from app.db import build_engine, dispose_engine
from app.expenses.router import expenses_router
from app.focus.router import focus_router
from app.http_cache import no_store
from app.inbox.dev_parser import dev_split_parser
from app.inbox.parser import unconfigured_parser
from app.inbox.parsers.make import make_dump_parser
from app.inbox.router import inbox_router
from app.make.client import make_http_client
from app.now.router import now_router
from app.routes import me, public
from app.security import API_KEY_HEADER_NAME, require_principal, require_user
from app.settings import clerk_enabled, get_settings
from app.tasks.router import tasks_router
from app.telegram.aiogram_sender import open_sender
from app.telegram.playground.router import playground_router
from app.telegram.webhook import telegram_webhook_router

logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Create the DB engine, Make client and Telegram sender once; close them
    on shutdown. Lazy: no connection is opened until a route needs one."""
    settings = get_settings()
    logger.info(
        "app.starting app_env=%s dump_parser=%s",
        settings.app_env,
        settings.dump_parser,
    )
    engine = build_engine(settings)
    app.state.db_engine = engine
    try:
        async with make_http_client() as make_http:
            app.state.make_http = make_http
            if settings.dump_parser == "dev":
                app.state.dump_parser = dev_split_parser()
            elif settings.dump_parser == "make":
                app.state.dump_parser = make_dump_parser(
                    make_http,
                    settings.make_parse_dump_url.get_secret_value(),
                    settings.make_webhook_key.get_secret_value(),
                )
            else:
                app.state.dump_parser = unconfigured_parser
            async with open_sender(settings.telegram_bot_token.get_secret_value()) as sender:
                app.state.telegram_sender = sender
                yield
    finally:
        await dispose_engine(engine)


def _openapi_with_api_key_scheme(app: FastAPI) -> Callable[[], dict[str, Any]]:
    """Ensure the X-API-Key scheme always appears in the docs.

    FastAPI only adds a security scheme when a route uses it; the scheme
    must be visible even before the first protected router ships.
    """

    original_openapi = app.openapi

    def _custom_openapi() -> dict[str, Any]:
        schema = original_openapi()  # generates once, then returns the cached schema
        schemes = schema.setdefault("components", {}).setdefault("securitySchemes", {})
        schemes.setdefault(
            "APIKeyHeader",
            {"type": "apiKey", "in": "header", "name": API_KEY_HEADER_NAME},
        )
        schemes.setdefault(
            "BearerAuth",
            {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"},
        )
        return schema

    return _custom_openapi


def docs_urls(app_env: str) -> dict[str, str | None]:
    if app_env == "production":
        return {"docs_url": None, "redoc_url": None, "openapi_url": None}
    return {"docs_url": "/docs", "redoc_url": "/redoc", "openapi_url": "/openapi.json"}


def create_app() -> FastAPI:
    settings = get_settings()  # raises at startup when API_KEYS is missing/empty
    if not clerk_enabled(settings):
        # Names the variables, never a value. api/.env holds the real ones.
        raise RuntimeError(
            "CLERK_JWT_PUBLIC_KEY, CLERK_AUTHORIZED_PARTIES and "
            "CLERK_ALLOWED_USER_IDS must all be set"
        )
    if settings.dump_parser == "dev" and settings.app_env == "production":
        raise RuntimeError("DUMP_PARSER=dev is not allowed when APP_ENV is production")
    if settings.dump_parser == "make":
        missing = [
            name
            for name, value in (
                ("MAKE_WEBHOOK_KEY", settings.make_webhook_key),
                ("MAKE_PARSE_DUMP_URL", settings.make_parse_dump_url),
            )
            if not value.get_secret_value()
        ]
        if missing:
            raise RuntimeError(f"DUMP_PARSER=make requires {', '.join(missing)}")
    if settings.telegram_playground_enabled and settings.app_env == "production":
        # Names the variables, never a value.
        raise RuntimeError(
            "TELEGRAM_PLAYGROUND_ENABLED must be false when APP_ENV is production"
        )

    app = FastAPI(
        title="todo-agent API",
        version=settings.app_version,
        lifespan=_lifespan,
        **docs_urls(settings.app_env),
    )
    # One middleware for the whole app (BE-161): every route's answer says
    # no-store unless the route set its own value.
    app.middleware("http")(no_store)
    app.openapi = _openapi_with_api_key_scheme(app)  # type: ignore[method-assign]
    app.include_router(public.router)
    # Public by ticket BE-008: guarded by the Telegram secret token, not an API key.
    app.include_router(telegram_webhook_router)
    # Protected by default: every business router accepts a person (Clerk
    # session) or a machine (API key) through one shared dependency.
    app.include_router(bills_router, dependencies=[Depends(require_principal)])
    app.include_router(payments_router, dependencies=[Depends(require_principal)])
    app.include_router(tasks_router, dependencies=[Depends(require_principal)])
    app.include_router(now_router, dependencies=[Depends(require_principal)])
    app.include_router(focus_router, dependencies=[Depends(require_principal)])
    app.include_router(inbox_router, dependencies=[Depends(require_principal)])
    app.include_router(expenses_router, dependencies=[Depends(require_principal)])
    # A person, not a script: machines get 403 here (BE-064).
    app.include_router(me.router, dependencies=[Depends(require_user)])
    # Admin-only debugger playground, 404 when the switch is off (BE-068).
    app.include_router(playground_router)
    return app


app = create_app()
