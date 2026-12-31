# BE-161: Stop caches from keeping API answers

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** every other ticket
- **Public endpoint?** no (no new endpoint)
- **Review size:** ~20 lines, 3 files, ~6 min

## Goal

Every answer the API sends says `Cache-Control: no-store`, so nothing between it and the browser keeps a copy of my data.

## Why this ticket exists

Netlify will sit between the browser and the API. Its docs say it may cache forwarded answers, and its own header rules don't apply to them, so only the API can forbid it. Today only `/ready` does.

## Read first

- `api/app/routes/public.py`: `ready` sets the header by hand.
- `api/app/main.py`, `create_app`: where the app is put together.
- [Middleware in FastAPI](https://fastapi.tiangolo.com/tutorial/middleware/): a function that runs around every request.

## Design

- **Pattern:** middleware. One function wraps every route, so a new route can't forget the header.
- **Data flow:** request → route → answer → `no_store` adds the header if it is missing → client.

## Packages

None new.

## Details

- **`api/app/http_cache.py`** (new): `async def no_store(request, call_next) -> Response`. It awaits the answer, then `response.headers.setdefault("Cache-Control", "no-store")`. A route that sets its own value keeps it.
- **`api/app/main.py`** (changed): register it once in `create_app`, with `app.middleware("http")(no_store)`.
- **`api/app/routes/public.py`** (changed): remove the line in `ready` that sets the header; the middleware now does it.
- An unhandled crash (`500`) is answered outside this middleware, so it doesn't get the header. That answer holds no data.

## Tests

`api/tests/test_http_cache.py` (new):

- `test_protected_route_is_not_cached`: `GET /bills` with a valid key.
- `test_refused_request_is_not_cached`: `GET /bills` without a key → `401`, with the header.
- `test_public_route_is_not_cached`: `GET /ping`.
- `test_route_can_set_its_own_value`: a small test app with a route that sets another value.

The existing `/ready` tests still pass unchanged.

## Acceptance criteria

- [x] `200`, `204`, `401`, `404` and `422` answers all carry `Cache-Control: no-store`
- [x] The header is set in one place (a test reads `ready`'s source and refuses the literal header name)
- [x] Protected routes still answer `401` without a valid credential
- [x] Tests pass (`make api-test`)
- [x] The diff stays within the review size above

## How to verify by hand

`make api-dev`, then `curl -i http://127.0.0.1:8000/ping` → the header is there.

## Review guide

1. `http_cache.py`: does it only add, and never replace?
2. `main.py`: is it registered once?

Should *not* be in the diff: CORS rules, or a header set per route.

## Out of scope

- Headers for the site's own files → [BE-165-add-web-security-headers](BE-165-add-web-security-headers.md).

## Notes / log

- 2026-12-30: `api/app/http_cache.py` (one `no_store` middleware), registered once in `create_app`; `ready`'s hand-set line removed; `api/tests/test_http_cache.py` — 8 tests. `make api-test`: 645 pass.
- 2026-12-30: learned while testing: FastAPI resolves dependencies before body validation, so a `422` and `/ready` need a DB-backed client in the tests.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
