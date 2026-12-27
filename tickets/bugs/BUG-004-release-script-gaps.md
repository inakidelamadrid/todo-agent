# BUG-004: The release scripts can lose records and accept an unclean run

- **Status:** todo
- **Priority:** 5 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BE-125-run-release-check-in-30s](../backend/BE-125-run-release-check-in-30s.md) (merged)
- **Blocks:** [BE-126-decide-who-can-push](../backend/BE-126-decide-who-can-push.md), which uses `make infra-test`
- **Public endpoint?** no (no endpoints)

## What is wrong

Found on 2026-12-27 on `main` at `da4561e`, by running both scripts in a temporary repository with a fake `make`.

| # | Script | Problem | Seen |
|---|---|---|---|
| 1 | `release-records.sh` | `add` on a store it can't read replaces the whole store with the new record and exits 0 | 10 records became 1 |
| 2 | `release-records.sh` | `get` pastes its argument into the `jq` filter, so a crafted "tree" matches every record | `get 'x" or true or "'` printed all 10 |
| 3 | `release-check.sh` | `xfailed`, `xpassed` and `deselected` tests still count as a clean pass | `627 passed, 1 xfailed` was recorded |
| 4 | `release-check.sh` | The watchdog's `sleep` outlives the run, so `make release-check \| cat` hangs until 30 seconds have passed | A 0.1 s run took 30 s |
| 5 | `release-check.sh` | The package check compares file times, and switching branches rewrites `package-lock.json`, so it can say "stale" when nothing changed | Refused right after `git switch main` and `git pull` |

## Fix

1. Read the old records first and stop if that fails.
2. Pass the tree with `jq --arg`, and refuse one that isn't 40 hex characters.
3. Accept only `passed` and `warnings` in pytest's summary; anything else isn't a clean pass.
4. Give the watchdog its own process group and kill the group, or send its output to `/dev/null`.
5. Compare contents, not times: for example, store a checksum of the lockfile in `web/node_modules/` after a successful `npm ci`.

## Where the tests go

- `Makefile`: `infra-test: ## Run the shell tests for the infra scripts`. It runs every `scripts/tests/*.test.sh` and fails if any of them fails.
- `scripts/release-check.sh`: one more step, `run_step infra-test make infra-test`, after `web-build`. Without it nothing would run these tests before a release.
- Each test is plain bash: it prints one line per case and exits 1 if any case fails. No test framework.

## Acceptance criteria

- [ ] Each row has a case in `scripts/tests/release-records.test.sh` or `scripts/tests/release-check.test.sh` that failed before the fix
- [ ] The tests use a fake `make`, never the real suites
- [ ] `make infra-test` fails when one case fails
- [ ] `make infra-test` passes, and `make release-check` runs it and still finishes within 30 seconds

## Notes / log
