# BE-156: Build the `telegram_capture` scenario

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.2
- **Assigned agent / harness / model:**
- **Depends on:** [BE-150-manage-tokens-routes](BE-150-manage-tokens-routes.md), [BE-152-allow-tokens-by-scope](BE-152-allow-tokens-by-scope.md), [BE-154-accept-parsed-items](BE-154-accept-parsed-items.md), [BE-155-remove-webhook-commands](BE-155-remove-webhook-commands.md)
- **Can run in parallel with:** FE-066 to FE-070
- **Public endpoint?** no
- **Review size:** ~150 lines of run book and tests, plus one exported blueprint, ~20 min

## Goal

`telegram_capture_dev` exists in make.com, switched off, and its export is in the repository with no secret in it.

## Why this ticket exists

Everything it needs now exists: a token, a safe repeat and a way to send parsed items. Connecting the real bot is a separate step ([BE-157-switch-dev-bot-to-make-com](BE-157-switch-dev-bot-to-make-com.md)).

## Read first

- The `make-com-security` and `make-skills:make-scenario-building` skills.
- `integrations/make/README.md`: how `parse_dump` escapes text.
- EPIC-015 §5.2 and §7.

## Design

- **Pattern:** plumbing only. Every rule about data stays in the API.

## Packages

None new.

## Details

**Confirm in make.com's docs first, and write the answers in the notes**

1. Where to keep values that must not be in the export: my Telegram ID, the `parse_dump` address and the API's address. Use team variables if the plan has them, otherwise a data store with one record.
2. How a saved key can be sent as `Authorization: Bearer …`.
3. The longest timeout of the HTTP module. The API may need more than a minute to wake up.

**Steps in the scenario**

| # | Step | Detail |
|---|---|---|
| 1 | Telegram: watch updates | The bot's connection |
| 2 | Filter | A private chat **and** the sender is me. Anything else stops here |
| 3 | Not text | Reply "I can only read text for now." and stop |
| 4 | Longer than 4,000 characters | Reply "That's too long. Please split it." and stop. Telegram allows 4,096, the API 4,000 |
| 5 | HTTP: `parse_dump` | `rawText`, `today`, `timezone`, `languages`. `today` is the message's date in `America/Mexico_City` |
| 6 | HTTP: `POST /inbox/dumps` | `rawText`, `source: "telegram"`, `sourceRef`, and `items` when step 5 worked |
| 7 | Reply | `200` or `201`: "Saved 3 items" (or "Saved 1 item"). Anything else: "Not saved, please send it again." |

- If step 5 fails in any way, step 6 still runs, without `items`.
- If the API answers `422` with items, send once more without them.
- Escape text as `parse_dump` does. Check with quotes, a backslash, a line break and an emoji.
- "Keep data confidential" on. Reply as plain text, with no parse mode.
- Generic names: `telegram-bot-dev`, `todo-agent-api-dev`.

**In the repository**

- `integrations/make/blueprints/telegram_capture.json`: the export.
- `api/tests/test_make_schemas.py`: `test_no_blueprint_contains_secrets` also rejects `tda_` tokens, Telegram bot tokens, `ngrok` and `onrender.com` addresses.
- `runbooks/telegram-capture.md` (new): creating the token, the values and connections, replacing a token, and what to check when the bot is silent.
- `integrations/make/README.md`: today it says make.com never writes. It now may, through `POST /inbox/dumps` only, never to the database.

**Human steps:** create the token in Profile, type the secrets into make.com, and approve each change there. The agent never sees or asks for a secret.

## Steps

1. The three answers.
2. The tests that reject secrets.
3. Build the scenario with test data, leaving it off.
4. Export, run the security check, write the run book.

## Tests

- `test_no_blueprint_contains_secrets`, with the new patterns planted
- `test_telegram_capture_is_confidential`
- By hand, with a test update: the eight cases in the checklist below.

## Acceptance criteria

- [ ] Two things in one message become two inbox items
- [ ] The same update twice creates one dump
- [ ] Another sender, or a group, uses no AI credit and gets no reply
- [ ] A photo and a 4,050-character text get their replies
- [ ] With `parse_dump` failing, the message is saved
- [ ] With the API stopped, the reply is "Not saved"
- [ ] Quotes, backslashes, line breaks and emoji arrive intact
- [ ] The export has no secret, address or Telegram ID, and the `make-com-security` check is clean
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Follow `runbooks/telegram-capture.md` from start to finish, with `make api-dev` and the tunnel running.

## Review guide

1. The blueprint: search for digits that look like your Telegram ID, and for any address.
2. The filter is step 2, before anything that costs money.
3. The reply comes after the API's answer.

## Out of scope

- Connecting the real development bot → [BE-157-switch-dev-bot-to-make-com](BE-157-switch-dev-bot-to-make-com.md).
- Production → [BE-160-launch-production-capture](BE-160-launch-production-capture.md).

## Notes / log
