# BE-171: Practise undoing a web deploy

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.9
- **Assigned agent / harness / model:**
- **Depends on:** [BE-168-launch-web-app-on-netlify](BE-168-launch-web-app-on-netlify.md)
- **Can run in parallel with:** [BE-169-enforce-content-policy](BE-169-enforce-content-policy.md), [BE-170-check-site-every-hour](BE-170-check-site-every-hour.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** no code; ~20 min of human steps

## Goal

One bad web deploy has really been undone by following only the guide.

**This is a human ticket.** An agent may correct the guide afterwards, if Nacho asks.

## Why this ticket exists

Undoing is one click, but the next release silently brings the bad version back unless the deploy is locked. Better to learn that on a harmless change.

## Read first

- "Undoing a deploy" in the guide from [BE-167-write-netlify-run-book](../archived/backend/BE-167-write-netlify-run-book.md).

## Design

- **Pattern:** none.

## Packages

None.

## Steps

1. Release a small visible change to the web app, such as a word in a title.
2. Publish the previous deploy with the guide. Reload the app: the old word is back.
3. Lock that deploy.
4. Release another small change to `web/`. The site must **not** change.
5. Unlock, publish the newest deploy, and check the app.
6. Fix every step of the guide that was wrong or unclear.

This uses 30 credits.

## Acceptance criteria

- [ ] The undo worked following only the guide, and the log says how long it took
- [ ] While locked, a release didn't change the site
- [ ] Afterwards the newest deploy is live, and the next release publishes by itself
- [ ] The guide matches what really happened

## Out of scope

- Undoing the API or restoring data → [BE-134-practice-rollback-and-restore](BE-134-practice-rollback-and-restore.md).

## Notes / log
