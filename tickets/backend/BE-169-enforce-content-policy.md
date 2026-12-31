# BE-169: Enforce the content policy

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [BE-168-launch-web-app-on-netlify](BE-168-launch-web-app-on-netlify.md)
- **Can run in parallel with:** [BE-170-check-site-every-hour](BE-170-check-site-every-hour.md), [BE-171-practice-web-rollback](BE-171-practice-web-rollback.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~15 lines, 1 script and its test, ~6 min

## Goal

The browser blocks anything the content policy doesn't allow, and the app still works.

## Why this ticket exists

[BE-165-add-web-security-headers](../archived/backend/BE-165-add-web-security-headers.md) only reports. A policy that blocks nothing protects nothing.

## Read first

- The log of [BE-168-launch-web-app-on-netlify](BE-168-launch-web-app-on-netlify.md), check 14: what the policy reported in real use.
- `scripts/netlify-headers.sh`.

## Design

- **Pattern:** none.

## Packages

None.

## Details

**`scripts/netlify-headers.sh`** (changed):

- Solve each violation in the log first. For each one, either add the narrowest source that fixes it, or remove what caused it. Write which and why in this log.
- Rename `Content-Security-Policy-Report-Only` to `Content-Security-Policy`.
- Remove `X-Frame-Options`: `frame-ancestors 'none'` now works.

If check 14 has no result yet, stop: this ticket can't start.

## Tests

`scripts/tests/netlify-headers.test.sh` (changed):

- the policy has its enforcing name, and the report-only one is gone
- `script-src` still has no `'unsafe-inline'` and no `'unsafe-eval'`
- `frame-ancestors 'none'` is there

## Acceptance criteria

- [ ] Every violation from check 14 is explained in the log
- [ ] After the release, signing in and out and every screen work with no violation (human)
- [ ] A page elsewhere that embeds the site in a frame shows nothing (human)
- [ ] `make infra-test` passes, and `make release-check` still finishes within its limit
- [ ] Nothing is added under `api/`
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

After the release, repeat check 14 of [BE-168-launch-web-app-on-netlify](BE-168-launch-web-app-on-netlify.md) on the computer and the phone. If sign-in breaks, publish the previous deploy.

## Review guide

1. Each new source: is it needed, and is it as narrow as possible?

Should *not* be in the diff: `*`, `https:`, `'unsafe-eval'`, or `'unsafe-inline'` for scripts.

## Out of scope

- Removing `'unsafe-inline'` for styles. Clerk needs it.

## Notes / log
