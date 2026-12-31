# EPIC-014: Deploy the backend to Render (infra)

- **Status:** in-tickets
- **Type:** infrastructure
- **Owner:** Ignacio
- **Depends on:** none. The API, login (EPIC-009) and the make.com parser (EPIC-003) are merged
- **Used by:** every feature that needs the API away from my machine, starting with Telegram capture through make.com (EPIC-015)

## 1. Summary

Today the API runs only on my machine. This epic gives it a home on [Render](https://render.com), and we call that deployment **Production**.

1. **Deploy:** one web service and one Postgres database, described in a `render.yaml` file in the repo.
2. **Secrets:** the repo lists the names. The values go straight from a password manager into Render's dashboard.
3. **Health:** Render checks the API while it runs, and an hourly job outside Render pings it and emails me if it is down.

## 2. Goals

- The API answers over HTTPS, with production data kept apart from development data.
- A deploy is repeatable from the repo, and a bad one doesn't replace a good one.
- No secret ever reaches git, a chat, a ticket or a log.
- I hear about an outage within an hour or two, and a sleeping API never raises an alert.

## 3. Non-goals

- Hosting the web app. [EPIC-016](EPIC-016-deploy-frontend-netlify.md) does it.
- The background worker, the scheduler and Redis (F-6). The API doesn't use Redis today.
- A custom domain.
- A staging environment.

## 4. Decisions

Made on 2026-12-27.

| Topic | Decision (owner) | Why |
|---|---|---|
| Dump parser | Production accepts only `make` or `off`, and starts with `make` | `dev` is a toy splitter for development. This replaces the first idea of running it in production |
| Plan | Free web service, paid Postgres | Free Postgres expires after 30 days and has no backups. The web service moves to a paid plan once the app is in regular use |
| Secrets | `render.yaml` lists names, the dashboard holds values | No extra vendor, and no file of production secrets on disk |
| Test gate | Local git hooks, no test workflow on GitHub. Only the main workspace may push to `main`, and only with proof that the full test suite passed. `production` changes only through a pull request from `main` (BUG-006) | No spending on CI, and one place that can release |
| Deploy branch | Render deploys `production`, never `main` | Merges on GitHub skip local hooks, so `main` can hold untested code |
| Database check | A new public `GET /ready` | `/health` doesn't touch the database, so it can't notice an outage there |
| Hourly check | GitHub Actions, waiting up to 3 minutes | It runs outside Render, so it still works when Render doesn't |

**Cost:** about $6 a month for Postgres, plus $0.30 per GB of storage. A paid web service adds $7.

Render facts and prices in this epic were read from its docs on 2026-12-27. The setup facts were checked again when unfolding, but not the prices; confirm those on the first deploy.

## 5. Requirements

### 5.1 The Render Blueprint

```
Main workspace ── make release-check ──▶ .deployreqs
GitHub (main) ── pull request, merged by a person ──▶ GitHub (production)
GitHub (production) ──▶ Render: build ──▶ migrate ──▶ API ── private network ──▶ Postgres
GitHub Actions ── hourly: /ping, /health, /ready ─────────────────▶ API
```

`render.yaml` sits at the repo root and defines:

| Part | Setting |
|---|---|
| Web service | Python, free plan, `rootDir: api` |
| Build | `uv sync --frozen --no-dev` |
| Build filter | Only changes under `api/`, except `api/tests/`. A release that changes only `web/` doesn't rebuild the API |
| Start | Run the migrations, then uvicorn on `0.0.0.0:$PORT` |
| Python | `PYTHON_VERSION` pinned to the version used in development. Render's default is newer |
| Health | `healthCheckPath: /health` |
| Database | Postgres 17, cheapest paid plan, same region as the web service |
| Database access | `ipAllowList: []`: only our services can connect, not the internet |

### 5.2 Migrations

- Free web services have no pre-deploy step, so `alembic upgrade head` runs in the start command.
- If a migration fails, the new version doesn't start and the previous one keeps serving.
- The previous version is still running while migrations apply, so every migration must work with the old code too. Remove a column only in a later deploy, once nothing uses it.
- On the paid plan, migrations move to `preDeployCommand`.

### 5.3 Deploys and the test gate

Render deploys new commits on the `production` branch (`autoDeployTrigger: commit`) when they change the API, and runs no tests. I run them on my machine, before the release.

**Releasing**

1. Pull requests merge into `main` on GitHub, as today. Nothing is deployed.
2. In the main workspace, pull `main`.
3. Run `make release-check`.
4. Open a pull request from `main` to `production`, with the test record in its description.
5. Merge it with `gh pr merge <number> --merge --match-head-commit <tested commit>`, which refuses if `main` has moved. Render deploys it.

BUG-006 replaced the direct push on 2026-12-30. A GitHub ruleset on `production` requires the pull request and blocks force-pushes and deletion.

**Who may push**

| Workspace | Push to `main` | Push to `production` | Push other branches |
|---|---|---|---|
| `todo-agent` (main workspace) | Only with a passing test record | Never | Yes |
| `todo-agent-backend`, `todo-agent-frontend`, `todo-agent-reviewer` | Never | Never | Yes, as today |

- The gate is infra, so all of it is shell, in `scripts/` at the repo root: no Python and nothing under `api/`. Its tests are shell too, and `make infra-test` runs them.
- The hook is a versioned file, `scripts/pre-push.sh`. `make hooks-install` copies it into each clone's `.git/hooks`, because git never installs hooks by itself. A copy works on every branch, even one older than the hook. Run the command again when the hook changes.
- A clone is a role workspace unless told otherwise. Only the main workspace gets the local setting `todo-agent.release=true`. It lives in that clone's git config, so it can't be committed or copied by a pull.
- The hook checks the branch being *written to*, so `git push origin my-branch:main` is refused too. Deleting or force-pushing `main` or `production` is refused everywhere.

**Proving the tests passed**

- `make release-check` runs the full suite: `make api-test`, `make web-test` and `make web-build` (the type check). BUG-004 adds `make infra-test`, the shell tests.
- It has **30 seconds** in total. Going over the limit counts as a failure.
- It refuses to start with uncommitted or untracked files, so the result always describes a real commit.
- Skipped or errored tests caused by a missing database count as a failure.
- When everything passes, it adds a record to `.deployreqs`.

**The record store: `.deployreqs`**

- One small file at the repo root, one JSON record per line, listed in `.gitignore`. It is proof for this machine only.
- It keeps the **10 newest** records and drops older ones.

| Field | Meaning |
|---|---|
| `tree` | Git's hash of the exact file contents that were tested. The hook matches on this |
| `commit` | The commit that was tested, for reading |
| `testedAt` | UTC time |
| `durationSeconds` | Total run time |
| `apiTests`, `webTests` | How many passed |

**What the hook does on a push to `main`**

1. Refuses if this isn't the main workspace.
2. Looks up the pushed commit's `tree` in `.deployreqs`.
3. Found: the push goes through. Not found: it refuses and says to run `make release-check`.

The hook never runs the tests itself, so it takes well under a second. It refuses every push to `production` and says to open a pull request. Pushes to other branches skip all of this.

**What the gate can't do**

- **It doesn't see merges made on GitHub.** A local hook runs only on `git push`, so `main` can hold untested code. That is why Render follows `production`.
- **Nothing on GitHub checks the test record.** A release pull request can be merged without `make release-check`, so running it first is a rule for people.
- `git push --no-verify` skips it. It prevents mistakes, not a determined person. Agents must never use that flag; `CLAUDE.md` will say so.
- A clone without `make hooks-install` has no gate.

**Setting up the main workspace (human steps, do these first)**

On 2026-12-27 this workspace could not pass the suite: 210 API tests errored because `.env.db` is missing, and the web build failed because `@clerk/react` isn't installed. All commands run from `/Users/ignacio/todo-agent`.

1. **Update the code:** `git switch main && git pull`.
2. **Copy the database settings** from the backend workspace: `cp ../todo-agent-backend/.env.db .env.db`. All clones on this machine share one Postgres, so the password must be the same. Don't start from `.env.db.example` with a new password: the existing database would refuse it.
3. **Check the database:** `make db-status` should show Postgres as healthy. If it isn't running, run `make db-up`.
4. **Install the API packages:** `cd api && uv sync --frozen && cd ..`.
5. **Install the web packages:** `cd web && npm ci && cd ..`.
6. **Run each part:** `make api-test`, `make web-test`, then `make web-build`. All three must finish with no failures and no errors.
7. **Time all three together:** `time (make api-test && make web-test && make web-build)`. It must take less than 30 seconds. If it doesn't, settle that before building the gate.
8. **Turn the gate on**, once it is built: `make hooks-install`, then `git config --local todo-agent.release true`. Run `make hooks-install` in the three role workspaces too, without the second command.

- `api/.env` and `web/.env.local` are only needed to *run* the app here, not to test it. If a test does need one, fix the test: the check must not depend on personal settings.
- **Don't run API tests in two workspaces at once.** They share the same Postgres and the same test database names, so one run deletes the other's databases. `make release-check` should use its own names so that a builder's test run can't break a release.
- Repeat steps 4 and 5 after pulling a change to `uv.lock` or `package-lock.json`. `make release-check` should do this itself if it fits in the 30 seconds, or say clearly that packages are out of date.

### 5.4 Production settings

- `APP_ENV=production` and `DUMP_PARSER=make`.
- The API already refuses to start in production with `DUMP_PARSER=dev` or with the Telegram playground on (`api/app/main.py`). The parser rule needs no code change.
- `DUMP_PARSER=off` is the fallback if make.com misbehaves: each dump is then saved as one item and nothing is lost.
- Production has its own make.com scenario, address and key, separate from `parse_dump_dev`.
- `/docs`, `/redoc` and `/openapi.json` are off when `APP_ENV=production`. This is a small code change.
- Telegram stays off at first. It later gets its own production bot, connected to make.com (EPIC-015), because a bot has only one webhook.
- The database starts empty. No development data is copied.
- The region is Oregon or Virginia. Measure both from Mexico City before creating anything, because changing it later means recreating the services.
- Until the web app is hosted, I use production from the local web app, with `API_URL` pointing at Render. The current Clerk instance stays, with `http://localhost:5173` as the allowed origin.

### 5.5 Settings and where they live

| Setting | Kind | Where the value comes from |
|---|---|---|
| `APP_ENV`, `DUMP_PARSER`, `PYTHON_VERSION` | Plain | Written in `render.yaml` |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | From the database | `fromDatabase`, so nobody copies them. Render's schema accepts `host` and `port`, but its docs don't mention them, so the first deploy confirms it |
| `API_KEYS` | Secret | New random key, for production only |
| `MAKE_WEBHOOK_KEY`, `MAKE_PARSE_DUMP_URL` | Secret | The production make.com scenario |
| `CLERK_JWT_PUBLIC_KEY`, `CLERK_AUTHORIZED_PARTIES` | Not secret, kept out of git | Clerk dashboard; the web app's origin |
| `CLERK_ALLOWED_USER_IDS`, `ADMIN_USER_IDS` | Private | Clerk dashboard. The repo is public, so user IDs stay out of it |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID` | Secret | Left out of the first deploy (5.4). Only needed for sending messages (EPIC-010) |

Everything that isn't plain or from the database is listed in `render.yaml` with `sync: false`, which means "name only, ask for the value".

### 5.6 Moving the secrets to Render

**Rules**

- Create new values for production. Never copy the keys in `api/.env`.
- The password manager holds the master copy. Render holds the working copy. There is no third copy.
- Only a person handles the values. Agents never see, print or ask for them.
- Turn on two-factor sign-in for Render, GitHub and the password manager first: whoever gets into the Render account can read every secret.

**First transfer**

1. Create an entry for each secret in the password manager.
2. Generate the random keys there, or with `openssl rand -hex 32`.
3. Create the Blueprint in Render, which asks for every `sync: false` value.
4. Paste each value from the password manager into Render, then clear the clipboard.
5. Deploy. If a required value is missing, the API stops at startup and names the setting, never the value.

**Adding a secret later:** Render ignores new `sync: false` entries on a Blueprint that already exists. Enter the value in the dashboard *before* merging the code that needs it.

**Rotating**

- `API_KEYS` accepts several keys, so there is no downtime: add the new key, deploy, move the callers, remove the old key, deploy again.
- `MAKE_WEBHOOK_KEY` has one value on each side. Set `DUMP_PARSER=off`, change both sides, then set it back to `make`.

**If one leaks:** revoke it where it was issued first, then replace it in Render and the password manager. Removing it from git history is not enough.

### 5.7 Health checks

**The three public routes**

| Route | Proves | Used by |
|---|---|---|
| `/ping` | The API answers | Hourly check |
| `/health` | The API started, and which version | Render and the hourly check |
| `/ready` (new) | The API can reach the database | Hourly check only |

`GET /ready` runs one trivial query with a short timeout. It answers `200` or `503` with a fixed body, and never an error message, a host name or a version. Render's own check stays on `/health`, so a database problem doesn't restart the API in a loop.

**While it runs (Render).** Render calls `/health` every few seconds. It stops sending traffic after 15 seconds of failures and restarts the API after 60. A new version that never becomes healthy is cancelled.

**Every hour (GitHub Actions).** A scheduled workflow, which can also be run by hand:

1. Wakes the API and waits. It keeps retrying for up to **3 minutes**, because a sleeping free service takes about a minute to start.
2. Checks that `/ping` answers `{"ping": "pong"}`.
3. Checks that `/health` answers with `status` `ok`, and notes the version.
4. Checks that `/ready` answers `200`.
5. Fails only if the API is still not right after 3 minutes. GitHub then emails me.

Rules for the workflow:

- It holds no API key: all three routes are public.
- The API's address is an Actions secret. It isn't sensitive, but the repo and its logs are public, and strangers' visits would use up the free hours.
- It runs at an odd minute, not on the hour, when GitHub is busiest.

**Known limits**

- Scheduled runs can start late, so "hourly" is approximate.
- GitHub turns schedules off after 60 days without activity in a public repo. The run book says how to turn them back on.
- It doesn't check make.com.

### 5.8 Living with the free plan

- The API sleeps after 15 minutes without traffic. The next request takes about a minute.
- Each hourly check keeps it awake for about 15 minutes. That is about 200 of the 750 free hours a month.
- **Move to the paid plan when** the wait gets in my way, or Telegram goes live.
- **To move:** change the plan in `render.yaml` and move the migrations to `preDeployCommand`. The hourly check stays; its wait can get shorter.

### 5.9 Recovery

- **Bad deploy:** roll back to the previous one in Render. This doesn't undo migrations, which is why 5.2 matters.
- **Bad data:** restore the database to any point in the last 3 days. Render restores into a *new* database, so the API must then be pointed at it.
- Rehearse one restore before trusting production with real data.

### 5.10 Run book

`runbooks/render-production.md` covers the first deploy, adding and rotating a secret, a failed hourly check, rolling back, restoring, and moving to the paid plan.

## 6. Security and privacy

- Every endpoint still needs credentials. This epic adds one public route, `/ready`, approved on 2026-12-27.
- The database can't be reached from the internet.
- Logs never contain keys, tokens, addresses with secrets in them, or the text of a dump.
- Production data never goes to a development machine.
- Render stores the app's data and secrets. Its account is now as sensitive as the app itself.

## 7. Epic acceptance criteria

- [ ] The main workspace passes `make api-test`, `make web-test` and `make web-build` in under 30 seconds together.
- [ ] A push to `main` or `production` from each of the three role workspaces is refused, including `my-branch:main`; pushing a feature branch still works.
- [ ] In the main workspace, a push to `main` is refused without a matching record and goes through after `make release-check` passes. A push to `production` is always refused.
- [ ] A new commit after the check needs a new check.
- [ ] A failing test, a stopped database, uncommitted files or a run over 30 seconds adds no record.
- [ ] `.deployreqs` never holds more than 10 records and never appears in `git status`.
- [ ] The hook adds less than a second to a push.
- [ ] Merging a pull request into `main` on GitHub deploys nothing.
- [ ] Merging a pull request from `main` into `production` deploys it.
- [ ] A release that changes only `web/` doesn't rebuild the API, and one that also changes `api/` does.
- [ ] The startup log shows `app_env=production dump_parser=make`.
- [ ] Setting `DUMP_PARSER=dev` in production stops the deploy, and the previous version keeps serving.
- [ ] A protected route answers `401` without credentials and works with the production API key.
- [ ] The development API key is refused in production.
- [ ] A real dump with two things in it becomes two inbox items through the production make.com scenario.
- [ ] A connection to the database from outside Render is refused.
- [ ] `render.yaml` and the git history contain no secret and no user ID.
- [ ] With the database stopped, `/ready` answers `503` with no details, and `/health` still answers `200`.
- [ ] `/docs`, `/redoc` and `/openapi.json` answer `404` in production and still work in development.
- [ ] The hourly check passes against a sleeping API.
- [ ] A check pointed at a wrong address on purpose fails after 3 minutes and sends an email.
- [ ] One rollback and one database restore have been rehearsed with the run book.

## 8. Ticket breakdown

Unfolded on 2026-12-27. All tickets are backend tickets.

| # | Ticket | What it does | Depends on |
|---|---|---|---|
| 1 | [BE-123-pass-all-tests-in-main](../tickets/archived/backend/BE-123-pass-all-tests-in-main.md) | You set up the main workspace until every test passes (**human**) | none |
| 2 | [BE-124-store-last-10-test-runs](../tickets/archived/backend/BE-124-store-last-10-test-runs.md) | Read and write `.deployreqs` | none |
| 3 | [BE-125-run-release-check-in-30s](../tickets/backend/BE-125-run-release-check-in-30s.md) | `make release-check` runs every suite and records a pass | BE-123-pass-all-tests-in-main, BE-124-store-last-10-test-runs |
| 4 | [BE-126-decide-who-can-push](../tickets/archived/backend/BE-126-decide-who-can-push.md) | The push rules, as one shell function | BUG-004-release-script-gaps |
| 5 | [BE-127-block-untested-pushes](../tickets/archived/backend/BE-127-block-untested-pushes.md) | The pre-push hook and `make hooks-install` | BE-125-run-release-check-in-30s, BE-126-decide-who-can-push |
| 6 | [BE-128-add-ready-database-check](../tickets/archived/backend/BE-128-add-ready-database-check.md) | Public `GET /ready` | none |
| 7 | [BE-129-hide-api-docs-in-production](../tickets/archived/backend/BE-129-hide-api-docs-in-production.md) | `/docs`, `/redoc` and `/openapi.json` off in production | none |
| 8 | [BE-130-describe-render-setup-in-code](../tickets/archived/backend/BE-130-describe-render-setup-in-code.md) | `render.yaml`, its build filter, and a check that it holds no secret | BUG-004-release-script-gaps, BE-128-add-ready-database-check, BE-129-hide-api-docs-in-production |
| 9 | [BE-131-write-secrets-and-deploy-guide](../tickets/archived/backend/BE-131-write-secrets-and-deploy-guide.md) | Run book: secrets, first deploy, rotation, leaks | BE-127-block-untested-pushes, BE-130-describe-render-setup-in-code |
| 10 | [BE-132-launch-production-on-render](../tickets/archived/backend/BE-132-launch-production-on-render.md) | You do the first deploy and check it (**human**) | BE-123-pass-all-tests-in-main, BE-131-write-secrets-and-deploy-guide |
| 11 | [BE-133-check-production-every-hour](../tickets/archived/backend/BE-133-check-production-every-hour.md) | The hourly check and its email | BE-128-add-ready-database-check, BE-132-launch-production-on-render |
| 12 | [BE-134-practice-rollback-and-restore](../tickets/backend/BE-134-practice-rollback-and-restore.md) | Run book: recovery, then rehearse it (**part human**) | BE-132-launch-production-on-render, BE-133-check-production-every-hour |

- **Done:** 123, 124, 126 to 132 and BUG-004. Nacho reported the first production deployment as verified on 2026-12-30. 125 is merged but still in `review`: one of three runs beside another workspace's tests hit the time limit ([sweep up to 8a21761](../reviews/2026-12-30-8a21761.md)).
- **Can start now:** 133. 134 follows it: don't trust production with real data before that.
- **Still to observe, with the next releases:** checks 10 and 11 of 132, whether a web-only release skips the build and whether a mixed one builds.
- **Protecting `production`:** decided on 2026-12-29. [BUG-006-production-accepts-direct-pushes](../tickets/archived/bugs/BUG-006-production-accepts-direct-pushes.md) replaced the push in §5.3 with a pull request. The GitHub ruleset is on since 2026-12-30.
- **Not ticketed on purpose:** the production Telegram bot, moving to the paid plan (the run book explains it), hosting the web app, and the worker and Redis.

## 9. Risks

- **The API is asleep when a machine calls it.** Callers need a timeout longer than a minute, or a retry.
- **A migration breaks the running version.** Mitigation: the rule in 5.2.
- **make.com is off or out of credits.** Each dump is saved as one item. The hourly check won't notice this.
- **The test suite outgrows 30 seconds.** Speed it up or raise the limit on purpose; don't drop tests to fit.
- **The build filter skips a real API change.** Render's docs don't say whether it compares a whole push or only the last commit. The first deploy tests this; Manual Deploy ignores the filter.
- **Render changes its free plan.** Moving to the paid plan is a small change.

## 10. Open questions (answer in place)

1. `/health` stays `ok` when the database is down. Add a public `GET /ready` that runs a trivial query and answers only `200` or `503`? The hourly check would call it. Render's own check would stay on `/health`, so that a database problem doesn't restart the API in a loop.
   - Answer: Yes, public, answering only `200` or `503`. (answered)
2. How do I use production before the web app is hosted?
   - Answer: The local web app with `API_URL` pointing at Render, and the current Clerk instance. (answered)
3. Telegram in production?
   - Answer: Off for the first deploy, then a separate production bot. (answered)
4. FastAPI serves `/docs` and `/openapi.json` to anyone. Turn them off in production?
   - Answer: Yes, turned off in production. (answered)
5. Start with an empty database, or copy the development data?
   - Answer: Empty. (answered)
6. Which region? It can't be changed later without recreating the services.
   - Answer: Oregon or Virginia, whichever is faster from Mexico City. Measured before the first deploy. (answered)
7. Which branch does Render deploy, given that merges on GitHub skip the hook?
   - Answer: a separate `production` branch, guarded by the same hook. (answered)
