# BE-129: Hide the API docs pages in production

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.4
- **Assigned agent / harness / model:** Engine / pi + ollama / kimi-k3.1-pro:cloud
- **Depends on:** none
- **Can run in parallel with:** [BE-123-pass-all-tests-in-main](BE-123-pass-all-tests-in-main.md), [BE-124-store-last-10-test-runs](BE-124-store-last-10-test-runs.md), [BE-126-decide-who-can-push](BE-126-decide-who-can-push.md), [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md)
- **Public endpoint?** no (it removes three public pages in production)
- **Review size:** ~15 lines, 1 file plus tests, ~5 min

## Goal

With `APP_ENV=production`, `/docs`, `/redoc` and `/openapi.json` answer `404`. In development they work as today.

## Why this ticket exists

FastAPI serves these pages to anyone by default. Every route is protected, but there is no reason to hand strangers a map of the API.

## Read first

- `api/app/main.py`, `create_app`: the checks on `settings.app_env`.
- [FastAPI: conditional OpenAPI](https://fastapi.tiangolo.com/how-to/conditional-openapi/).

## Design

- **Pattern:** none, a plain pure function.

## Packages

None new.

## Details

- **Files:** `api/app/main.py` (changed), `api/tests/test_docs_pages.py` (new).
- `docs_urls(app_env: str) -> dict[str, str | None]` (pure): in production, `docs_url`, `redoc_url` and `openapi_url` are all `None`. Otherwise `/docs`, `/redoc` and `/openapi.json`.
- `create_app` passes `**docs_urls(settings.app_env)` to `FastAPI(...)`.
- `_openapi_with_api_key_scheme` stays: it only changes the schema's content.

## Tests

- `test_docs_pages_are_404_in_production`: all three, with `DUMP_PARSER=off`.
- `test_docs_pages_work_in_development`: all three answer `200`.
- `test_health_still_works_in_production`

## Acceptance criteria

- [ ] The three pages answer `404` when `APP_ENV=production`
- [ ] They answer `200` in development, and the schema still lists both security schemes
- [ ] Tests pass (`make api-test`)

## How to verify by hand

`APP_ENV=production DUMP_PARSER=off make api-dev`, then `curl -o /dev/null -w '%{http_code}\n' localhost:8000/docs` → `404`. If your `api/.env` turns the Telegram playground on, also set `TELEGRAM_PLAYGROUND_ENABLED=false`.

## Review guide

1. `docs_urls`: is `openapi_url` off too? Hiding only `/docs` would leave the schema readable.

Should *not* be in the diff: a new setting, or auth on the docs pages.

## Out of scope

- Setting `APP_ENV` on Render → [BE-130-describe-render-setup-in-code](BE-130-describe-render-setup-in-code.md).

## Notes / log
- 2026-12-30: Reviewed in the sweep up to 8a21761 (PR #116).
