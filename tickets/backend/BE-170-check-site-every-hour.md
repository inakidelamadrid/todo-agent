# BE-170: Check the site every hour

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.8
- **Assigned agent / harness / model:**
- **Depends on:** [BE-133-check-production-every-hour](../archived/backend/BE-133-check-production-every-hour.md), [BE-168-launch-web-app-on-netlify](BE-168-launch-web-app-on-netlify.md)
- **Can run in parallel with:** [BE-169-enforce-content-policy](BE-169-enforce-content-policy.md), [BE-171-practice-web-rollback](BE-171-practice-web-rollback.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~50 lines, 1 script, 1 workflow and a test, ~10 min

## Goal

The hourly check also emails me when the site is down or stops forwarding to the API.

## Why this ticket exists

[BE-133-check-production-every-hour](../archived/backend/BE-133-check-production-every-hour.md) checks the API directly. The API can be fine while the site is paused, or while its forwarding rule points at an old address.

## Read first

- `scripts/check-health.sh`, `.github/workflows/production-health.yml` and their test, from [BE-133-check-production-every-hour](../archived/backend/BE-133-check-production-every-hour.md).

## Design

- **Pattern:** the same retry with a deadline. Two more entries in the list of problems; no second loop.

## Packages

None.

## Details

- **`scripts/check-health.sh`** (changed): it also needs `PRODUCTION_SITE_URL`, with the same rules as the API's address: `https://` and a host. Missing or wrong → exit `2`, without repeating the value.
  - `problems` gains two lines: `site`, when `/` isn't `200` with `<div id="root">` in it; and `forwarding`, when the site's `/api/ping` isn't exactly `{"ping": "pong"}`.
  - Check the API first. If it isn't awake yet, the site would fail for the same reason, and every try uses Netlify requests.
  - The site's address is never printed, as with the API's.
- **`.github/workflows/production-health.yml`** (changed): pass `secrets.PRODUCTION_SITE_URL`.
- **`Makefile`** (changed): the help text of `health-check` names both settings.
- **Cost:** about 1,500 requests a month, less than one credit.

## Steps

1. The two checks, with tests.
2. **Human, before merging:** add the Actions secret `PRODUCTION_SITE_URL`. Without it every run fails, on purpose.

## Tests

In `scripts/tests/check-health.test.sh`, with the fake `curl`:

- all good → exit `0`
- the site answers `200` with Netlify's "not available" page → `site` is named
- the site works but forwarding returns HTML → only `forwarding` is named
- the API is still asleep → the site isn't asked
- `PRODUCTION_SITE_URL` missing or `http://` → exit `2`
- no output contains either address

## Acceptance criteria

- [ ] A scheduled run passes with both addresses set
- [ ] A run with a wrong site address fails after about 3 minutes and sends an email
- [ ] Neither address appears in the workflow log
- [ ] The check still ends within the workflow's time limit
- [ ] `make infra-test` passes, and `make release-check` still finishes within its limit
- [ ] Nothing is added under `api/`
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Change the secret to `https://example.invalid` and run the workflow by hand → it fails and names `site`. Put it back and run it again.

## Review guide

1. Does the total time still have one limit, not one per check?
2. Anything printed: could an address slip out?

Should *not* be in the diff: a key, a second workflow, or a check that signs in.

## Out of scope

- Checking sign-in. It would need a real session in GitHub.
- Watching the credits. Netlify shows them in its dashboard.

## Notes / log
