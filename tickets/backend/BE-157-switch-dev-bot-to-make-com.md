# BE-157: Move the development bot to make.com

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.7
- **Assigned agent / harness / model:**
- **Depends on:** [BE-156-build-telegram-capture-scenario](BE-156-build-telegram-capture-scenario.md)
- **Can run in parallel with:** FE-066 to FE-070
- **Public endpoint?** no
- **Review size:** no code, ~30 min of your time

## Goal

A message to the development bot goes through make.com and lands in the inbox.

## Why this ticket exists

From this moment the API's old webhook receives nothing. Living with the new path for a few days comes before deleting the old one.

## Read first

- `runbooks/telegram-capture.md`.

## Details

1. Start `make db-up`, `make api-dev` and the tunnel, and put the tunnel's address where the run book says.
2. In make.com, connect the development bot to `telegram_capture_dev` and switch the scenario on. This moves the webhook.
3. `make telegram-info`: the host is now a make.com one.
4. Send the messages below.
5. Use it for **three days** before [BE-158-remove-telegram-webhook-code](BE-158-remove-telegram-webhook-code.md).

| Send | Expect |
|---|---|
| `call the dentist, 450 uber` | "Saved 2 items", and both in the inbox |
| A sticker or a photo | "I can only read text for now." |
| Anything, with the API stopped | "Not saved, please send it again." |
| Anything, from another account | Silence, and nothing in the inbox |

**To go back:** check out a commit from before [BE-155-remove-webhook-commands](BE-155-remove-webhook-commands.md) and run its `make telegram-webhook`.

## Acceptance criteria

- [ ] All four rows behave as described
- [ ] `make telegram-info` shows no last error
- [ ] Three days of use with no lost or repeated message. Write anything odd in the notes

## Out of scope

- Removing the old code → [BE-158-remove-telegram-webhook-code](BE-158-remove-telegram-webhook-code.md).

## Notes / log
