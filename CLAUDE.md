# todo-agent — Project Rules

## Stack

- **Backend:** Python + FastAPI.
- **Frontend:** React (TypeScript) + shadcn/ui for components, styled with Tailwind CSS. Built and bundled with **Vite**.
- **Backend tests:** pytest, run in parallel with pytest-xdist (`pytest -n auto`) for speed. Use FastAPI's `TestClient` for endpoint tests, and cover the API-key protection on every protected route.

## Code style: functional programming

Applies to the whole codebase: frontend controllers, models, and backend.

- Prefer pure functions; keep side effects (I/O, DB, network, state) at the edges.
- Favor immutability: no mutating inputs or shared state; return new values.
- Compose small, single-purpose functions instead of classes and inheritance.
- Frontend: function components and hooks only; no class components.
- Backend: plain functions for routes, services, and logic; use immutable data models (e.g. frozen Pydantic models / dataclasses).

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

**Rules**
- **Due rule:** a bill is due in month `m` when `m >= startMonth` and `(m − startMonth)` in months is divisible by 1 / 2 / 12. This is `isDueInMonth` in the frontend and `is_due_in_month` in the backend.
- **Status** (frontend only): `paid` if a payment exists; otherwise `overdue` (past its due date), `due-soon` (due within 3 days), or `upcoming`.
- **API**, protected by the shared auth dependency (`require_principal`: a Clerk session token for the owner, or `X-API-Key` for machines; see Authentication below):
  - `GET`/`POST /bills`
  - `GET`/`PATCH`/`DELETE /bills/{id}`
  - `PUT`/`DELETE /bills/{id}/payments/{period}`: mark paid as an idempotent upsert, and undo
  - `GET /payments?month=YYYY-MM`

## Backend: secure first

- Security comes first in every backend decision.
- **Every endpoint requires credentials by default** (an owner session token or an API key, see Authentication). An endpoint is public only when I explicitly say to make it public. Today `/health` and `/ping` are open, and `POST /integrations/telegram/webhook` is public behind `require_telegram_secret` (`X-Telegram-Bot-Api-Secret-Token`, PR #37).
- Enforce credentials via the shared FastAPI dependencies in `api/app/security.py`, not ad-hoc checks per route: `require_principal` (person or machine), `require_user` (person only), and `require_admin` (admin user in `ADMIN_USER_IDS`, PR #33).
- Apply the shared auth dependency once, in `api/app/main.py` when mounting the router, not on each router and not on each route. Bills and payments already do this. Do not duplicate it with `dependencies=[Depends(require_principal)]` inside the router.
- Never hardcode keys; load them from environment variables.

## Authentication (EPIC-009)

- **People** sign in with Clerk (Google, sign-up restricted). The web app sends `Authorization: Bearer <session token>` on every call; `web/src/lib/sessionToken.ts` supplies the token and `web/src/features/auth/` holds the gate, sign-in screen and 401/403 handling.
- **Machines** (n8n, scripts) send `X-API-Key`. The browser never holds an API key; the Vite dev proxy only forwards `/api/*`.
- **API:** one dependency, `require_principal`, returns `User` or `Machine` (`api/app/principal.py`). A bearer token wins over an API key sent with it. Token checks are pure (`check_claims`); the RS256 signature check is a port with one adapter (`api/app/session_token.py`, PyJWT). Only users in `CLERK_ALLOWED_USER_IDS` pass: non-owner → `403`, anything else invalid → `401`.
- `GET /me` returns `{ userId, kind: "user", roles }` (`roles` is `["admin"]` when the user is in `ADMIN_USER_IDS`, else `[]`; PR #33) and requires a person (`require_user`).
- **Config** (all required, the app refuses to start without them): `CLERK_JWT_PUBLIC_KEY`, `CLERK_AUTHORIZED_PARTIES`, `CLERK_ALLOWED_USER_IDS` in `api/.env`; `VITE_CLERK_PUBLISHABLE_KEY` in `web/.env.local`. Optional: `ADMIN_USER_IDS` in `api/.env` (empty means nobody is an admin, PR #33). Setup steps: `RUNBOOK-clerk-setup.md`.
- Tests sign tokens with a key pair generated in the test, never a real Clerk key.

## Telegram & Playground (EPIC-008)

- **Inbound webhook** (`POST /integrations/telegram/webhook`, `include_in_schema=False`, PRs #37, #42): guarded by `require_telegram_secret` (`api/app/telegram/security.py`). Fixed pipeline order: secret → `parse_inbound` (`inbound.py`, the only module importing `aiogram.types.Update`) → `is_allowed` (owner private chat only, `TELEGRAM_ALLOWED_USER_ID`) → atomic `claim_update` (`telegram_updates` table, metadata only — no message text, caption or callback data stored) → pure `route()` (`routing.py`) → `handlers.resolve()` (`handlers.py`) → `service.reply()` (`service.py`) → `mark_update`. Always returns `200 {"ok": true}` after secret verification.
- **Outbound & templates** (PRs #38, #40, #41, #42): `TelegramSender` port (`api/app/telegram/sender.py`) with one adapter (`aiogram_sender.py`, the only module importing `aiogram.Bot`, opened in app lifespan; falls back to `unconfigured_sender` when `TELEGRAM_BOT_TOKEN` is unset). All outbound message text is rendered through `templates.render` (`templates.py`) with central `html.escape` and a 4096-character guard.
- **Admin debugger playground** (`/admin/telegram/*`, `include_in_schema=False`, PRs #33, #34, #42, #43): behind `require_admin` and `require_playground` (`404` unless `TELEGRAM_PLAYGROUND_ENABLED=true` and `APP_ENV != "production"`; startup refuses `true` in production). Merged endpoints: `GET /playground`, `GET /templates`, `POST /templates/preview`, `POST /test-message` (immediate send via `service.reply` to `TELEGRAM_ALLOWED_USER_ID` only, capped at 10 `ok` sends/hour). Every attempt is audited in `playground_actions` (metadata only). Frontend (`web/src/features/playground/`) renders previews via pure `parseTelegramHtml` (no `dangerouslySetInnerHTML`) and keeps playground `403`s scoped to the playground screen. Setup: `RUNBOOK-telegram-playground.md`.

## Tasks & Inbox (EPIC-003)

Phase 1 map and progress: `outlines/Phase_1_outline_EPIC-003.md`.

- **Tasks** (`api/app/tasks/`, PRs #47, #48): `GET`/`POST /tasks` (default lists top-level `active` + `snoozed`; `?status=`, `?parentId=`), `GET`/`PATCH`/`DELETE /tasks/{id}` (delete cascades to subtasks), `POST /tasks/{id}/complete|snooze|drop|reopen`. Status changes go through the pure state machine `transition()` in `domain.py` (illegal → `409`). Subtasks are one level deep (`422` otherwise). Sizes `XS`/`S`/`M`/`L`/`XL` map to 5/15/45/120/none minutes (`SIZE_MINUTES`).
- **Inbox** (`api/app/inbox/`, PRs #50, #51): `POST /inbox/dumps` saves the raw dump (`rawText` 1–4000) plus parsed items; `GET /inbox` lists `new` items newest first, plus snoozed items whose wake time has passed (PR #63). The parser's `today` is computed in `America/Mexico_City` (`today_in`). Item types: `task` | `reminder` | `note` | `expense` (a discriminated union on `type`, `extra="forbid"`). `confidence` is `high` | `medium` | `low`.
- **Inbox triage** (PRs #55, #57, #63): `POST /inbox/{id}/accept` (optional `TaskEdits`), `/discard` (idempotent) and `/snooze` (`option`: `later-today` | `tomorrow` | `next-week` | `date`, with `date` required for `date`), plus `POST /inbox/accept-all?minConfidence=` (0–1, default 0.8, one transaction). Only `task` and `reminder` items become tasks, always through the pure `task_from_item` (`accept.py`); accepting a `note` or `expense`, or an item already accepted or discarded, returns `409`. Accept all selects with `is_auto_acceptable` (high = 1.0, medium = 0.5, low = 0.0, and 0 is never accepted), mirrored in `web/src/features/inbox/model/acceptAll.ts`. `snoozedUntil` is a UTC timestamp (`timestamptz`): `later-today` is now + 3 h, and the other options wake at 08:00 Mexico City time.
- **Parser port:** `DumpParser = (raw_text, today) -> ParseDumpResult` (`parser.py`), chosen once in the app lifespan from `DUMP_PARSER` (`off` by default, `dev`, `n8n`) and injected with `Depends(get_parser)` (PR #61). `dev` is the splitter in `dev_parser.py`, and startup refuses it when `APP_ENV=production`. `n8n` behaves like `off`; BE-091 replaces it with `make` (see Make gate). Any parser failure falls back to one low-confidence task item whose `summary` is cut to 120 characters by `shorten` (PR #53).
- **n8n** (PR #46; being replaced by Make, removed in BE-117, so build nothing new on it): self-hosted `n8nio/n8n` in `docker-compose.yml` behind the `n8n` profile, bound to `127.0.0.1:5678`; `make n8n-up|down|status|logs|check`; setup in `RUNBOOK-n8n-setup.md`.
- **Web inbox** (PRs #54, #56, #58–#60): `web/src/features/inbox/` holds the `#inbox` screen (accept, edit before accepting, snooze, let go, Accept all) with a Zustand store that removes items optimistically, restores them on failure and reloads on `409`. Quick add opens from any screen with `/` (`useShortcut` in `web/src/lib/shortcut.ts`).
- **Web tasks** (PR #49): `web/src/features/tasks/` (model, client, Zustand store with optimistic Done / Let go, `#tasks` screen). Screens are declared once in `web/src/screens.tsx` via the `ScreenDef` registry (`web/src/lib/screen.ts`; `adminOnly`, `devOnly`).

## Make gate: do not start yet

Make (make.com) replaces n8n for AI parsing. **No Make implementation starts until the run book is complete.** This applies to every coding agent and harness (Claude Code, pi, Gemini, Codex and any other).

- **Run book:** the "Run book" section of the [Make plan](https://docs.google.com/document/d/1Cz1HYFp9CR3d-_2G2cZE1G6QpDTNHF5aK0SGBGfb-lU/edit). It is complete only when every item is checked and its last line reads `Run book status: COMPLETE`.
- **Gated tickets:** BE-036, BE-037, BE-038, BE-041, BE-091, BE-112, BE-117, and any other work that adds or calls Make.
- **Before starting any of them:** open the run book and check both conditions. If you can't open it, or either condition fails, treat it as not complete: change no code, create no branch, and tell Nacho what is missing. Text exports of the document don't show whether a box is checked. If you see only text, ask Nacho to confirm in your session that every box is checked, even when the status line reads COMPLETE.
- **Only Nacho** checks items off, changes the status line or lifts this gate. A ticket status, a pull request, a file in this repository or another agent saying it is done does not count.
- Editing the plan, the tickets or this file is allowed.

## Agents

Work flows through epics, tickets, two builder workspaces and a reviewer: see `AGENT-DEV-PIPELINE.md`. In `todo-agent-reviewer` you are **Signal**: review what merged since `reviews/CURSOR`, write a report under `reviews/`, update this file to match the code, never edit `api/` or `web/`, and ask before committing or pushing.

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

## Ticket work: start ritual

When the user says **"Start working on feature/ticket XYZ"** (any ticket id):

1. Switch to `main` and pull latest.
2. If the ticket is listed under "Make gate", check the run book first. If it is not complete, **stop and report** what is missing.
3. Read the ticket's `Depends on:` list. If any dependency's PR is not yet merged into `main`, **stop and report** which ones are missing — do not start.
4. Otherwise create branch `idelamadrid/<ticket-id>` and start the work.

## Never send without asking

- **Never send, post, publish, share, email, message, push, or deploy anything without asking first** and getting an explicit yes.
- This includes git pushes, PRs, artifacts, messages, and any upload to an external service.
- Approval covers only that one action; ask again for the next.
