# BUG-004: The release scripts can lose records and accept an unclean run

- **Status:** done
- **Priority:** 5 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BE-125-run-release-check-in-30s](../../backend/BE-125-run-release-check-in-30s.md) (merged)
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

2026-12-27: fixed on branch idelamadrid/BUG-004.
1. `add` reads the old store first and stops if jq can't (unreadable file); a case with chmod 000 covers it.
2. `get` uses `jq --arg` and refuses a tree that isn't 40 lowercase hex.
3. pytest summary is an allow-list (passed, warnings); xfailed/xpassed/deselected each have a case.
4. The watchdog closes stdout/stderr/stdin, so `make release-check | cat` returns when the run does; a piped fast-run case covers it.
5. Package check compares a sha1 of `package-lock.json` stored in `web/node_modules/.package-lock.sha1`, adopting it only at record time (writing earlier would dirty the tree); mtime-only and content-change cases cover it.
`make infra-test` runs every `scripts/tests/*.test.sh` and fails on any case (verified with a forced failure). `make release-check` runs `infra-test` after `web-build`: 24.9 s total.

2026-12-27 (review round 1, two points):
1. Singular `1 warning` was rejected; the allow-list now accepts
   `warning` and `warnings`, with a singular case in the tests.
2. `cmp -s package-lock.json node_modules/.package-lock.json` never
   matches on a real install (confirmed: the hidden lockfile has no ""
   entry and omits platform-optional packages). The mtime fallback and
   the silent `else ADOPT_MARKER=1` are gone. The check now proves
   contents with jq: every package entry the hidden lockfile lists must
   be identical to the root lockfile's entry for the same path. No
   marker file is written at all; a corrupt hidden lockfile, a version
   mismatch (even when the root file is older) and a jq failure all fail
   closed. Verified against the real install and in the fixture tests.
- 2026-12-27: Reviewed in the sweep up to 3c810e7 (PRs #104, #105, #108, #109).
