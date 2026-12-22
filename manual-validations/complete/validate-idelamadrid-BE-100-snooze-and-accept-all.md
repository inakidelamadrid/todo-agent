# Manual validation: BE-099 / BE-100 — Snooze and accept-all

Branch: `idelamadrid/BE-100`
Tickets: BE-099, BE-100
PR: #57

## How to validate

Run these commands, then check the boxes yourself. An agent must never
check a box for you.

```bash
# 1. Start the database if it isn't running
make db-up

# 2. Apply migrations
make api-migrate

# 3. Run the API test suite
make api-test

# 4. Start the API
make api-dev
```

Use the running API at `http://127.0.0.1:8000/docs` or `curl` with an API
key from `api/.env` (`API_KEYS`).

---

## BE-099: Snooze an inbox item

### Pure snooze rules

- [ ] `tests/test_inbox_snooze.py` passes.
- [ ] `snooze_until("tomorrow", ...)` returns tomorrow at 08:00
  America/Mexico_City time.
- [ ] `snooze_until("next-week", ...)` returns next Monday at 08:00
  America/Mexico_City time (a Monday before 08:00 still resolves to that
  Monday).
- [ ] `snooze_until("later-today", ...)` returns now + 3 hours.
- [ ] `snooze_until("date", ..., on=date)` returns the chosen date at 08:00
  America/Mexico_City time.
- [ ] `snooze_until("date", ...)` with today or a past date raises
  `ValueError`.

### `POST /inbox/{id}/snooze`

Create a dump first to get an item id:

```bash
ITEM_ID=$(curl -s -X POST http://127.0.0.1:8000/inbox/dumps \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{"rawText":"call dentist","source":"web"}' | \
  python3 -c "import sys,json; print(json.load(sys.stdin)[0]['id'])")
```

Then snooze it:

```bash
curl -s -X POST "http://127.0.0.1:8000/inbox/$ITEM_ID/snooze" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{"option":"tomorrow"}' | python3 -m json.tool
```

- [ ] No credentials → `401`.
- [ ] Unknown item id → `404`.
- [ ] Already accepted or discarded item → `409`.
- [ ] Valid snooze returns `200` with `status: "snoozed"` and
  `snoozedUntil` set.
- [ ] After snoozing, the item disappears from `GET /inbox` until its
  `snoozedUntil` date.
- [ ] `option: "date"` without `date` returns `422`.
- [ ] `option: "date"` with today/past date returns `422`.
- [ ] `option` outside the enum returns `422`.

---

## BE-100: Accept all

Create a few items at once with the dev splitter if it is available, or
use the fallback parser by dumping text. With the unconfigured parser,
every dump produces one low-confidence `task` item and will not be
auto-accepted. Use `minConfidence=0` to see accept-all work without a
splitter:

```bash
# Two dumps → two low-confidence fallback items
curl -s -X POST http://127.0.0.1:8000/inbox/dumps \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{"rawText":"first task"}' > /dev/null

curl -s -X POST http://127.0.0.1:8000/inbox/dumps \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{"rawText":"second task"}' > /dev/null

# Accept all with confidence threshold 0
curl -s -X POST "http://127.0.0.1:8000/inbox/accept-all?minConfidence=0" \
  -H "X-API-Key: $API_KEY" | python3 -m json.tool
```

- [ ] No credentials → `401`.
- [ ] `minConfidence` outside `[0, 1]` → `422`.
- [ ] Default `minConfidence=0.8` skips fallback (low-confidence) items.
- [ ] With `minConfidence=0`, all visible task/reminder items are accepted.
- [ ] Response contains `accepted` array with `{itemId, taskId}` pairs.
- [ ] Response contains `skipped` count equal to visible items minus
  accepted items.
- [ ] After accept-all, `GET /inbox` no longer lists the accepted items.
- [ ] `GET /tasks` lists the created tasks with `createdFrom` pointing at
  each inbox item id.

### Auto-accept predicate

If a dev splitter or n8n parser is configured, create one high-confidence
`task`, one medium-confidence `task`, one `reminder`, one `note`, and one
`expense`. Then call:

```bash
curl -s -X POST "http://127.0.0.1:8000/inbox/accept-all?minConfidence=0.8" \
  -H "X-API-Key: $API_KEY" | python3 -m json.tool
```

- [ ] Only `task` and `reminder` items at or above the threshold are
  accepted.
- [ ] Notes and expenses are skipped.
- [ ] Items below the threshold are skipped.

---

## Automated checks

- [ ] `make api-test` passes.
- [ ] `cd api && uv run ruff check app/inbox tests/test_inbox tests/test_inbox_snooze.py` passes.

---

## Sign-off

Date: ___________
Validator: ___________

- [ ] I completed every section above and the branch is ready for the next
  slice (M8 real AI splitting, or the frontend M6/M7 work).
