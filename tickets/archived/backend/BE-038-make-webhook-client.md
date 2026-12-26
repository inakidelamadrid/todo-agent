# BE-038: Make webhook client

- **Status:** done
- **Workspace:** backend
- **Epic:** [EPIC-008: Telegram integration](../../../Epics/EPIC-008-telegram-integration.md) §5.4, §7
- **Assigned agent / harness / model:** pi / kimi-k3.1-pro:cloud
- **Depends on:** none (merged work only)
- **Can run in parallel with:** BE-041
- **Public endpoint?** no
- **Review size:** ~110 lines, 6 files, ~15 min

> **⛔ Do not start this ticket until the run book is complete.**
> The [Make run book](https://docs.google.com/document/d/1Cz1HYFp9CR3d-_2G2cZE1G6QpDTNHF5aK0SGBGfb-lU/edit) is the "Run book" section of the plan. Every item must be checked, and its last line must read `Run book status: COMPLETE`.
> Only Nacho checks items off or changes that line. If you can't open the run book, or can't see the boxes, treat it as unchecked: stop and ask Nacho. The full rule is in the root `CLAUDE.md`, "Make gate".

## Goal

One function sends JSON to a Make webhook with the webhook key and returns the parsed JSON, or raises `MakeError`.

## Why this ticket exists

Every AI flow (dumps now, voice and photos later) needs the same call with the same safety rules. The key proves to Make that the request comes from the API. It replaces the HMAC signature of the n8n design: on the Core plan the signing secret would sit inside the scenario and leak into its export. The cost is losing the timestamp check, so someone who captured a request could replay it and spend credits, but could not reach any data.

## Read first

- The plan's "How a request works" and "Security" sections (link above).
- https://apps.make.com/gateway: webhook keys and responses.
- `httpx2.MockTransport` (testing without a network).

## Design

- **Pattern:** Functional core (URL rule, response reading) with the network at the edge.
- **Data flow:** dict → JSON body → `POST <webhook address>` with `x-make-apikey` → JSON value or `MakeError`.

## Packages

| Package | New? | Used for | Why this one |
|---|---|---|---|
| `httpx2` | dev dependency today; **promote to runtime** | Async HTTP client | BSD-3-Clause, already in the project for tests, actively released |

## Details

**Files**

- `api/pyproject.toml`, `api/uv.lock` (changed): move `httpx2` to the runtime dependencies.
- `api/app/settings.py`, `api/.env.example` (changed): the two settings below.
- `api/app/make/__init__.py` (new, empty), `api/app/make/client.py` (new).
- `api/app/main.py` (changed): one shared `httpx2.AsyncClient`, opened and closed in the lifespan.
- `api/tests/test_make_client.py` (new).

**Settings** (both optional, both `SecretStr`, both added to `.env.example` with empty values)

| Setting | Rule |
|---|---|
| `MAKE_WEBHOOK_KEY` | ASCII, 32–512 characters when set |
| `MAKE_PARSE_DUMP_URL` | `https`, host ends in `.make.com`, no user info. Make gives each scenario its own address, so there is one setting per operation |

The webhook address is a secret too: never log it or put it in an error.

**Functions**

```python
class MakeError(Exception):   # carries operation and kind, never the address, key or content
    ...

async def post_to_make(
    http: httpx2.AsyncClient, url: str, key: str, operation: str, body: Mapping[str, Any], timeout: float
) -> Any
```

| What happens | `kind` |
|---|---|
| Timeout | `timeout` |
| Connection error | `network` |
| Status is not 2xx (redirects are not followed) | `status` |
| Body is not JSON | `not-json` |

- **`not-json` matters:** Make answers `200 Accepted` in plain text when a run is only queued or takes over 180 seconds. A 200 is not a result.
- Raise `MakeError … from None`: the original exception can carry the address.
- `httpx2` logs each request's address at INFO. Set the `httpx2` logger to WARNING where the client is created.
- No automatic retries.

## Steps

1. Promote `httpx2`.
2. Settings and the URL rule.
3. `post_to_make` with `MockTransport` tests.
4. Lifespan client.

## Tests

- `test_request_carries_the_key_header`
- `test_json_response_is_returned`
- `test_accepted_text_with_200_raises_not_json`
- `test_non_2xx_raises_status`
- `test_redirect_is_not_followed`
- `test_timeout_raises_timeout`
- `test_error_and_logs_have_no_address_key_or_content` (with `caplog` at DEBUG for `app` and INFO for `httpx2`)
- `test_url_outside_make_is_rejected`: `http://…make.com`, `https://make.com.evil.test`, `https://evilmake.com`
- `test_short_key_is_rejected`

## Acceptance criteria

- [x] Only `https` addresses under `.make.com` are accepted
- [ ] All failures surface as `MakeError`
- [x] The address, the key and the content never appear in logs or errors
- [x] The app still starts with neither setting present
- [x] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
make api-test
```

End to end needs the scenario from BE-112.

## Review guide

Read the diff in this order, and check:

1. `settings.py`: the URL rule, against the rejected examples.
2. The four failure kinds, each ending in `MakeError`.
3. The logger level.

Things that should *not* be in the diff: retries; feature schemas; calls from a route.

## Out of scope

- The dump parser → BE-091.
- Voice and photos → BE-037.
- The IP restriction on the webhook: set in Make when stage exists.

## Notes / log

The agent adds progress notes, decisions and open questions here.

- 2026-12-23: rewritten for Make. The n8n version is in the git history.
- 2026-12-25: implemented the settings, client and shared lifespan client. `make api-test`: 544 passed.
- 2026-12-25: merged in PR #66 and reviewed by Signal (`reviews/2026-12-25-74ed4a3.md`). Two boxes stay open: a malformed port in the address raises `InvalidURL` instead of `MakeError`, and the diff is over the review size.
