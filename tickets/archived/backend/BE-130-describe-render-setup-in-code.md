# BE-130: Describe the Render setup in `render.yaml`

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.1, §5.2, §5.5
- **Assigned agent / harness / model:** Engine / Claude Code / claude-opus-5-6
- **Depends on:** [BUG-004-release-script-gaps](../bugs/BUG-004-release-script-gaps.md) (for `make infra-test`), [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](BE-129-hide-api-docs-in-production.md)
- **Can run in parallel with:** [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~120 lines, `render.yaml` plus 1 check script, ~12 min

## Goal

`render.yaml` describes the whole production setup, a check proves it holds no secret, and a release that changes only `web/` doesn't rebuild the API.

## Why this ticket exists

With the setup in the repo, a deploy is repeatable and every change to it is reviewed. This ticket creates nothing on Render; [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md) does.

## Read first

- [Blueprint spec](https://render.com/docs/blueprint-spec), [monorepo support](https://render.com/docs/monorepo-support), [free plan limits](https://render.com/docs/free).
- `api/app/settings.py`: every setting the API reads.
- `api/migrations/env.py`: it reads the same `POSTGRES_*` settings, so migrations need nothing extra.
- **`sync: false`** means "this name exists, ask a person for the value". Render asks only when the Blueprint is first created.

## Design

- **Pattern:** configuration as code, with a shell check as its guard.
- **Data flow:** push to `production` → did a watched path change? → build → migrate → start → `/health` → traffic moves over.

## Packages

None in the project. The check uses `jq` and one new command-line tool:

| Tool | Used for | Why this one |
|---|---|---|
| [`yq`](https://github.com/mikefarah/yq) (`brew install yq`) | turning `render.yaml` into JSON for `jq` | macOS has nothing that reads YAML. One program, and nothing is added to `api/` |

## Details

- **Files:** `render.yaml` (new, repo root), `scripts/tests/render-blueprint.test.sh` (new, run by `make infra-test`), `README.md` (changed: `yq` in the list of tools).
- **Setting names** come from `api/app/settings.py`: the annotated fields of `class Settings`, in capitals. The check reads them as text and doesn't import the app. Finding fewer than 10 is a failure, so a change in the file's layout can't make the check pass silently.

**Web service**

| Key | Value |
|---|---|
| `type`, `runtime`, `plan` | `web`, `python`, `free` |
| `name` | `todo-agent-api` |
| `region` | `oregon`, the same as the database. [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md) measures it and may change it before creation |
| `branch` | `production` |
| `autoDeployTrigger` | `commit` |
| `rootDir` | `api` |
| `buildFilter` | `paths: [api/**]`, `ignoredPaths: [api/tests/**]` |
| `buildCommand` | `uv sync --frozen --no-dev` |
| `startCommand` | `uv run --no-sync alembic upgrade head && uv run --no-sync uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| `healthCheckPath` | `/health` |

**Skipping web-only changes.** `rootDir: api` already makes Render ignore commits that touch nothing under `api/`. The `buildFilter` says so explicitly and also skips test-only changes. Three rules to know:

- Filter paths start at the **repo root**, even with `rootDir` set: `api/**`, not `**`.
- An ignored path wins over an included one.
- A change to `render.yaml` is always processed, whatever the filter says.

**Database**

| Key | Value |
|---|---|
| `name` | `todo-agent-db` |
| `plan` | `0.1c-256mb`, the smallest paid plan |
| `postgresMajorVersion` | `"17"`. Render's default is 18 |
| `databaseName`, `user` | `todo_agent`. Neither can change after creation |
| `diskSizeGB` | `1` |
| `region` | same as the web service |
| `ipAllowList` | `[]` |

**Settings**

| Setting | How |
|---|---|
| `APP_ENV`, `DUMP_PARSER` | `production`, `make` |
| `PYTHON_VERSION` | `3.14.3`, the full version used in development. Render needs all three numbers |
| `UV_VERSION` | `0.10.2`, the version used in development |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | `fromDatabase`, properties `host`, `port`, `user`, `password`, `database` |
| `API_KEYS`, `MAKE_WEBHOOK_KEY`, `MAKE_PARSE_DUMP_URL`, `CLERK_JWT_PUBLIC_KEY`, `CLERK_AUTHORIZED_PARTIES`, `CLERK_ALLOWED_USER_IDS`, `ADMIN_USER_IDS` | `sync: false` |

Left out on purpose: the `TELEGRAM_*` settings (Telegram is off at first) and `APP_VERSION` (its default is fine).

**Comments in the file** explain three things: why migrations are in the start command (the free plan has no pre-deploy step), that every migration must work with the previous version still running, and why the build filter starts with `api/`.

## Steps

1. Write the check. It takes the file's path as an optional argument, so it can be tried on a broken copy.
2. Write `render.yaml` until it passes.
3. Validate the file against [Render's JSON schema](https://render.com/schema/render.yaml.json) in the editor.

## Tests

`scripts/tests/render-blueprint.test.sh` prints one line per rule and exits 1 if any is broken. A missing `yq` is a failure that says `brew install yq`, never a skip.

- only `APP_ENV`, `DUMP_PARSER`, `PYTHON_VERSION` and `UV_VERSION` have a `value`
- every setting is listed, or is in the script's named list of omissions
- `DUMP_PARSER` is `make` or `off`
- `ipAllowList` is present and empty
- the service and the database share a region
- the service deploys the `production` branch
- `rootDir` is `api`, and every filter path starts with `api/`

## Acceptance criteria

- [ ] `render.yaml` matches the tables above and passes Render's schema
- [ ] No secret, address or user ID is in the file
- [ ] A web-only change matches no build filter path
- [ ] Adding a field to `Settings` without listing it fails `make infra-test`
- [ ] The build and start commands work locally in a clean clone, with settings given as environment variables
- [ ] `make infra-test` passes, and `make release-check` still finishes within 60 seconds
- [ ] Nothing is added under `api/`

## How to verify by hand

Temporarily give `API_KEYS` a `value` in `render.yaml` and run `make infra-test`: it fails. Undo it.

## Review guide

1. `render.yaml`: does anything with `value:` look private?
2. The start command: if the migration fails, does uvicorn still start? It must not (`&&`).
3. The build filter: is there a file outside `api/` that the API needs? Today there is none.

Should *not* be in the diff: real values, a workflow, anything under `api/` or `web/`.

## Out of scope

- Creating the services → [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md).
- The paid plan and `preDeployCommand` → [BE-134-practice-rollback-and-restore](../../backend/BE-134-practice-rollback-and-restore.md) documents them.

## Assumptions

- **`host` and `port` work under `fromDatabase`.** Render's schema accepts them but its written docs don't mention them. If [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md) finds they don't, a new ticket makes the API read a connection string.
- **The build filter and `rootDir` work together as described.** Render documents each one but not the combination. [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md) tests it with a real push.

## Notes / log

- 2026-12-29: `render.yaml` passes Render's schema. Its own build and start commands ran in a clean clone against an empty throwaway Postgres 17, and a wrong database password stopped the start before uvicorn.
- 2026-12-29: the four `make release-check` steps took 28 to 45 s on a busy machine, over the old 30 s limit. Nacho raised it to 60 s in this ticket; making it configurable stays in BUG-005. This check adds about 0.1 s. `infra-test` takes about 10 s, nearly all of it in the older `pre-push` and `release-check` tests.
- 2026-12-30: Reviewed in the sweep up to 8a21761 (PR #117). Two gaps in the check: finding 3 of the report.
