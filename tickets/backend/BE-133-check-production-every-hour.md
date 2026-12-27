# BE-133: Check production every hour

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.7
- **Assigned agent / harness / model:**
- **Depends on:** [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md), [BE-132-launch-production-on-render](BE-132-launch-production-on-render.md)
- **Can run in parallel with:** none
- **Public endpoint?** no (no endpoints)
- **Review size:** ~110 lines, 3 files plus tests, ~12 min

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
- **Data flow:** address from the environment → fetch three routes → `problems` → empty: exit 0; otherwise wait and retry → deadline: exit 1.

## Packages

None new. `urllib` from the standard library, so the workflow installs nothing. The retry is hand-written because it is one loop, and `tenacity` would add an install step to every run.

## Details

- **Files:**
  - `api/scripts/check_health.py` (new)
  - `.github/workflows/production-health.yml` (new)
  - `Makefile` (changed): `health-check: ## Check production once by hand (needs PRODUCTION_API_URL)`
  - `api/tests/test_check_health.py` (new)
- **Script:**
  - `DEADLINE_SECONDS = 180`, `PAUSE_SECONDS = 10`, and a limit per request of 90 seconds or the time left, whichever is smaller.
  - `Answer` (frozen dataclass): `status: int | None`, `body: dict | None`.
  - `problems(ping, health, ready) -> tuple[str, ...]` (pure): `/ping` must be `200` with `{"ping": "pong"}`, `/health` `200` with `status` `ok`, and `/ready` `200`.
  - `wait_until_healthy(fetch, now, sleep) -> tuple[str, ...]`: takes its clock and sleep as arguments, so tests are instant.
  - `PRODUCTION_API_URL` must be `https://` with a host. Missing or wrong: exit 2.
  - **It never prints the address**, and catches network errors to print only their type. Prints one line per try, and the version when it passes.
- **Workflow:**
  - `schedule: cron: "23 * * * *"` and `workflow_dispatch`.
  - `if: vars.PRODUCTION_HEALTH_ENABLED == 'true'`: an on/off switch that needs no commit. It also keeps the check quiet if this merges before the launch.
  - `permissions: contents: read`, `timeout-minutes: 6`, and a `concurrency` group so runs don't overlap.
  - Address from `secrets.PRODUCTION_API_URL`. It holds no API key.

## Steps

1. `problems` and `wait_until_healthy`, with tests.
2. The command, the `make` target and the workflow.
3. **Human:** in the GitHub repo settings, add the Actions secret `PRODUCTION_API_URL` and the variable `PRODUCTION_HEALTH_ENABLED=true`. Check that GitHub emails you about failed workflows.

## Tests

- `test_all_good_has_no_problems`
- `test_each_wrong_route_is_named`
- `test_slow_wake_up_is_not_a_failure`: fails for 70 fake seconds, then passes.
- `test_gives_up_after_the_deadline`
- `test_output_never_contains_the_address`
- `test_plain_http_address_is_refused`

## Acceptance criteria

- [ ] A run against a sleeping API passes
- [ ] A run against a wrong address fails after about 3 minutes and sends an email
- [ ] The address appears nowhere in the workflow log
- [ ] Setting `PRODUCTION_HEALTH_ENABLED` to `false` stops the checks
- [ ] A scheduled run, not only a manual one, has passed
- [ ] Tests pass (`make api-test`)

## How to verify by hand

1. Leave production alone for 20 minutes, then Actions → production-health → **Run workflow** → passes.
2. Change the secret to `https://example.invalid` and run it again → fails after about 3 minutes, and an email arrives. Put the real address back and run it once more.

## Review guide

1. `wait_until_healthy`: does it always stop?
2. Any `print`: could the address or an exception message slip out? The logs are public.
3. The workflow: least permissions, and no key?

Should *not* be in the diff: an API key, the address, extra actions beyond checkout.

## Out of scope

- What to do when the email arrives → [BE-134-practice-rollback-and-restore](BE-134-practice-rollback-and-restore.md).
- Checking make.com. The epic leaves it out.

## Notes / log
