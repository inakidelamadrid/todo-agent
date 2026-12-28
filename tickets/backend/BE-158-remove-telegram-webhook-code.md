# BE-158: Remove the API's Telegram webhook

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §4
- **Assigned agent / harness / model:**
- **Depends on:** [BE-157-switch-dev-bot-to-make-com](BE-157-switch-dev-bot-to-make-com.md), [FE-070-remove-playground-update-tabs](../frontend/FE-070-remove-playground-update-tabs.md)
- **Can run in parallel with:** BE-160
- **Public endpoint?** no
- **Review size:** ~80 lines changed, ~900 deleted, ~15 min

## Goal

The API no longer receives Telegram messages. It can still send them.

## Why this ticket exists

Unused code behind a public address is a risk and a source of confusion. It goes only after the new path has worked for three days.

## Read first

- `api/app/telegram/webhook.py`: its imports are the list of what goes.
- `api/app/telegram/service.py` and `playground/router.py`: what stays, and what they import from the part that goes.

## Design

- **Pattern:** move first, then delete. The first commit moves `Reply`; the second only removes.

## Packages

None removed: `aiogram` still sends messages.

## Details

**Move**

- `Reply` from `handlers.py` to `service.py`, and update the playground's import.
- `UpdateKind` from `inbound.py` to `models.py`, until [BE-159-drop-telegram-updates-table](BE-159-drop-telegram-updates-table.md) removes the table.

**Delete**

- `api/app/telegram/`: `webhook.py`, `security.py`, `allowlist.py`, `inbound.py`, `routing.py`, `handlers.py`, `repository.py`.
- Their tests, the recorded updates in `api/tests/fixtures/telegram/`, `telegram_fixtures.py` and the `telegram_webhook_client` fixture.
- In `templates.py`: all six templates, which only answer incoming messages. Add one, `test`: "This is a test message from todo-agent." The playground needs something to send.

**Change**

- `main.py`: no webhook router.
- `settings.py`: no `telegram_webhook_secret`. `telegram_enabled` means a bot token and an allowed user ID.
- `telegram_webhook.py`: no reference to the secret.
- `api/.env.example`, `runbooks/telegram-setup.md`, `runbooks/telegram-playground.md`.
- `CLAUDE.md`: the webhook is no longer a public route. `.claude/skills/telegram/SKILL.md`: describe what is left.

`TELEGRAM_ALLOWED_USER_ID` stays: it's where test messages go.

## Steps

1. Move, and run the tests.
2. Delete, and run the tests.
3. Settings and documents.

## Tests

- `test_webhook_route_is_gone`: `POST /integrations/telegram/webhook` answers `404`.
- `test_only_known_routes_are_public`: walk `app.routes`; only the health routes answer without credentials.
- The sender, service and playground tests pass.

## Acceptance criteria

- [ ] No public route except the health checks
- [ ] The playground still sends a test message
- [ ] An old `TELEGRAM_WEBHOOK_SECRET` in `api/.env` is ignored and doesn't stop the app
- [ ] `git grep -nE "InboundUpdate|HANDLERS|require_telegram_secret" -- api` finds nothing
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

1. Send a test message from the playground.
2. Send a message to the bot: it still lands in the inbox, through make.com.

## Review guide

1. The first commit: a pure move.
2. The second: is anything in it an addition?
3. `main.py`: the list of public routers.

Should *not* be in the diff: a migration.

## Out of scope

- The table → [BE-159-drop-telegram-updates-table](BE-159-drop-telegram-updates-table.md).

## Notes / log
