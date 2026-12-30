# BE-131: Write the secrets and first deploy guide

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.5, §5.6, §5.10
- **Assigned agent / harness / model:** Engine / Claude Code / claude-opus-5-6
- **Depends on:** [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md), [BE-130-describe-render-setup-in-code](BE-130-describe-render-setup-in-code.md)
- **Can run in parallel with:** none
- **Public endpoint?** no (no endpoints)
- **Review size:** ~120 lines of documentation, 1 file, ~12 min

## Goal

`runbooks/render-production.md` takes a person from "no Render account" to a working production API, and covers adding, rotating and revoking a secret, without a secret ever leaving the password manager and Render.

## Why this ticket exists

[BE-132-launch-production-on-render](BE-132-launch-production-on-render.md) is done by hand. Its steps should be reviewed calmly beforehand, not worked out while holding real keys.

## Read first

- EPIC-014 §5.5 and §5.6: the settings and the rules.
- `runbooks/clerk-setup.md`: the tone and layout to follow.
- `render.yaml` from [BE-130-describe-render-setup-in-code](BE-130-describe-render-setup-in-code.md).

## Design

- **Pattern:** none. Numbered steps, each with what you should see.

## Packages

None.

## Details

**File:** `runbooks/render-production.md` (new), with these sections:

1. **Before you start:** two-factor sign-in on Render, GitHub and the password manager; the costs; the region measurement.
2. **The settings:** a table with each name, where its value comes from, and whether it is secret. Names only.
3. **The production make.com scenario:** a copy of the development one with its own webhook address and key, named so the two can't be confused. Point to the `make-com-security` skill.
4. **First transfer:** password manager entry → generate → Blueprint form → paste → clear the clipboard. Generate keys inside the password manager, or with `openssl rand -hex 32`.
   - `CLERK_JWT_PUBLIC_KEY` goes in as one line with `\n`, the form `make clerk-key-fix` prints.
   - `CLERK_AUTHORIZED_PARTIES` is `http://localhost:5173` until the web app is hosted.
5. **Releasing:** pull `main`, `make release-check`, `git push origin main:production`.
   - **Render may skip the build, and that can be right.** A release that touches only `web/` or `api/tests/` doesn't rebuild the API.
   - After each release, open the service's Events page. If the API *did* change and there is no new deploy, use **Manual Deploy**, which ignores the filter.
6. **Using production from the local web app:** `API_URL` pointing at Render.
7. **Adding a secret later:** enter it in the dashboard *before* releasing the code that needs it, because Render ignores new `sync: false` entries.
8. **Rotating:** `API_KEYS` with two keys at once; `MAKE_WEBHOOK_KEY` with `DUMP_PARSER=off` in between.
   - A value changed by hand in the dashboard is replaced by `render.yaml` at the next sync, so set `DUMP_PARSER` back in both places.
9. **If a secret leaks:** revoke it where it was issued, then replace it in Render and the password manager. Removing it from git history is not enough.

**Rules stated at the top:** production values are always new, never copied from `api/.env`. Only a person handles them. An agent never asks for, prints or reads one.

## Acceptance criteria

- [ ] Someone who hasn't read the epic can follow it from start to finish
- [ ] Every setting in `render.yaml` appears in the table, and no other
- [ ] It contains no real value, address, user ID or project name from the accounts
- [ ] Each step says what you should see
- [ ] Every link and `make` target in it exists

## How to verify by hand

Read it beside `render.yaml` and tick off each setting name.

## Review guide

1. The transfer steps: is there a moment when a secret sits in a file, a chat or the shell history?
2. The leak steps: does revoking come first?

Should *not* be in the diff: changes to code or to `render.yaml`.

## Out of scope

- Rollback, restore, a failed hourly check and the paid plan → [BE-134-practice-rollback-and-restore](../../backend/BE-134-practice-rollback-and-restore.md).

## Notes / log

- 2026-12-29: Nacho asked for the guide in Google Drive. The steps are in [How to deploy the API to Render](https://docs.google.com/document/d/1rYr531_D3YxnKx1IC0KH9qG0zqrHX3jmIbO4hmyJwgg/edit), and `runbooks/render-production.md` links to it, so there is one copy to maintain. The document is private.
- 2026-12-29: every setting in `render.yaml` was checked against the guide. The steps have not been tried on Render; BE-132 does that.
- 2026-12-29: still open: the push hook asks for no test record on `production` (BE-127). The guide says never to skip `make release-check`, but nothing enforces it.
- 2026-12-30: Reviewed in the sweep up to 8a21761 (PRs #118 and #120). The guide was read against `render.yaml`; BE-132 tries its steps.
