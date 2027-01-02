# todo-agent — Project Rules

## Stack

- **Backend:** Python + FastAPI.
- **Frontend:** React (TypeScript) + shadcn/ui for components, styled with Tailwind CSS. Built and bundled with **Vite**.
- **Backend tests:** pytest, run in parallel with pytest-xdist (`pytest -n auto`) for speed. Use FastAPI's `TestClient` for endpoint tests, and cover the API-key protection on every protected route.
- **Test database for manual checks:** the director's `make db-test-create` builds an empty `<dev-db>_test`; `make db-test-reset` rebuilds only that one. `db=test` works on `api-dev`, `api-migrate`, `db-psql` and `db-backup`, and `api-dev db=test` sets `DUMP_PARSER=off` unless you pass another value (BE-121, BE-122). `api-test` keeps its own throwaway databases.

## Node version

Every workspace uses the exact Node version in `.nvmrc`. `web/package.json` (`engines`) requires the same one, and `web/.npmrc` makes `npm ci` and `npm install` fail on any other.

**After pulling a `main` that changes `.nvmrc` or `web/package-lock.json`**, run this once in the workspace, before any web work:

```bash
. ~/.nvm/nvm.sh && nvm install && (cd web && npm ci)   # nvm install reads .nvmrc
node -v                                                # must match .nvmrc
make web-test && make web-build
```

- A new shell starts on nvm's default version. Run `. ~/.nvm/nvm.sh && nvm use` first in each one; agents whose commands each open a new shell put it in front of every Node command.
- `make web-test`, `make web-build` and `npm run` don't check the version, so check `node -v` yourself.
- On `EBADENGINE`, switch Node. Never use `--force`, turn off `engine-strict`, or edit `engines` to get past it.
- To change the version, update `.nvmrc`, `engines` and the lockfile together, in their own ticket.

## Database setup: director only

Every clone shares the same Postgres and Redis containers. Only the **director**, working in the `todo-agent` clone, may change their setup or open them. The backend, frontend and reviewer roles never do, even to fix a broken database: stop and ask the director.

| Role | May run |
|---|---|
| Director (`todo-agent`) | everything. Only the director runs `web-prod`, which changes real data |
| Reviewer | every `db-*` and `api-*` target, but only on a disposable stack: `.claude/skills/sweep/scripts/throwaway.sh <ref> <command>`. Never on the shared containers |
| Backend | `api-migrate` and `api-dev`, plus `api-revision` and `api-test` to write and test its tickets. No `db-*` target |
| Frontend | `web-dev`, plus `web-test` and `web-build` to check its tickets. No `db-*` or `api-*` target |

- **Director only, on the shared containers:** every `make db-*` target; any `docker` command that creates, stops or removes these containers or their volumes; and edits to `.env.db` (in any clone), `.env.db.example`, `docker-compose.yml` and `scripts/db-guard.sh`.
- Migrations in `api/migrations/` stay backend work.
- `scripts/db-guard.sh` refuses every `db-*` target unless the clone has the local git setting `todo-agent.release=true`, the push gate's mark, or is a disposable clone: `todo-agent.disposable=true` and a `COMPOSE_PROJECT_NAME` starting with `sweep-`, both set by `throwaway.sh`. Never set either by hand in another clone.
- It also refuses a `.env.db` with a missing or empty setting. It can't see direct `docker` commands, file edits, or who runs an `api-*` or `web-*` target, so the rule itself covers those.

## Code style: functional programming

Applies to the whole codebase: frontend controllers, models, and backend.

- Prefer pure functions; keep side effects (I/O, DB, network, state) at the edges.
- Favor immutability: no mutating inputs or shared state; return new values.
- Compose small, single-purpose functions instead of classes and inheritance.
- Frontend: function components and hooks only; no class components.
- Backend: plain functions for routes, services, and logic; use immutable data models (e.g. frozen Pydantic models / dataclasses).

## Infra code: shell, not Python

Code that builds, tests, releases, deploys or monitors the app is infra. It isn't part of the app.

- Write it as shell scripts in `scripts/` at the repo root, reached through `make` targets. Never put it under `api/`, and never write it in Python.
- It must run without the project's virtualenv: `bash` 3.2 (what macOS has), `git`, `jq`, `curl`. Name any other tool in the ticket, and fail with a clear message when it is missing.
- Fail closed: a check that can't run is a failure, never a pass.
- `api/scripts/` is only for commands that use the app's own code, such as `telegram_webhook.py` and `export_make_schemas.py`.
- `scripts/release-records.sh` and `scripts/release-check.sh` (BE-124, BE-125) are the examples to follow.

## Domain model: bills & payments

One model, shared by frontend and backend. Change both sides together.

- **Sources of truth:**
  - Frontend: `web/src/features/bills/model/types.ts`, with logic in `schedule.ts`.
  - Backend: `api/app/bills/` (`schemas.py`, `models.py`, `domain.py`).
- **JSON on the wire is camelCase.** Python stays snake_case and uses Pydantic `alias_generator=to_camel`.
- **Money is always integer cents** (`estimatedCents`, `actualCents`, 0–1 000 000 000). Never use floats. Each bill has its own currency (`MXN` | `USD`), and totals are per currency, never converted.
- **Months are `YYYY-MM` strings and dates are `YYYY-MM-DD`.**

**Bill**

| Field | Type / rules |
|---|---|
| `id` | UUID, server-generated |
| `name` | 1–80 characters, trimmed |
| `note` | 0–200 characters, default `""` |
| `line` | `utilities` \| `telecom` \| `streaming` \| `software` (the category; each is one "line" on the network map) |
| `currency` | `MXN` \| `USD` |
| `estimatedCents` | int; the expected amount |
| `dueDay` | 1–31; clamped to the month's last day when displayed |
| `recurrence` | `monthly` \| `bimonthly` \| `yearly` |
| `startMonth` | `YYYY-MM`; the first month it's due |
| `createdAt` / `updatedAt` | server-managed, UTC |

**Payment**: at most one per bill per period. The primary key is `(billId, period)`, and deleting a bill deletes its payments.

| Field | Type / rules |
|---|---|
| `billId` | UUID → Bill |
| `period` | `YYYY-MM`; the bill must be due that month |
| `actualCents` | int; what was actually paid. It replaces the estimate in totals |
| `paidAt` | `YYYY-MM-DD` |

**Expense** (EPIC-002). Backend in `api/app/expenses/` (BE-135 to BE-138); web in `web/src/features/expenses/` (FE-056 to FE-058), with `model/types.ts` mirroring `schemas.py`. `PaymentType` on the web is in `web/src/lib/paymentType.ts`.

| Field | Type / rules |
|---|---|
| `id` | UUID, server-generated |
| `description` | 1–120 characters, trimmed |
| `amountCents` | int, 1–1 000 000 000 (never 0) |
| `currency` | `MXN` \| `USD` |
| `category` | `ExpenseCategory`, default `other`. It includes every bill `line`; a new `Line` needs a category too |
| `paymentType` | `credit` \| `debit` \| `cash` \| `transfer` \| `other`, or null when unknown, never guessed. `PaymentType` lives in `api/app/bills/schemas.py` |
| `spentOn` | `YYYY-MM-DD` |
| `note` | 0–200 characters, trimmed, default `""` |
| `inboxItemId` | UUID or null; unique |
| `billId` + `billPeriod` | both set or both null; unique together, → Payment |
| `createdAt` / `updatedAt` | server-managed, UTC |

- Deleting an inbox item, a payment or a bill clears the link and keeps the expense (`ON DELETE SET NULL`).
- In `ExpenseUpdate`, a field that wasn't sent holds pydantic's `MISSING`, and only `paymentType` accepts `null`. Read changes with `model_dump(exclude_unset=True)`.

**Rules**
- **Due rule:** a bill is due in month `m` when `m >= startMonth` and `(m − startMonth)` in months is divisible by 1 / 2 / 12. This is `isDueInMonth` in the frontend and `is_due_in_month` in the backend.
- **Status** (frontend only): `paid` if a payment exists; otherwise `overdue` (past its due date), `due-soon` (due within 3 days), or `upcoming`.
- **API**, protected by the shared auth dependency (`require_principal`: a Clerk session token for the owner, or `X-API-Key` for machines; see Authentication below):
  - `GET`/`POST /bills`
  - `GET`/`PATCH`/`DELETE /bills/{id}`
  - `PUT`/`DELETE /bills/{id}/payments/{period}`: mark paid as an idempotent upsert, and undo
  - `GET /payments?month=YYYY-MM`
  - `GET`/`POST /expenses` and `GET`/`PATCH`/`DELETE /expenses/{id}` (BE-138). `GET` takes `from` and `to` together (both included, at most 366 days; the current month in Mexico City without them), plus `category`, `paymentType` and `currency`. A `spentOn` after today in Mexico City is `422`. An expense with a `billId` accepts only a `note` change; any other change, or a delete, is `409`
  - `POST /now` and `POST /now/{suggestionId}/action` (see What now?)
  - `POST /focus-sessions` and `PATCH /focus-sessions/{id}` (see Focus sessions)

## Web screens and navigation

Screens are declared once, in `web/src/screens.tsx`. Each needs a `group` (`money`, `plan` or `other`), and the rail, the phone strip and the phone menu all read the same `groupNav` (FE-078).

## Backend: secure first

- Security comes first in every backend decision.
- **Every endpoint requires credentials by default** (an owner session token or an API key, see Authentication). An endpoint is public only when I explicitly say to make it public. Today `/health`, `/ping` and `/ready` are open, and `POST /integrations/telegram/webhook` is public behind `require_telegram_secret` (`X-Telegram-Bot-Api-Secret-Token`, PR #37).
- Enforce credentials via the shared FastAPI dependencies in `api/app/security.py`, not ad-hoc checks per route: `require_principal` (person or machine), `require_user` (person only), and `require_admin` (admin user in `ADMIN_USER_IDS`, PR #33).
- Apply the shared auth dependency once, in `api/app/main.py` when mounting the router, not on each router and not on each route. Bills and payments already do this. Do not duplicate it with `dependencies=[Depends(require_principal)]` inside the router.
- Never hardcode keys; load them from environment variables.

## Authentication (EPIC-009)

- **People** sign in with Clerk (Google, sign-up restricted). The web app sends `Authorization: Bearer <session token>` on every call; `web/src/lib/sessionToken.ts` supplies the token and `web/src/features/auth/` holds the gate, sign-in screen and 401/403 handling.
- **Machines** (scripts) send `X-API-Key`. The browser never holds an API key; the Vite dev proxy only forwards `/api/*`.
- **API:** one dependency, `require_principal`, returns `User` or `Machine` (`api/app/principal.py`). A bearer token wins over an API key sent with it. Token checks are pure (`check_claims`); the RS256 signature check is a port with one adapter (`api/app/session_token.py`, PyJWT). Only users in `CLERK_ALLOWED_USER_IDS` pass: non-owner → `403`, anything else invalid → `401`.
- `GET /me` returns `{ userId, kind: "user", roles }` (`roles` is `["admin"]` when the user is in `ADMIN_USER_IDS`, else `[]`; PR #33) and requires a person (`require_user`).
- **Config** (all required, the app refuses to start without them): `CLERK_JWT_PUBLIC_KEY`, `CLERK_AUTHORIZED_PARTIES`, `CLERK_ALLOWED_USER_IDS` in `api/.env`; `VITE_CLERK_PUBLISHABLE_KEY` in `web/.env.local`. Optional: `ADMIN_USER_IDS` in `api/.env` (empty means nobody is an admin, PR #33). Setup steps: `runbooks/clerk-setup.md`.
- Tests sign tokens with a key pair generated in the test, never a real Clerk key.

## Telegram & Playground (EPIC-008)

Load the `telegram` skill (`.claude/skills/telegram/SKILL.md`) before changing or reviewing Telegram or playground code.

## Tasks & Inbox (EPIC-003)

Load the `tasks-inbox` skill (`.claude/skills/tasks-inbox/SKILL.md`) before changing or reviewing tasks, inbox, parser or make.com code.

## What now? (EPIC-003, M9)

`api/app/now/` holds the pure engine, the `suggestions` table and the routes (BE-101 to BE-106).

- `domain.py`: `is_candidate` over a `TaskSnapshot` (awake, fits time and context, do date reached, no open steps). `availableMinutes` is 5, 15, 30 or 60 (60 means "60+"); `XL` never fits. Energy is scored, not filtered.
- `scoring.py`: `score`, `rank`, `pick` (one plus up to two alternates). Weights are in `WEIGHTS`; no clock or randomness, so callers pass `today`.
- `why.py`: `why_line`, a fixed template of at most three calm phrases (BE-103).
- `models.py`, `repository.py`: one `suggestions` row per main pick, with its score factors; deleting a task deletes them (BE-104).
- `router.py`: `POST /now` returns one task, its why and up to two alternates, or `task: null`; a body is required, `{}` is enough (BE-105). `POST /now/{suggestionId}/action` records `started`, `rerolled` or `not-today` once (`409` after that); `not-today` snoozes to tomorrow, Mexico City (BE-106).
- A task rerolled or marked not-today within 6 hours is left out while another candidate exists (`without_recent_skips`); if all were skipped, the skip penalty ranks them.
- Web: `web/src/features/now/` is the `#now` screen (`n` opens it): two skippable questions, then one card with Start, Another and Not today. Flow rules live in `model/flow.ts`; the third Another offers a break (FE-045 to FE-048).

## Focus sessions (EPIC-003, M11)

- `api/app/focus/`: `focus_sessions` table, 1–180 `plannedMinutes`, outcome `done`, `more-time`, `stuck` or `abandoned` (BE-107). Deleting a task deletes its sessions.
- `POST /focus-sessions` returns `409` for a task that isn't awake; `PATCH` ends a session once (`409` after that), and `done` completes the task in the same transaction (BE-108).
- Web: `web/src/features/focus/` holds the timer; the steps after Start live in `features/now/model/flow.ts` and `NowFocus.tsx` (FE-049, FE-050).

## Production (EPIC-014)

- `render.yaml` describes the API on Render, which deploys the `production` branch, never `main`. Secrets are listed there by name only (`sync: false`); a person types the values into Render. Steps: `runbooks/render-production.md` (PRs #117, #118).
- **A new field in `Settings`** must be listed in `render.yaml`, or in the omitted list of `scripts/tests/render-blueprint.test.sh`. Otherwise `make infra-test` fails. That check needs `yq` (PR #117).
- The old version keeps running while migrations apply, so every migration must work with the code already deployed.
- With `APP_ENV=production`, `/docs`, `/redoc` and `/openapi.json` answer `404` (BE-129).
- `make web-prod` runs the local web app against the production API, using `PROD_API_URL` from `web/.env.local` or `web/.env`. Everything changed there is real data (PR #119).
- **Release budget** (BUG-005): `scripts/release-check.sh` takes `RELEASE_BUDGET_SECONDS`, a whole number 1 to 600, default 60. Unset, it reads the untracked repo-root `.env`; an explicitly set variable wins over that file, and a bad value refuses to start. Each record stores its `budgetSeconds`.
- **Hourly check** (BE-133): `scripts/check-health.sh` wakes the API and checks `/ping`, `/health` and `/ready`, running from GitHub Actions (`.github/workflows/production-health.yml`) when the repo variable `PRODUCTION_HEALTH_ENABLED` is `true`, with the address in the Actions secret `PRODUCTION_API_URL`. It gives up after 3 minutes and never prints the address.

## Netlify (EPIC-016)

- The web app is a static site on Netlify: `netlify.toml` names the three build settings, and `scripts/netlify-build.sh`, `netlify-ignore.sh` and `netlify-headers.sh` do the rest. A test guard per script runs in `make infra-test`.
- `_redirects` (`/api/*` to the API) and `_headers` (the security headers, with the content policy only reporting until BE-169) are written at build time, never committed. Runbooks: `runbooks/netlify-production.md` and the Render run book.
- The settings `API_URL` and `VITE_CLERK_PUBLISHABLE_KEY` live in Netlify's dashboard, not the repo; the build refuses any other `VITE_*` variable, a wrong Node version or a missing/wrong setting instead of publishing.
- **Every API answer says `Cache-Control: no-store`** (BE-161), one middleware in `api/app/http_cache.py` — a route that sets its own value keeps it.
- **The browser wakes the API first** (FE-072 to FE-074): every API call awaits the shared wake gate (`web/src/lib/apiGate.ts`) before it fetches a token, sends exactly once, and calls `noteAnswer()`. A request that gets no clear answer after sending says it may have been saved (FE-077); nothing is retried automatically. New API callers follow the same gate order.

## Naming: `make` and make.com

- **`make`** is the command-line tool that runs the `Makefile` targets (`make api-test`).
- **make.com** is the automation app that runs our scenarios. Always write it as "make.com" in new text, never "Make" alone.
- In new file, skill and workflow names, use `make-com` or `make_com`. Older names (`integrations/make/`, `api/app/make/`, `MAKE_*` settings, `MakeError`) and older documents mean make.com and keep their names until a ticket changes them.
- Before opening a pull request that touches `integrations/make/`, load the `make-com-security` skill (`.claude/skills/make-com-security/SKILL.md`) and run its check. Every agent does this, whatever its harness.

## Make gate: lifted

Nacho completed the [Make run book](https://docs.google.com/document/d/1Cz1HYFp9CR3d-_2G2cZE1G6QpDTNHF5aK0SGBGfb-lU/edit) and lifted the gate on 2026-12-25. Make tickets (BE-041, BE-091, BE-112, BE-117) follow the normal start ritual: check `Depends on:` and start. BE-036 and BE-037 are blocked again for another reason: EPIC-013 question 3 comes first (PR #113).

- The "Do not start" notes and `blocked (Make run book not complete)` statuses still in those tickets are out of date. This section replaces them.
- Never paste a Make key or webhook address into a chat, a ticket, a document or the repository.

## Agents

Work flows through epics, tickets, two builder workspaces and a reviewer: see `AGENT-DEV-PIPELINE.md`. In `todo-agent-reviewer` you are **Signal**: review what merged since `reviews/CURSOR` (committed code and its automated tests only, never live demos or servers), write a report under `reviews/`, update this file to match the code, never edit `api/` or `web/`, and ask before committing or pushing.

## Design: premium everywhere

- Everything user-facing must look **premium**: refined, polished, intentional — never default or templated.
- Typography: a deliberate type scale, generous line-height, a quality font pairing (no browser defaults).
- Spacing: generous whitespace, consistent spacing scale, clear visual hierarchy.
- Color: restrained palette with one accent; define colors as tokens; support light and dark mode.
- Details: subtle shadows, soft radii, smooth transitions and micro-interactions, crisp icons.
- Polish every state: hover, focus, active, loading, empty, error.
- Responsive and accessible: works at phone width, good contrast, keyboard-friendly.

## Communication

- Keep responses **shorter than usual**: lead with the result, skip filler and long recaps.
- Do not use the webdev tools unless the user explicitly asks.
- Do not use `claude-in-chrome` for frontend tasks unless the user asks. Check with tests and the build, and say the change was not checked in a browser.

## Ticket work: start ritual

When the user says **"Start working on feature/ticket XYZ"** (any ticket id):

1. Read the ticket's `PR target:` line. That is its **base branch**; without the line, it is `main`. Switch to the base branch and pull latest. If it doesn't exist on `origin`, **stop and say so**.
2. Read the ticket's `Depends on:` list. If any dependency's PR is not yet merged into that dependency's own base branch, **stop and report** which ones are missing — do not start.
3. Otherwise create branch `idelamadrid/<ticket-id>` from the base branch and start the work.

**EPIC-002 (Expenses):** `BE-` tickets use `feat/expenses-backend` and `FE-` tickets use `feat/expenses-frontend`. Their pull requests never target `main`.

## Never send without asking

- **Never send, post, publish, share, email, message, push, or deploy anything without asking first** and getting an explicit yes.
- This includes git pushes, PRs, artifacts, messages, and any upload to an external service.
- Approval covers only that one action; ask again for the next.
- **"Publish" means commit, push, and open a PR.** Saying it once is explicit approval for all three steps, in that order.
- **"Publish" opens the PR against the ticket's `PR target:`**, and against `main` only when the ticket has no such line. Always pass it: `gh pr create --base <PR target>`, because `gh` uses `main` by default. Then check it with `gh pr view --json baseRefName`. If the target doesn't exist on `origin`, stop and ask.
- **Never use `git push --no-verify`.** If the pre-push hook refuses, report why. It runs in clones where `make hooks-install` was run: only `todo-agent` may push `main`, and only with a passing `make release-check` record. It doesn't see merges made on GitHub (BE-127).
- **`production` changes only through a pull request from `main`** (BUG-006). A GitHub ruleset and the hook both refuse a direct push. Nothing on GitHub checks that `make release-check` passed, so run it on the exact commit first. Steps: `runbooks/render-production.md`.
