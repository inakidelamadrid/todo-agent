# BE-122: Make commands for the test database

- **Status:** todo
- **Priority:** (not set; Nacho decides, see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../Epics/EPIC-003-brain-dump-inbox-what-now.md) · Milestone M9 ([outline](../../outlines/Phase_1_outline_EPIC-003.md))
- **Assigned agent / harness / model:**
- **Depends on:** BE-121
- **Can run in parallel with:** BE-101–103
- **Public endpoint?** no (no endpoints)
- **Review size:** ~80 lines, 3 files, ~10 min

## Goal

Add `db=test` to a make command and it uses the test database. Leave it out and the command behaves exactly as it does today.

## Why this ticket exists

BE-121 creates the test database. This ticket makes it easy to use, so brain dumps and demo tasks stop landing in dev.

## Read first

- `Makefile`: existing options such as `s=postgres`, `check=1` and `m="..."`.
- BE-121: the database name rule.

## Design

- **Pattern:** One option, checked in one internal target that every affected recipe depends on.

## Packages

None new.

## Details

**Files:** `Makefile` (changed), `RUNBOOK-migrations.md` (changed), `api/README.md` (changed).

| Command | With `db=test` |
|---|---|
| `make api-dev` | Runs the API on the test database. Same port 8000, so the web app works without changes |
| `make api-migrate` | Applies migrations to the test database |
| `make db-psql` | Opens `psql` in the test database |
| `make db-backup` | Writes `backups/test-<timestamp>.sql` |
| `make api-revision`, `make db-reset` | Refused with a message. Revisions are generated against dev; `db-reset` deletes the whole volume |

`api-test` keeps its own throwaway databases. `db-up`, `db-down`, `db-restart`, `db-status` and `db-logs` manage the container that holds both databases. None of them needs the option.

- **Values:** empty means dev, `test` means test. Anything else stops with an error before the command does anything.
- **API and Alembic:** set `POSTGRES_DB` for that one command. It wins over `.env.db`, so no Python changes.
- **`psql` and `pg_dump`:** they run inside the container, where `POSTGRES_DB` is always the dev name. Pass the test name explicitly.
- **Missing test database:** stop and say `Run: make db-test-create`.
- **`db-reset` prompt:** it must say that it deletes the dev and test databases.

`db=test` changes only the database. Telegram, make.com and Clerk settings still come from `api/.env`, so with `DUMP_PARSER=make` a dump on the test database still spends make.com and Claude credits. Say so in the docs.

## Steps

1. The option check.
2. `api-migrate` and `api-dev`.
3. `db-psql` and `db-backup`.
4. The refusals, the `db-reset` prompt and docs.

## Tests

Make recipes, checked by hand (see below). `make api-test` must still pass unchanged.

## Acceptance criteria

- [ ] `api-dev`, `api-migrate`, `db-psql` and `db-backup` work with `db=test`, and behave as before without it
- [ ] With `db=test`, each of the four prints the database name, never a password
- [ ] `db=tset` stops with a clear message and touches nothing
- [ ] `db=test` without a test database says to run `make db-test-create`
- [ ] `db-reset` and `api-revision` refuse `db=test`, and the `db-reset` prompt names both databases
- [ ] `make help` shows `db=test` on the commands that accept it
- [ ] Tests pass (`make api-test`), and the diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
make db-test-create
make api-dev db=test          # terminal 1
```

In `/docs`, send `POST /inbox/dumps` with `{"rawText": "buy cat food", "source": "web"}`. Then:

```bash
make db-psql db=test          # SELECT count(*) FROM dumps;  → 1
make db-psql                  # the same count as before the dump
make db-backup db=test        # backups/test-<timestamp>.sql
make api-migrate db=tset      # error, nothing runs
```

## Review guide

1. Without `db=`, every recipe runs the same command as before.
2. The option is checked in one place.
3. `psql` and `pg_dump` get the name explicitly.

## Out of scope

- Running dev and test APIs at the same time (they share port 8000).
- Redis: the API does not use it yet.

## Notes / log
