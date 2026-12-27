# BE-115: Test-only Postgres role and `.env.db` for another workspace

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** none (infra) · Milestone I1 ([outline](../../outlines/Infra_outline_reviewer-workspace.md))
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** FE-053
- **Public endpoint?** no (no endpoints)
- **Review size:** ~90 lines, 3 files, ~10 min

## Goal

One command gives another workspace (first: `todo-agent-reviewer`) its own least-privilege Postgres login, so `make api-test` runs the full suite there, including the DB-backed tests, without sharing the dev password.

## Why this ticket exists

In `todo-agent-reviewer`, `make api-test` gives `333 passed, 148 errors`. All the errors are `Postgres is not reachable … InvalidPasswordError`, because that clone has no `.env.db`. Copying the owner's `.env.db` would hand the reviewer the dev superuser and the dev database. The tests only need a login that can create and drop their own throwaway databases.

## Read first

- `api/tests/conftest.py` (`_admin_exec`, the per-worker DB `"{POSTGRES_DB}_test_{worker_id}"`, `DROP DATABASE … WITH (FORCE)`).
- `api/app/settings.py` (`env_file=(".env", "../.env.db")`), `Makefile` (`check-env`, how recipes avoid printing secrets).

## Design

- **Pattern:** Least privilege. One role per workspace; it owns only the databases it creates.

## Packages

None new.

## Details

**Files:** `Makefile` (changed), `scripts/workspace_test_env.sh` (new), `runbooks/workspace-test-env.md` (new).

`make workspace-test-env name=reviewer dest=../todo-agent-reviewer`, run from a workspace that already has the owner's `.env.db` and a running `make db-up`:

1. Generates a random password (`openssl rand -hex 24`). It is never echoed and never written to the terminal or logs.
2. Through `make db-psql`-style access (owner credentials, inside the container), creates or updates the role `todo_agent_<name>` with `LOGIN CREATEDB NOSUPERUSER NOCREATEROLE NOINHERIT` and sets its password. Run it again and it rotates the password.
3. `REVOKE CONNECT ON DATABASE todo_agent FROM todo_agent_<name>` and from `PUBLIC` if the owner's database still grants it, so the role can't read dev data. Connecting to the `postgres` maintenance database stays allowed (the test fixtures use it).
4. Writes `<dest>/.env.db` with mode `600`: `POSTGRES_USER=todo_agent_<name>`, the password, `POSTGRES_DB=todo_agent_<name>` (so its test databases are `todo_agent_<name>_test_gw*` and never collide with the backend workspace's `todo_agent_test_gw*` when both run at once), and the same `POSTGRES_PORT`. Leave out `REDIS_*`, since the tests don't use Redis.
5. Refuses when `dest` is this workspace, when `dest/.env.db` exists and `force=1` is not set, or when `name` isn't `[a-z0-9_]+`.

`make test-env-check` (any workspace): prints ✓/✗ for "`.env.db` present", "Postgres reachable with these credentials" and "can create and drop a database", never a value.

`runbooks/workspace-test-env.md`: when to run it, how to rotate, and how to remove a role (`DROP ROLE` after dropping its `_test_*` databases).

## Steps

1. Script plus the Makefile targets.
2. Runbook.
3. Run it for `reviewer` and confirm from `todo-agent-reviewer`.

## Tests

Shell script, checked by hand (see below). Add a `bash -n` / `shellcheck` run if the repo has one.

## Acceptance criteria

- [ ] `make workspace-test-env name=reviewer dest=../todo-agent-reviewer` writes `../todo-agent-reviewer/.env.db` (mode `600`) and prints no secret
- [ ] In `todo-agent-reviewer`: `make test-env-check` is all ✓ and `make api-test` runs with **0 errors**
- [ ] The reviewer role can't connect to the `todo_agent` dev database (`psql` with its credentials → permission denied)
- [ ] Running the backend and reviewer test suites at the same time doesn't break either (different database names)
- [ ] Running it again rotates the password; the old one stops working
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

From `todo-agent-backend`, with `make db-up` running:

```bash
make workspace-test-env name=reviewer dest=../todo-agent-reviewer
cd ../todo-agent-reviewer && make test-env-check && make api-test
```

## Review guide

1. No secret reaches stdout, a log, `ps` arguments or shell history (pass it through a file or stdin, not `-c "… PASSWORD '…'"` on the command line).
2. The role has nothing beyond `LOGIN CREATEDB`.

## Out of scope

- Running the API itself in the reviewer workspace → BE-116.
- CI databases.

## Notes / log
