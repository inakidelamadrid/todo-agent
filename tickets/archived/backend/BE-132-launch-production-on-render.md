# BE-132: Launch production on Render

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.4, §5.6, §7
- **Assigned agent / harness / model:**
- **Depends on:** [BE-123-pass-all-tests-in-main](BE-123-pass-all-tests-in-main.md), [BE-131-write-secrets-and-deploy-guide](BE-131-write-secrets-and-deploy-guide.md)
- **Can run in parallel with:** none
- **Public endpoint?** no (no endpoints)
- **Review size:** no code; ~60 min of human steps

## Goal

The API runs on Render with its own database and secrets, and each promise in the epic has been checked against the real service.

**This is a human ticket.** It handles real secrets and starts a monthly cost. An agent may help read an error message that contains no secret; it never handles a value.

## Why this ticket exists

Everything before this was prepared without touching Render. Some facts can only be confirmed there.

## Read first

- `runbooks/render-production.md` from [BE-131-write-secrets-and-deploy-guide](BE-131-write-secrets-and-deploy-guide.md).

## Design

- **Pattern:** none.

## Packages

None.

## Steps

1. **Measure the region**, a few times each. These are Amazon addresses near each region, so the result is an estimate:
   - Oregon: `curl -o /dev/null -s -w '%{time_connect}\n' https://dynamodb.us-west-2.amazonaws.com`
   - Virginia: `curl -o /dev/null -s -w '%{time_connect}\n' https://dynamodb.us-east-1.amazonaws.com`
   - If Virginia is clearly faster, change both `region` values in `render.yaml` through a normal pull request first. The region can't change after creation.
2. **Prepare the secrets:** run book, "First transfer".
3. **Release:** pull `main`, `make release-check`, `git push origin main:production`. This creates the branch.
4. **Create the Blueprint** in Render from the `production` branch. Check the monthly price it shows (about $6 plus storage) before confirming.
5. **Paste the values** when Render asks.
6. **Run the checks** below and write each result in the log. Never write the address or a value.

## Checks

| # | Do | Expect |
|---|---|---|
| 1 | Read the startup log | `app_env=production dump_parser=make` |
| 2 | `/ping`, `/health`, `/ready` | `200` each. `/ready` proves `host` and `port` came through `fromDatabase` |
| 3 | `/docs`, `/redoc`, `/openapi.json` | `404` each |
| 4 | `/bills` without a key, then with the development key | `401` both times |
| 5 | `/bills` with the production key | `200` and an empty list |
| 6 | Sign in on the local web app with `API_URL` pointing at Render | It loads, empty |
| 7 | Send a dump with two things in it | Two inbox items |
| 8 | Connect to the database's external address from this machine | Refused |
| 9 | Merge any pull request into `main` | No deploy |
| 10 | Release a change that touches **only `web/`** | No build in Events |
| 11 | Release one push with **two commits**, the first touching `api/app/`, the last only `web/` | A build. If there is none, see below |
| 12 | Set `DUMP_PARSER=dev` in the dashboard and save | The deploy fails and the old version still answers. Set it back to `make` |

**Check 11 matters.** Render's docs don't say whether it compares the whole push or only the last commit. If only the last one counts, an API change could be skipped silently. In that case write it in the log and ask for a ticket to fix it, and use **Manual Deploy** after every release until then.

## Acceptance criteria

- [ ] All 12 checks have a result in the log
- [ ] Every secret is in the password manager and Render, and nowhere else
- [ ] Two-factor sign-in is on for Render, GitHub and the password manager
- [ ] The monthly cost matches the epic
- [ ] No address, key or user ID was written in this ticket

## If something goes wrong

- **The API stops at startup:** the log names the missing setting. Add it in the dashboard.
- **`/ready` answers `503`, or migrations can't connect:** check the `POSTGRES_*` values in the dashboard. If `host` or `port` is empty, stop and ask for the connection-string ticket described in [BE-130-describe-render-setup-in-code](BE-130-describe-render-setup-in-code.md).
- **To stop paying:** delete the Blueprint's database and service in the dashboard. There is no data to lose yet.

## Out of scope

- The hourly check → [BE-133-check-production-every-hour](../../backend/BE-133-check-production-every-hour.md).
- Practising a rollback and a restore → [BE-134-practice-rollback-and-restore](../../backend/BE-134-practice-rollback-and-restore.md). Don't trust production with real data before that.
- The production Telegram bot. It isn't ticketed yet.

## Notes / log
- 2026-12-30: Done: Nacho reported the first production deployment as verified. `production` is at `a9c7c36` (PR #118). The results of the single checks weren't given, so none is recorded here. Checks 10 and 11 need later releases, and `production` has had only one, so they move to `reviews/OPEN.md`.
