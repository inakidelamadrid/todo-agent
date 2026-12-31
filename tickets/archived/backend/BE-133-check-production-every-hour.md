# BE-133: Check production every hour

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.7
- **Assigned agent / harness / model:**
- **Depends on:** [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md), [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md)
- **Can run in parallel with:** none
- **Public endpoint?** no (no endpoints)
- **Review size:** ~110 lines, 1 script, 1 workflow and a test, ~12 min

## Goal

Every hour GitHub wakes the API, checks `/ping`, `/health` and `/ready`, and emails me only if they are still wrong after 3 minutes.

## Why this ticket exists

Render checks the API from the inside. This check runs somewhere else, so it still works when Render doesn't. The code needs only [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md) and can be written before the launch, but the last acceptance criteria need [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md).

## Read first

- EPIC-014 §5.7.
- `.github/workflows/make-com-security.yml`: the house style for a workflow.
- **A sleeping free service** takes about a minute to answer its first request. That is normal, so one slow or failed try proves nothing.

## Design

- **Pattern:** retry with a deadline. Keep trying until everything is right or 3 minutes have passed.
- **Data flow:** address from the environment → fetch three routes → `problems` → nothing printed: exit 0; otherwise wait and retry → deadline: exit 1.

## Packages

None. `curl` and `jq` are already on macOS and on GitHub's Ubuntu runners, so the workflow installs nothing.

## Details

- **Files:**
  - `scripts/check-health.sh` (new)
  - `.github/workflows/production-health.yml` (new)
  - `Makefile` (changed): `health-check: ## Check production once by hand (needs PRODUCTION_API_URL)`
  - `scripts/tests/check-health.test.sh` (new), run by `make infra-test`
- **Script** (`bash` 3.2 or later):
  - `DEADLINE_SECONDS=180` and `PAUSE_SECONDS=10`, which the environment can override so the tests are quick. Each request gets `curl --max-time` of 90 seconds or the time left, whichever is smaller.
  - `problems` prints one line per wrong route: `/ping` must be `200` with `{"ping": "pong"}`, `/health` `200` with `status` `ok`, and `/ready` `200`. A body that isn't JSON is a problem, not a crash.
  - The loop uses bash's `SECONDS` and always stops at the deadline.
  - `PRODUCTION_API_URL` must be `https://` with a host. Missing or wrong: exit 2, without repeating the value.
  - **It never prints the address.** Run `curl --silent` without `--show-error`, because curl's error text contains the host name; print only its exit code. Never use `set -x`. Prints one line per try, and the version when it passes.
- **Workflow:**
  - `schedule: cron: "23 * * * *"` and `workflow_dispatch`.
  - `if: vars.PRODUCTION_HEALTH_ENABLED == 'true'`: an on/off switch that needs no commit. It also keeps the check quiet if this merges before the launch.
  - `permissions: contents: read`, `timeout-minutes: 6`, and a `concurrency` group so runs don't overlap.
  - Address from `secrets.PRODUCTION_API_URL`. It holds no API key.

## Steps

1. `problems` and the retry loop, with tests.
2. The command, the `make` target and the workflow.
3. **Human:** in the GitHub repo settings, add the Actions secret `PRODUCTION_API_URL` and the variable `PRODUCTION_HEALTH_ENABLED=true`. Check that GitHub emails you about failed workflows.

## Tests

`scripts/tests/check-health.test.sh` is plain bash. It puts a fake `curl` first on the `PATH` and uses a deadline of a few seconds, so it never touches the network.

- all good: exits 0 and prints the version
- each wrong route is named
- a slow wake-up isn't a failure: the fake fails twice, then passes
- it gives up after the deadline with exit 1
- the output never contains the address, also when `curl` fails
- a plain `http://` address is refused with exit 2

## Acceptance criteria

- [ ] A run against a sleeping API passes
- [ ] A run against a wrong address fails after about 3 minutes and sends an email
- [ ] The address appears nowhere in the workflow log
- [ ] Setting `PRODUCTION_HEALTH_ENABLED` to `false` stops the checks
- [ ] A scheduled run, not only a manual one, has passed
- [ ] `make infra-test` passes, and `make release-check` still finishes within 30 seconds
- [ ] Nothing is added under `api/`

## How to verify by hand

1. Leave production alone for 20 minutes, then Actions → production-health → **Run workflow** → passes.
2. Change the secret to `https://example.invalid` and run it again → fails after about 3 minutes, and an email arrives. Put the real address back and run it once more.

## Review guide

1. The retry loop: does it always stop?
2. Anything printed: could the address or a `curl` message slip out? The logs are public.
3. The workflow: least permissions, and no key?

Should *not* be in the diff: an API key, the address, extra actions beyond checkout.

## Out of scope

- What to do when the email arrives → [BE-134-practice-rollback-and-restore](../../backend/BE-134-practice-rollback-and-restore.md).
- Checking make.com. The epic leaves it out.

## Notes / log
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
