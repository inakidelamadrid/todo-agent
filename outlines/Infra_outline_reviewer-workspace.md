# Infra outline: a reviewer workspace that can run everything

Tickets for the builder agents to set up `todo-agent-reviewer` (Signal) so it can run the full backend suite, the frontend tests and build, and the API itself. Signal then reports real results instead of "not run in this clone".

## Why

Review `6f1a06a` (`reviews/2026-11-28-6f1a06a.md`) could not verify:

- **148 DB-backed backend tests**: `Postgres is not reachable at 127.0.0.1:5432 (InvalidPasswordError)`. The reviewer clone has no `.env.db`. Postgres itself is running (compose project `todo-agent`, started from another workspace).
- **`web-test` / `web-build`**: `web/node_modules` isn't installed (`vitest: command not found`).
- **Live checks** (`make api-dev` + `curl`): there's no `api/.env`, so the app refuses to start.

## Principles

- **Least privilege.** The reviewer gets its own Postgres role (`LOGIN CREATEDB`, no access to the dev database), its own API key, and **no** Telegram, n8n or admin secrets. It can never message the owner or touch dev data.
- **Generated, never copied.** Secrets are freshly generated per workspace and written to gitignored files with mode `600`. Only non-secret values (the Clerk public key and allowed IDs) are copied.
- **Nothing printed.** Every recipe reports ✓/✗, never a value, following the existing `Makefile` style.
- **Reusable.** Targets take `name=` and `dest=`, so the same commands can set up any future workspace.
- Signal never edits `api/` or `web/`. These tickets are built by Engine (`BE-`) and Platform (`FE-`), and the owner runs the provisioning commands once.

## Milestones at a glance

| M | Milestone | Tickets | Demo | Progress |
|---|---|---|---|---|
| I1 | Reviewer runs every test | BE-115, FE-053 | In `todo-agent-reviewer`: `make test-env-check && make api-test` → 0 errors; `make web-install && make web-test && make web-build` → green | todo |
| I2 | Reviewer runs the API | BE-116 | In `todo-agent-reviewer`: `make api-dev`, then `curl -H "X-API-Key: $(cat .api-key)" 127.0.0.1:8000/tasks` → `200` | todo |

I1 matters most: it closes the "not verified" gap in every review. I2 is useful for checking new routes by hand.

## I1: Reviewer runs every test

**Demo:** from `todo-agent-backend` with `make db-up` running, `make workspace-test-env name=reviewer dest=../todo-agent-reviewer`. Then in `todo-agent-reviewer`: `make test-env-check` ✓, `make api-test` with **0 errors**, and `make web-install && make web-test && make web-build` green.

| # | ID | Title | Depends on | Pattern | New package | Est. lines | Human check |
|---|---|---|---|---|---|---|---|
| 1 | BE-115 | `make workspace-test-env`: creates the role `todo_agent_<name>` (`LOGIN CREATEDB`, no `CONNECT` on the dev DB), writes `<dest>/.env.db` (mode 600, own `POSTGRES_DB` so its test DBs never collide with the backend's), plus `make test-env-check` and a runbook | none | Least privilege | — | 90 | Demo above; the reviewer role can't `psql` into `todo_agent` |
| 2 | FE-053 | `make web-install` (`npm ci`, Node engine pin), `make web-check`, and `web-test`/`web-build` that work without `web/.env.local` | none | Reproducible build | — | 50 | Fresh clone: install, test and build pass; `git status` stays clean |

## I2: Reviewer runs the API

**Demo:** in `todo-agent-reviewer`: `make api-dev`; `curl` with `.api-key` → `200`, without it → `401`; the BE-114 long-dump `curl` can be checked live.

| # | ID | Title | Depends on | Pattern | New package | Est. lines | Human check |
|---|---|---|---|---|---|---|---|
| 3 | BE-116 | `make workspace-api-env`: own database plus migrations for the workspace role; `<dest>/api/.env` with a fresh `API_KEYS` (also in a gitignored `.api-key`) and copied Clerk public values; Telegram, n8n and admin values explicitly left out | BE-115 | Least privilege | — | 70 | `grep` the reviewer `api/.env`: no Telegram, n8n or admin keys; `curl` → `200` / `401` |

## Parallel work

- BE-115 (Engine) and FE-053 (Platform) are independent and can be built at the same time.
- BE-116 follows BE-115.

## Human steps

- Run `make workspace-test-env` (and later `make workspace-api-env`) once, from a workspace that holds the owner's `.env.db`. The agents build the targets; the owner decides when to provision.
- Re-run to rotate. To remove: drop the role's `_test_*` databases, then `DROP ROLE` (see the runbook).

## Decisions

- **Per-workspace role, not a copied `.env.db`:** copying would give the reviewer the dev superuser password and the dev data.
- **No Redis credentials:** no test uses Redis today. Add them when a test does.
- **No outbound secrets in the reviewer:** a review must never send a Telegram message or call n8n.

## Out of scope

- CI (GitHub Actions) databases and caches.
- A signed-in browser session in the reviewer workspace (a Clerk sign-in is a human step).
