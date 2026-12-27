# BE-130: Describe the Render setup in `render.yaml`

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.1, §5.2, §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](BE-129-hide-api-docs-in-production.md)
- **Can run in parallel with:** [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~100 lines, 2 files plus tests, ~12 min

## Goal

`render.yaml` describes the whole production setup, a test proves it holds no secret, and a release that changes only `web/` doesn't rebuild the API.

## Why this ticket exists

With the setup in the repo, a deploy is repeatable and every change to it is reviewed. This ticket creates nothing on Render; [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md) does.

## Read first

- [Blueprint spec](https://render.com/docs/blueprint-spec), [monorepo support](https://render.com/docs/monorepo-support), [free plan limits](https://render.com/docs/free).
- `api/app/settings.py`: every setting the API reads.
- `api/migrations/env.py`: it reads the same `POSTGRES_*` settings, so migrations need nothing extra.
- **`sync: false`** means "this name exists, ask a person for the value". Render asks only when the Blueprint is first created.

## Design

- **Pattern:** configuration as code, with a test as its guard.
- **Data flow:** push to `production` → did a watched path change? → build → migrate → start → `/health` → traffic moves over.

## Packages

| Package | New? | Used for | Why this one |
|---|---|---|---|
| `pyyaml` | already in `uv.lock` through `uvicorn[standard]` | reading `render.yaml` in the test | Listed in the `dev` group so the test doesn't rely on another package bringing it |

## Details

- **Files:** `render.yaml` (new, repo root), `api/pyproject.toml` and `api/uv.lock` (changed: `pyyaml` in `dev`), `api/tests/test_render_blueprint.py` (new).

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

1. Add `pyyaml` to `dev` and write the tests.
2. Write `render.yaml` until they pass.
3. Validate the file against [Render's JSON schema](https://render.com/schema/render.yaml.json) in the editor.

## Tests

- `test_no_secret_has_a_value`: only `APP_ENV`, `DUMP_PARSER`, `PYTHON_VERSION` and `UV_VERSION` may have a `value`.
- `test_every_setting_is_listed_or_left_out_on_purpose`: compares the file with `Settings.model_fields` and a named list of omissions, so a new setting can't be forgotten.
- `test_production_never_uses_the_dev_parser`: `DUMP_PARSER` is `make` or `off`.
- `test_database_is_not_open_to_the_internet`: `ipAllowList` is present and empty.
- `test_service_and_database_share_a_region`
- `test_service_deploys_the_production_branch`
- `test_web_changes_do_not_trigger_a_build`: `rootDir` is `api`, and every filter path starts with `api/`.

## Acceptance criteria

- [ ] `render.yaml` matches the tables above and passes Render's schema
- [ ] No secret, address or user ID is in the file
- [ ] A web-only change matches no build filter path
- [ ] Adding a field to `Settings` without listing it fails a test
- [ ] The build and start commands work locally in a clean clone, with settings given as environment variables
- [ ] Tests pass (`make api-test`)

## How to verify by hand

Temporarily give `API_KEYS` a `value` in `render.yaml` and run `cd api && uv run pytest tests/test_render_blueprint.py`: it fails. Undo it.

## Review guide

1. `render.yaml`: does anything with `value:` look private?
2. The start command: if the migration fails, does uvicorn still start? It must not (`&&`).
3. The build filter: is there a file outside `api/` that the API needs? Today there is none.

Should *not* be in the diff: real values, a workflow, anything under `web/`.

## Out of scope

- Creating the services → [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md).
- The paid plan and `preDeployCommand` → [BE-134-practice-rollback-and-restore](BE-134-practice-rollback-and-restore.md) documents them.

## Assumptions

- **`host` and `port` work under `fromDatabase`.** Render's schema accepts them but its written docs don't mention them. If [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md) finds they don't, a new ticket makes the API read a connection string.
- **The build filter and `rootDir` work together as described.** Render documents each one but not the combination. [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md) tests it with a real push.

## Notes / log
