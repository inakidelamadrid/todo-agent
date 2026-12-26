# BE-121: Separate test database

- **Status:** done
- **Priority:** (not set; Nacho decides, see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../../Epics/EPIC-003-brain-dump-inbox-what-now.md) · Milestone M9 ([outline](../../../outlines/Phase_1_outline_EPIC-003.md))
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** BE-101
- **Public endpoint?** no (no endpoints)
- **Review size:** ~60 lines, 3 files, ~8 min

## Goal

`make db-test-create` gives you a second database, `todo_agent_test`, with the same tables as dev and no data. `make db-test-reset` empties it without touching dev.

## Why this ticket exists

`make api-test` already uses throwaway databases (`todo_agent_test_gw0` and so on). What fills the dev database with made-up rows is trying things by hand: brain dumps, tasks and milestone demos. Those need a database that stays up between commands and can be emptied at any time. BE-122 then points the make commands at it.

## Read first

- `Makefile`: `check-env`, `check-db-running`, `db-psql`, `db-reset` (confirmation prompt), `api-migrate`.
- `api/tests/conftest.py`: `migrated_test_db` creates, migrates and drops a database the same way.
- `api/app/settings.py`: `POSTGRES_DB` in the environment wins over `.env.db`. The tests already rely on this.

## Design

- **Pattern:** Plain make recipes, no application code. The Alembic migrations stay the only definition of the tables, so test and dev cannot drift apart.

## Packages

None new.

## Details

**Files:** `Makefile` (changed), `RUNBOOK-migrations.md` (changed), `api/README.md` (changed).

- **Name:** the `POSTGRES_DB` value in `.env.db` plus `_test`. No new setting.
- **Place:** the same Postgres container, login and port as dev.
- **Contents:** tables only. Dev rows are never copied, because they hold real bills and tasks.

| Command | Behaviour |
|---|---|
| `make db-test-create` | Creates the database if it is missing, then runs `alembic upgrade head` on it. Safe to run again |
| `make db-test-reset` | Asks you to type `reset`, then drops the database (`WITH (FORCE)`), creates it and migrates it |

Both need `check-db-running`. Both print the database name and never a password.

A Postgres init script is not an option: the image runs those only on an empty volume, and `postgres_data` already exists.

## Steps

1. The name, and `db-test-create`.
2. `db-test-reset` with its confirmation and name check.
3. Docs.

## Tests

Make recipes, checked by hand (see below). `make api-test` must still pass unchanged.

## Acceptance criteria

- [ ] `make db-test-create` creates and migrates the database; running it again changes nothing and does not fail
- [ ] Test and dev have the same tables and the same Alembic revision
- [ ] `make db-test-reset` rebuilds only the test database, after confirmation, and refuses any name that does not end in `_test`
- [ ] No password is printed
- [ ] `RUNBOOK-migrations.md` and `api/README.md` describe the test database
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
make db-up && make api-migrate
make db-test-create && make db-test-create   # the second run is a no-op
make db-psql
\l                    -- todo_agent and todo_agent_test
\c todo_agent_test
\dt                   -- same tables as dev
SELECT count(*) FROM tasks;   -- 0
```

Then add a task to dev, run `make db-test-reset`, and check that the task is still in dev.

## Review guide

1. The drop can only ever reach a name ending in `_test`.
2. No recipe echoes a DSN or a password.

## Out of scope

- `db=test` on the existing commands → BE-122.
- Sample data in the test database.
- A separate login for another workspace → BE-115.

## Notes / log

- 2026-12-26: BE-115 and BE-116 name databases `todo_agent_<name>`, so a workspace called `test` would collide with this one. BE-115 should refuse that name when it is built.
- 2026-12-26: merged in PR #79. Reviewed by Signal in sweep `0b5f20d`.
