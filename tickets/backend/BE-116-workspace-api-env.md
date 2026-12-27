# BE-116: `api/.env` for another workspace (run and curl the API)

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** none (infra) · Milestone I2 ([outline](../../outlines/Infra_outline_reviewer-workspace.md))
- **Assigned agent / harness / model:**
- **Depends on:** BE-115
- **Can run in parallel with:** FE-053
- **Public endpoint?** no (no endpoints)
- **Review size:** ~70 lines, 3 files, ~8 min

## Goal

With one command, the reviewer workspace can run `make api-dev` against its own database, call routes with its own API key, and run migrations, so Signal can check behaviour by hand (for example the BE-114 `curl`) and not only through tests.

## Why this ticket exists

Tests alone don't show a route working end to end, and `CLAUDE.md` asks for live checks. The reviewer clone has no `api/.env`, so the app refuses to start: Clerk settings are required, and there are no `API_KEYS`.

## Read first

- `api/.env.example`, `api/app/settings.py` (which settings are required at startup), `runbooks/clerk-setup.md`.
- BE-115's script (reuse its role and its refusal rules).

## Design

- **Pattern:** Least privilege. The reviewer gets its own API key and its own database, and no outbound credentials.

## Packages

None new.

## Details

**Files:** `scripts/workspace_test_env.sh` (changed, or a sibling `workspace_api_env.sh`), `Makefile` (changed), `runbooks/workspace-test-env.md` (changed).

`make workspace-api-env name=reviewer dest=../todo-agent-reviewer`:

1. Creates the database `todo_agent_<name>` owned by `todo_agent_<name>` (BE-115's role) if it's missing, then runs `make api-migrate` against it.
2. Writes `<dest>/api/.env` (mode `600`) with:
   - `API_KEYS=<fresh random key>`, used only by this workspace. The key also goes into `<dest>/.api-key` (mode `600`, gitignored) so `curl -H "X-API-Key: $(cat .api-key)"` works without printing it.
   - `CLERK_JWT_PUBLIC_KEY`, `CLERK_AUTHORIZED_PARTIES`, `CLERK_ALLOWED_USER_IDS` copied from the owner's `api/.env`. These are a public key and IDs, not secrets.
   - `APP_ENV=development`.
   - **Not copied:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `MAKE_*` keys and webhook addresses, `ADMIN_USER_IDS`, and `TELEGRAM_PLAYGROUND_ENABLED` (left unset). The reviewer can never send a real Telegram message.
3. Same refusals as BE-115 (`dest` is not this workspace, no overwriting without `force=1`).
4. Adds `.api-key` to `.gitignore`.

## Steps

1. Database creation plus migration for the workspace role.
2. Write `api/.env` and `.api-key`.
3. Runbook section.

## Tests

Checked by hand (see below).

## Acceptance criteria

- [ ] In `todo-agent-reviewer`: `make api-dev` starts; `curl -H "X-API-Key: $(cat .api-key)" 127.0.0.1:8000/tasks` → `200`; without the key → `401`
- [ ] The reviewer `api/.env` contains no Telegram, Make or admin values (`grep -c` for those keys → 0)
- [ ] Nothing secret is printed while it runs
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
make workspace-api-env name=reviewer dest=../todo-agent-reviewer
cd ../todo-agent-reviewer && make api-dev   # second terminal: the curl above
```

## Review guide

1. The deny list (Telegram, Make, admin) is explicit and tested by `grep`.
2. The API key is per workspace and can be rotated by running it again.

## Out of scope

- Signing in to the web app from the reviewer workspace (a Clerk session is a human step).
- Port clashes: the reviewer runs `api-dev` only while the backend workspace's dev server is stopped, or passes another port. Document it; no new flag needed.

## Notes / log
