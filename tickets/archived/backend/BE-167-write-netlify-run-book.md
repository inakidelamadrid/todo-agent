# BE-167: Write the Netlify run book

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.3, §5.5, §5.9, §5.10
- **Assigned agent / harness / model:**
- **Depends on:** [BE-165-add-web-security-headers](BE-165-add-web-security-headers.md), [BE-166-describe-netlify-site-in-code](BE-166-describe-netlify-site-in-code.md)
- **Can run in parallel with:** none
- **Public endpoint?** no (no endpoints)
- **Review size:** ~60 lines of documentation, 3 files, plus the guide, ~12 min

## Goal

A person can create the site, change a setting and undo a bad deploy by following written steps.

## Why this ticket exists

[BE-168-launch-web-app-on-netlify](../../backend/BE-168-launch-web-app-on-netlify.md) is done by hand. Its steps should be reviewed calmly beforehand.

## Read first

- `runbooks/render-production.md`: a short file in the repo, with the steps in a private Google Doc. Do the same here.
- `netlify.toml` and the scripts it names.
- Netlify's docs on [deploys](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/). Check the steps there; don't write them from memory.

## Design

- **Pattern:** none. Numbered steps, each with what you should see.

## Packages

None.

## Details

**The guide**, "How to deploy the web app to Netlify", a private Google Doc. **Ask Nacho before creating it.** Sections:

1. **Before you start:** two-factor sign-in on Netlify; the 300 credits and what uses them; what happens when they run out.
2. **First deploy:**
   - Connect GitHub with access to this repository only.
   - Production branch `production`; Deploy Previews off; branch deploys off.
   - Settings: `API_URL` and `VITE_CLERK_PUBLISHABLE_KEY`, for builds. **Don't mark `API_URL` as secret:** Netlify fails a build when a secret's value appears in the output, and `_redirects` contains it.
   - Check who can see the deploy logs.
   - On **Render**, add the site's exact origin to `CLERK_AUTHORIZED_PARTIES`, separated by a comma, with no slash at the end. Keep `http://localhost:5173`.
3. **Releasing:** the same release as the API. A web change that needs a new route goes out in a *later* release than the route. A skipped build can be right.
4. **Changing a setting:** it takes effect only after a new build.
5. **A failed build:** where the reason is, and that the old site is still up. How to force a build: clear the cache and deploy.
6. **Undoing a deploy:** publish an earlier one, then lock it so the next release doesn't replace it. Unlock it after the fix. An old deploy also brings back its old API address and headers. Deploys older than 30 days are deleted.
7. **The site is paused or Netlify is down:** `make web-prod`.
8. **Sign-in fails:** a table from what I see to the cause: a blocked script in the console → the content policy; signed out right after signing in → the origin on Render; "not allowed" → the user ID.

**In the repo:**

- `runbooks/netlify-production.md` (new): what the guide covers, the link, and the rules: only a person handles the values, and the site's address stays out of the repo.
- `runbooks/render-production.md` (changed): a link to it, and the new origin.
- `runbooks/clerk-setup.md` (changed): the production origin, where it now says "later".

"How to release" in Google Docs gains the Netlify half. Ask before changing it.

## Acceptance criteria

- [x] Someone who hasn't read the epic can follow the guide from start to finish
- [x] Every setting the build script checks is in the guide, and no other
- [x] Neither the repo nor the guide contains a real value, address or user ID
- [x] Every link and `make` target exists
- [x] Nacho approved creating and changing the Google Docs (declined in the first session on 2026-12-30, then asked a second agent to do both the same day)

## Review guide

1. The first deploy: is there a moment when a preview could go live?
2. The undo steps: do they say how to return to normal?

Should *not* be in the diff: changes to code, `netlify.toml` or `render.yaml`.

## Out of scope

- Trying the undo steps for real → [BE-171-practice-web-rollback](../../backend/BE-171-practice-web-rollback.md).

## Notes / log

- 2026-12-30: repo files done — `runbooks/netlify-production.md` (new), the link in `runbooks/render-production.md`, and `runbooks/clerk-setup.md`'s "later" origin now points to the Netlify guide. `make infra-test` passes.
- 2026-12-30: **Nacho declined creating or changing the Google Docs in this session.** The proposed guide's full text is in the BE-165 branch's conversation; handed to another agent.
- Open before BE-168: paste the guide as a private Doc, hand its link into `runbooks/netlify-production.md` (the `REPLACE-BEFORE-LAUNCH` placeholder), and add the Netlify half of "How to release". The deployment facts above were checked against Netlify's deploy-management docs on 2026-12-30 (page updated 2026-12-10): Publish deploy, Lock/Unlock to stop auto publishing, clear-cache retry, 30-day retention.
- 2026-12-30: the guide exists as a private Doc, linked from `runbooks/netlify-production.md`, and "How to release" has its Netlify half. Its text differs from the first session's proposal where Netlify's docs or our scripts disagreed: a changed setting needs a build that **clears the cache** (otherwise the skip rule can skip it), a deploy ID comes first in its permanent address, credits reset with the billing cycle and not on the 1st, and several menu paths. The docs don't settle whether unlocking publishes the newest deploy, or the exact name of the clear-cache option: check both in BE-168 and BE-171.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
