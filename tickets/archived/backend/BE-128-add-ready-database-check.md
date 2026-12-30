# BE-128: Add a public `GET /ready` database check

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.7
- **Assigned agent / harness / model:** Engine / pi + ollama / kimi-k3.1-pro:cloud
- **Depends on:** none
- **Can run in parallel with:** [BE-123-pass-all-tests-in-main](BE-123-pass-all-tests-in-main.md), [BE-124-store-last-10-test-runs](BE-124-store-last-10-test-runs.md), [BE-126-decide-who-can-push](BE-126-decide-who-can-push.md), [BE-129-hide-api-docs-in-production](BE-129-hide-api-docs-in-production.md)
- **Public endpoint?** **yes**, approved by Nacho on 2026-12-27. It takes no input, runs one fixed query with a 2-second limit, and answers only `200` or `503` with a fixed body
- **Review size:** ~50 lines, 3 files plus tests, ~8 min

## Goal

`GET /ready` answers `200` when the API can reach its database and `503` when it can't, and says nothing else.

## Why this ticket exists

`/health` never touches the database, so it stays `ok` during a database outage. The hourly check ([BE-133-check-production-every-hour](../../backend/BE-133-check-production-every-hour.md)) needs a route that notices. Render's own check stays on `/health`: if it used `/ready`, a database problem would restart the API in a loop.

## Read first

- `api/app/routes/public.py`: the two public routes and their frozen response models.
- `api/app/db.py`: the engine lives in `app.state.db_engine` and is injected with `Depends`.
- **Liveness and readiness:** "is the process alive?" and "can it do its job?" are different questions with different consequences. `/health` answers the first and `/ready` the second.

## Design

- **Pattern:** dependency injection. The route depends on a function that returns `bool`, so tests can replace it.
- **Data flow:** request → `database_ready` → `check_database(engine)` → `200` or `503`.

## Packages

None new. `sqlalchemy` and `asyncio.timeout` are already there.

## Details

- **Files:** `api/app/db.py`, `api/app/routes/public.py`, `CLAUDE.md` (all changed), `api/tests/test_ready.py` (new).
- **`db.py`:**
  - `READY_TIMEOUT_SECONDS = 2.0`
  - `async def check_database(engine: AsyncEngine, timeout: float = READY_TIMEOUT_SECONDS) -> bool`: runs `SELECT 1` inside `asyncio.timeout(timeout)`. Returns `False` on `SQLAlchemyError`, `OSError` or `TimeoutError`.
  - `async def database_ready(engine: Annotated[AsyncEngine, Depends(_engine)]) -> bool`
- **Logging:** on failure, one warning with the exception's *type name* only. The message can contain the host name.
- **API:** `GET /ready`, no credentials.

| Case | Status | Body |
|---|---|---|
| Database answers | `200` | `{"status": "ready"}` |
| Refused, wrong password or too slow | `503` | `{"status": "unavailable"}` |

- Both answers carry `Cache-Control: no-store`.
- **`CLAUDE.md`:** add `/ready` to the list of open endpoints in "Backend: secure first".

## Steps

1. `check_database`, with tests.
2. The route and its response model, with tests.
3. The `CLAUDE.md` line.

## Tests

- `test_ready_is_200_with_a_working_database`: uses the real test database.
- `test_ready_is_503_when_database_refuses`: an engine pointing at a closed port.
- `test_ready_gives_up_after_the_timeout`: a fake slow connection and a tiny timeout.
- `test_503_body_and_log_have_no_details`: no host, user or exception message.
- `test_ready_needs_no_credentials`
- `test_health_is_200_when_database_is_down`

## Acceptance criteria

- [ ] `/ready` answers `200` with the database up and `503` with it down, within about 2 seconds
- [ ] The body is one of the two fixed ones above
- [ ] `/health` doesn't change
- [ ] No other route became public
- [ ] Tests pass (`make api-test`)

## How to verify by hand

1. `make api-dev`, then `curl -i localhost:8000/ready` → `200`.
2. Restart it with a wrong port: `POSTGRES_PORT=1 make api-dev`. `/ready` → `503`, `/health` → `200`.

Don't stop the shared Postgres to test this: every workspace uses it.

## Review guide

1. `check_database`: does every failure end in `False`, within the limit?
2. The `503` path: could any detail reach the body or the log?

Should *not* be in the diff: a version or host in the answer, a change to `/health`.

## Out of scope

- Calling `/ready` every hour → [BE-133-check-production-every-hour](../../backend/BE-133-check-production-every-hour.md).

## Notes / log
- 2026-12-30: Reviewed in the sweep up to 8a21761 (PR #115). With a frozen database and an open connection, `/ready` takes 4 s instead of 2: finding 4 of the report.
