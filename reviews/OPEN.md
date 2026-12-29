# Open review findings

| Since | Report | Severity | Item |
|---|---|---|---|
| 2026-12-29 | 2026-12-29-b7a92a8 | medium | BE-151, BE-152 and BE-158 test "every route" by walking `app.routes`, which lists none of the API's routes |
| 2026-12-29 | 2026-12-29-b7a92a8 | medium | BE-136, BE-141, BE-144, BE-148 and BE-153 can run in parallel but each adds a migration: two merged together break `main` |
| 2026-12-29 | 2026-12-29-b7a92a8 | medium | BE-027 and BE-056 mount with `require_api_key`, so the web app would get `401` |
| 2026-12-29 | 2026-12-29-b7a92a8 | low | BE-158 deletes `telegram/repository.py`, where EPIC-010 puts the outbox functions |
| 2026-12-29 | 2026-12-29-b7a92a8 | low | BE-156 doesn't say what happens to an edited Telegram message |
| 2026-12-29 | 2026-12-29-b7a92a8 | low | `tickets/README.md` says BE-036 and BE-037 can start; EPIC-013 question 3 blocks them |
| 2026-12-29 | 2026-12-29-b7a92a8 | low | Stale references: BE-026, BE-027 and BE-048 name cancelled tickets; archived tickets and BUG-005 have broken links |
| 2026-12-27 | 2026-12-27-3c810e7 | medium | `make release-check` takes 28.6 to 30+ s of its 30 s limit, and fails beside another workspace's `make api-test` (BE-125) |
| 2026-12-27 | 2026-12-27-3c810e7 | medium | Nothing checks for a test record on the way to `production`, and EPIC-014, BE-131 and BE-132 still describe the old gate |
| 2026-12-27 | 2026-12-27-3c810e7 | low | The "missing jq" hook test fails for lack of `bash`, so it doesn't test jq |
| 2026-12-27 | 2026-12-27-3c810e7 | low | `make hooks-install` fails with a raw `cd` error when `.git/hooks` doesn't exist |
| 2026-12-27 | 2026-12-27-3c810e7 | low | BE-127: the hook still has to be installed in `todo-agent-backend` and `todo-agent-frontend` |
| 2026-12-27 | 2026-12-27-939e4ae | medium | A snoozed task can start a focus session from 18:00 Mexico City (UTC date used) (BUG-002) |
| 2026-12-27 | 2026-12-27-939e4ae | low | Leaving `#now` during a session loses the timer (BUG-003) |
| 2026-12-27 | 2026-12-27-939e4ae | low | FE-049 and FE-050 are merged but their browser checks are open |
| 2026-12-27 | 2026-12-27-7368104 | medium | Once every candidate has been rerolled, Another shows the same top task again |
| 2026-12-27 | 2026-12-27-7368104 | low | Rail status stays "Connecting" when the app is opened on a screen other than Bills |
| 2026-12-26 | 2026-12-26-d959129 | low | `POST /now` without a body gives `422` |
| 2026-12-26 | 2026-12-26-0b5f20d | low | Ruff reports 9 import-order findings in `api/migrations` |
| 2026-12-26 | 2026-12-26-0b5f20d | question | A past-due task can rank below one due tomorrow |
| 2026-12-26 | 2026-12-26-0b5f20d | low | An exported `DUMP_PARSER` wins over the `db=test` default |
| 2026-12-25 | 2026-12-25-ade4bb0 | low | The 20-item limit is only in the prompt |
| 2026-12-25 | 2026-12-25-ade4bb0 | low | A webhook key containing a line break can reach DEBUG logs |
| 2026-12-25 | 2026-12-25-ade4bb0 | low | BE-036, BE-037, BE-121 and BE-122 have no `Priority` |
| 2026-12-25 | 2026-12-25-ade4bb0 | low | FE-042 and FE-043 are merged but their hand checks are open |
| 2026-12-25 | 2026-12-25-ade4bb0 | low | TD-001: the dev splitter misreads dates and amounts such as "1,500" |
| 2026-12-25 | 2026-12-25-ade4bb0 | low | FE-054: the web type for `snoozedUntil` |
| 2026-12-25 | 2026-12-25-ade4bb0 | low | `test_snooze_date_option_422_for_today` depends on the machine's time zone |
| 2026-12-25 | 2026-12-25-ade4bb0 | low | Two simultaneous accepts can create two tasks (item row not locked) |
| 2026-12-25 | 2026-12-25-ade4bb0 | low | `SnoozeOption` is defined twice; `_today()` in the inbox router returns a time |
| 2026-12-25 | 2026-12-25-ade4bb0 | low | Task snooze checks dates against UTC, `GET /inbox` has no `401` test, snoozed tasks never wake on the board |
