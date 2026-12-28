# BE-155: Remove the commands that change the bot's webhook

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §4, §5.7
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** BE-147 to BE-154, FE-070, FE-071
- **Public endpoint?** no
- **Review size:** ~30 lines changed, ~120 deleted, 4 files, ~8 min

## Goal

No command in this repository can take the bot's webhook away from make.com.

## Why this ticket exists

A bot has one webhook. After make.com owns it, running `make telegram-webhook` or `make telegram-bot-cleanup` out of habit would silently stop capture. So they go first.

## Read first

- `api/scripts/telegram_webhook.py`, the Telegram targets in `Makefile`, `runbooks/telegram-setup.md`.

## Packages

None new.

## Details

- `Makefile`: remove `telegram-webhook` and `telegram-bot-cleanup`, also from `.PHONY`. Keep `telegram-info` and `telegram-check`.
- `telegram_webhook.py`: keep `info` and `format_webhook_info`; remove `set`, `delete`, their helpers and constants.
- `api/tests/test_telegram_webhook_script.py`: remove the tests for what is gone.
- `runbooks/telegram-setup.md`: remove "Registering the webhook against the live bot" except the part about `make telegram-info`, and update the note at the top.

The webhook route itself stays until [BE-158-remove-telegram-webhook-code](BE-158-remove-telegram-webhook-code.md).

## Tests

- The remaining `info` tests pass unchanged.
- `test_script_has_no_command_that_changes_the_webhook`: the parser accepts only `info`.

## Acceptance criteria

- [ ] `make help` lists neither command
- [ ] `git grep -nE "set_webhook|delete_webhook" -- api Makefile` finds nothing
- [ ] `make telegram-info` still works
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make help`, then `make telegram-info`.

## Review guide

1. Only deletions, apart from the run book text.

## Out of scope

- The API's webhook code → [BE-158-remove-telegram-webhook-code](BE-158-remove-telegram-webhook-code.md).

## Notes / log
