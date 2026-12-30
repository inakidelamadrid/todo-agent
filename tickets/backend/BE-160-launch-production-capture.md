# BE-160: Launch Telegram capture in production

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.4
- **Assigned agent / harness / model:**
- **Depends on:** [BE-157-switch-dev-bot-to-make-com](BE-157-switch-dev-bot-to-make-com.md), [BE-132-launch-production-on-render](../archived/backend/BE-132-launch-production-on-render.md)
- **Can run in parallel with:** BE-158, BE-159
- **Public endpoint?** no
- **Review size:** a short run book section, ~45 min of your time

## Goal

A message to the production bot lands in the production inbox.

## Why this ticket exists

Production has its own bot, scenario, address and token, so a test can never reach real data.

## Read first

- `runbooks/telegram-capture.md` and `runbooks/render-production.md` (BE-131).

## Details

1. Check that the released API includes [BE-152-allow-tokens-by-scope](BE-152-allow-tokens-by-scope.md) and [BE-154-accept-parsed-items](BE-154-accept-parsed-items.md).
2. Create the production bot in BotFather. Turn off joining groups. Save its token in the password manager.
3. Run the local web app against production (EPIC-014 §5.4), and create a token in Profile: `inbox:write`, 365 days. Put a reminder in your calendar two weeks before it expires.
4. In make.com, copy `telegram_capture_dev` to `telegram_capture_prod`. Change **every** connection and value: the bot, the `parse_dump` address and key, the API's address, the token. The production `parse_dump` comes from BE-132.
5. Check that `parse_dump` in production has the prompt from [BE-142-teach-parser-spent-vs-to-pay](BE-142-teach-parser-spent-vs-to-pay.md) **if** the released API includes it, and the old one if it doesn't.
6. Switch it on and send the four messages from [BE-157-switch-dev-bot-to-make-com](BE-157-switch-dev-bot-to-make-com.md).
7. Leave the API alone for 20 minutes so it falls asleep, then send one more.

**The agent** adds a "Production" section to the run book with these steps and anything that surprised you. No address, ID or token goes in it.

## Acceptance criteria

- [ ] The four messages behave as in development
- [ ] The message sent to a sleeping API arrives, and the bot confirms it
- [ ] Nothing sent to the production bot appears in development, and the reverse
- [ ] Every connection in the production scenario ends in `-prod`
- [ ] Revoking the token makes the bot answer "Not saved"; a new token fixes it

## Out of scope

- Sending messages from the production API (EPIC-010).

## Notes / log
