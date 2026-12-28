# EPIC-015: Telegram capture through make.com, and access tokens

- **Status:** in-tickets
- **Owner:** Ignacio
- **Split from:** [EPIC-002](EPIC-002-expense-tracking-telegram.md) on 2026-12-27
- **Depends on:**
  - the `parse_dump` scenario (EPIC-003, merged);
  - EPIC-014 for production (BE-132, the first deploy). Development needs only a tunnel.
- **Delivers:** foundation F-2 (scoped keys), as Personal Access Tokens
- **Replaces:** the inbound half of [EPIC-008](EPIC-008-telegram-integration.md), and all of [EPIC-011](EPIC-011-telegram-debugger-explain-replay.md)

## 1. Summary

I send a message to a Telegram bot, and it lands in my inbox already split into tasks, notes, reminders and expenses.

1. **Capture:** a make.com scenario receives the Telegram message, sends it to the existing `parse_dump` scenario, then posts the result to our API, in development or production.
2. **Access tokens:** a Profile section where I create up to 3 Personal Access Tokens. make.com uses one to call the API.
3. **Retire the old path:** the API stops receiving Telegram messages, and that code is removed.

**Why tokens:** a Clerk session token lasts about a minute, so an outside service can't use one. The `X-API-Key` in the server's settings does work today, but it gives full access, has no name or expiry, and changing it needs a deploy.

## 2. Goals

- Capture from my phone in under 5 seconds.
- No message is lost or saved twice, and I'm told when one fails.
- One way in from Telegram, not two.
- I can create or revoke a token in seconds, without a deploy.
- A leaked make.com token can add to my inbox and do nothing else.

## 3. Non-goals

- Saving expenses, and the Expenses section (EPIC-002). An expense from Telegram waits in the inbox like any other item.
- Voice notes and photos (EPIC-013). The bot answers that it only reads text.
- Commands and buttons (`/now`, `/pause`, a tap on a reminder). They would also arrive through make.com, and need their own design.
- Tokens for other people, or signing in to the web app with a token.

## 4. What replaces EPIC-008

A Telegram bot can have only one webhook. From now on make.com owns it.

| | Before (EPIC-008) | Now |
|---|---|---|
| Telegram calls | Our API | make.com |
| Allowlist | In the API | In the scenario |
| Duplicates | `update_id` in the API | `sourceRef` in the API |
| Rules and data | API | API, unchanged |
| Sending messages from the app | API | API, unchanged |

**Removed from the code**

- The webhook route, its secret check, the allowlist, the update parser, the router and the handlers in `api/app/telegram/`.
- The `telegram_updates` table.
- `TELEGRAM_WEBHOOK_SECRET`.
- `make telegram-webhook` and `make telegram-bot-cleanup`. **These go first:** either one would disconnect the bot from make.com.
- The Updates and Explain tabs of the playground.

**Kept**

- The sender, the templates and `service.reply`. Telegram lets the API send with the bot's token while make.com owns the webhook, and EPIC-010 (reminders) needs this.
- The playground's Templates and Test message tabs.
- `make telegram-info`, which now shows a make.com host.

**Tickets:** 24 open tickets are cancelled (20 backend, 4 frontend). They are listed in EPIC-008, EPIC-010 and EPIC-011.

## 5. Requirements

### 5.1 The flow

```
Telegram ──▶ make.com: telegram_capture ──▶ make.com: parse_dump ──▶ items
                      │
                      ├──▶ POST /inbox/dumps  (access token)  ──▶ inbox
                      └──▶ reply in Telegram
```

### 5.2 The `telegram_capture` scenario

1. Receives a message from the bot.
2. **Stops unless it is my private chat**, before spending any AI credit. No reply to anyone else.
3. Not text: replies that only text works for now.
4. Calls `parse_dump` through its existing webhook and key, so that scenario keeps its shape. `today` is the message's date in America/Mexico_City.
5. Sends the original text and the parsed items to the API.
6. **Replies only after the API answers:** "Saved 3 items", or "Not saved, please send it again".

- **If `parse_dump` fails,** it sends the text without items. The API then parses it as it does for the web, and at worst saves it as one item.
- **Timeout:** longer than a minute, because the free Render service sleeps.
- **Retries** are safe (5.3).

### 5.3 The API: accept a parsed dump

`POST /inbox/dumps` gains two optional fields. The web app keeps working unchanged.

| Field | Rule |
|---|---|
| `items` | Same strict schema as the parser's answer. When present, the API doesn't call the parser |
| `sourceRef` | `telegram:<chat>:<message>`, unique. A repeat returns the original items with `200` and creates nothing |

Items from make.com are untrusted: unknown fields and out-of-range values answer `422`.

### 5.4 Development and production

| | Development | Production |
|---|---|---|
| Bot | The existing development bot, moved to make.com | A new production bot |
| Scenarios | `telegram_capture_dev`, `parse_dump_dev` | Their own copies |
| API | My machine through a tunnel | Render |
| Token | Created in development | Created in production |

The bot I write to decides where the message goes. Nothing switches one scenario between the two, so a test can't reach production data. When my machine is off, the development bot answers "Not saved".

### 5.5 Personal Access Tokens

- **At most 3 active tokens** per person, enforced by the API even with simultaneous requests. Revoked and expired tokens don't count.
- **Creating one:** a name (1–40 characters), what it may do, and when it expires: 30, 90 (preselected) or 365 days.
- **Shown once**, right after creation. The database keeps only a SHA-256 hash and the last 4 characters.
- **Format:** a fixed prefix plus at least 256 random bits. The prefix tells the API it isn't a Clerk token and helps secret scanners find leaks.
- **Sent as** `Authorization: Bearer <token>`.
- **Scopes:** `inbox:write` first, then `expenses:read` and `expenses:write` when something needs them. A route that names no scope refuses every access token.
- **Never allowed with a token:** managing tokens, `/me`, and admin routes. Those need me signed in.
- **Revoking** takes effect on the next request. Removing a person from `CLERK_ALLOWED_USER_IDS` also stops their tokens.
- **`X-API-Key` stays** for existing scripts. Retiring it is a later decision.

**API** (signed-in person only):

- `GET /me/tokens`: name, last 4 characters, scopes, created, expires, last used. Never the token.
- `POST /me/tokens`: returns the token once, with `Cache-Control: no-store`. A fourth answers `409`.
- `DELETE /me/tokens/{id}`: revokes it.

### 5.6 Profile section (web)

- A new `#profile` screen with my account, sign out, and access tokens.
- **Tokens:** a list with "2 of 3 used", a create form, and Revoke with a confirmation.
- **After creating:** the token with a Copy button and a clear "you won't see this again". It stays in memory only, never in browser storage.
- **States:** none yet, limit reached, expiring soon, expired, loading, error, phone width, light and dark.

### 5.7 Switching over

1. Remove the two `make` commands that would take the webhook back.
2. Build the scenario and test it with the development bot. Connecting the bot in make.com moves its webhook there.
3. Once capture works, remove the API's inbound code and tabs, then the table.
4. After the first production deploy, create the production bot, scenarios and token.

**Going back:** until step 3 the old webhook code is still in place, so an earlier version of the `make` command can reconnect it.

## 6. Data model

**`PersonalAccessToken`:** `id`, `userId`, `name`, `tokenHash` (unique), `lastFour`, `scopes`, `createdAt`, `expiresAt`, `lastUsedAt`, `revokedAt`.

**`Dump`** gains `sourceRef` (unique, may be null).

**`TelegramUpdate`** is removed.

## 7. Security and privacy

- The bot token and access token live in make.com's credential store, never in a scenario's fields. The API also keeps the bot token, for sending.
- The repo is public. Exported blueprints must not contain tokens, webhook addresses, the API's address or my Telegram ID. Run the `make-com-security` check before each pull request.
- The scenarios keep make.com's "confidential" setting on, so messages aren't kept in its history.
- Tokens, message text and `Authorization` headers never go to our logs.
- The API loses a public route, so every route except the health checks needs credentials.
- **If a token leaks:** revoke it in Profile, create another, and update make.com.

## 8. Epic acceptance criteria

- [ ] `call the dentist, 450 uber` sent to the bot becomes two inbox items, and the bot confirms it.
- [ ] The same message delivered twice creates one dump.
- [ ] A message from another account creates nothing, gets no reply and uses no AI credit.
- [ ] With `parse_dump` failing, the message is still saved.
- [ ] With the API down, the bot says the message wasn't saved.
- [ ] A message sent while production is asleep still arrives.
- [ ] A message to the development bot never reaches production, and the reverse.
- [ ] A fourth active token is refused, including with simultaneous requests.
- [ ] A revoked or expired token answers `401` on the next request.
- [ ] The make.com token can add a dump, and gets `403` on bills, tasks, tokens and admin routes.
- [ ] No token appears in the database, the logs, the browser's storage or the repo.
- [ ] `/integrations/telegram/webhook` answers `404`, and no `make` command can change the bot's webhook.
- [ ] The playground can still send a test message.

## 9. Ticket breakdown

Unfolded on 2026-12-27.

| # | Ticket | What it does | Depends on |
|---|---|---|---|
| 1 | [BE-147-generate-and-hash-access-tokens](../tickets/backend/BE-147-generate-and-hash-access-tokens.md) | Create, hash and recognise a token (pure) | none |
| 2 | [BE-148-create-access-tokens-table](../tickets/backend/BE-148-create-access-tokens-table.md) | Table and migration | BE-147 |
| 3 | [BE-149-limit-to-3-active-tokens](../tickets/backend/BE-149-limit-to-3-active-tokens.md) | Save, list and revoke, with the limit | BE-148 |
| 4 | [BE-150-manage-tokens-routes](../tickets/backend/BE-150-manage-tokens-routes.md) | `/me/tokens` | BE-149 |
| 5 | [BE-151-recognise-access-tokens](../tickets/backend/BE-151-recognise-access-tokens.md) | The API knows who a token belongs to, and still refuses it everywhere | BE-149 |
| 6 | [BE-152-allow-tokens-by-scope](../tickets/backend/BE-152-allow-tokens-by-scope.md) | `inbox:write` opens `POST /inbox/dumps` only | BE-151 |
| 7 | [BE-153-skip-repeated-dumps](../tickets/backend/BE-153-skip-repeated-dumps.md) | `sourceRef` | none |
| 8 | [BE-154-accept-parsed-items](../tickets/backend/BE-154-accept-parsed-items.md) | `items` | BE-153 |
| 9 | [BE-155-remove-webhook-commands](../tickets/backend/BE-155-remove-webhook-commands.md) | The two `make` commands and their run book section | none |
| 10 | [BE-156-build-telegram-capture-scenario](../tickets/backend/BE-156-build-telegram-capture-scenario.md) | The development scenario, its export and run book (**part human**) | BE-150, BE-152, BE-154, BE-155 |
| 11 | [BE-157-switch-dev-bot-to-make-com](../tickets/backend/BE-157-switch-dev-bot-to-make-com.md) | You connect the bot and check it (**human**) | BE-156 |
| 12 | [BE-158-remove-telegram-webhook-code](../tickets/backend/BE-158-remove-telegram-webhook-code.md) | The API's inbound code and secret | BE-157, FE-070 |
| 13 | [BE-159-drop-telegram-updates-table](../tickets/backend/BE-159-drop-telegram-updates-table.md) | The migration | BE-158 |
| 14 | [BE-160-launch-production-capture](../tickets/backend/BE-160-launch-production-capture.md) | You create the production bot, scenarios and token (**human**) | BE-157, BE-132 |
| 15 | [FE-066-access-token-client](../tickets/frontend/FE-066-access-token-client.md) | Types and API client | BE-150 |
| 16 | [FE-067-profile-screen](../tickets/frontend/FE-067-profile-screen.md) | `#profile`, account and token list | FE-066 |
| 17 | [FE-068-create-and-copy-token](../tickets/frontend/FE-068-create-and-copy-token.md) | The form and the one-time view | FE-067 |
| 18 | [FE-069-revoke-token](../tickets/frontend/FE-069-revoke-token.md) | Revoke with confirmation | FE-067 |
| 19 | [FE-070-remove-playground-update-tabs](../tickets/frontend/FE-070-remove-playground-update-tabs.md) | Updates and Explain | none |

- **Can start now, in parallel:** BE-147, BE-153, BE-155 and FE-070.
- **Human steps:** part of BE-156, and all of BE-157 and BE-160.
- **Not ticketed on purpose:** voice notes and photos (EPIC-013), bot commands and buttons, expense scopes for tokens, and retiring `X-API-Key`.

## 10. Risks

- **Rules move out of tested code.** The allowlist lives in make.com. Mitigation: the scenario does only what 5.2 lists, and the token can only write to the inbox.
- **make.com is down or out of credits.** Messages aren't captured and the bot may stay silent. Quick add in the web app still works.
- **An expired token stops capture.** The bot answers "Not saved", and Profile warns before it expires.
- **Reminders without buttons.** EPIC-010 can still send messages, but a tap on a button has nowhere to go until make.com handles it.

## 11. Open questions (answer in place)

1. Which bot does make.com use? This decides what happens to EPIC-008.
   - Answer: make.com takes over. The bot that goes directly to the API is deprecated. (answered)
2. Should tokens have scopes from the start, or full access?
   - Answer: (assumed) Scopes, because this token is stored in an outside service.
3. How long do tokens last?
   - Answer: (assumed) 30, 90 or 365 days, with 90 preselected, and no "never expires".
4. Should the bot confirm each saved message?
   - Answer: (assumed) Yes, in one line. Otherwise a failure is invisible.
