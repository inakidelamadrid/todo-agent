# BE-125: `make release-check` runs every suite in 30 seconds

- **Status:** review
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BE-123-pass-all-tests-in-main](../archived/backend/BE-123-pass-all-tests-in-main.md), [BE-124-store-last-10-test-runs](../archived/backend/BE-124-store-last-10-test-runs.md)
- **Can run in parallel with:** [BE-126-decide-who-can-push](../archived/backend/BE-126-decide-who-can-push.md), [BE-128-add-ready-database-check](../archived/backend/BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](../archived/backend/BE-129-hide-api-docs-in-production.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~140 lines, 1 script plus `Makefile`, ~15 min

## Goal

`make release-check` runs the API tests, web tests and web build within 30 seconds in total. Only if everything passes does it add a record to `.deployreqs`.

## Why this ticket exists

This is the only way to create proof that a version was tested. [BE-124-store-last-10-test-runs](../archived/backend/BE-124-store-last-10-test-runs.md) built the store; [BE-127-block-untested-pushes](../archived/backend/BE-127-block-untested-pushes.md) will demand a record before a push to `main` or `production`.

## Read first

- `scripts/release-records.sh` from [BE-124-store-last-10-test-runs](../archived/backend/BE-124-store-last-10-test-runs.md).
- `api/tests/conftest.py`, `migrated_test_db`: test databases are named `<POSTGRES_DB>_test_<worker>`, so changing `POSTGRES_DB` changes them all. Environment variables win over `.env.db` in `Settings`.

## Design

- **Pattern:** one shell script. It runs each suite, reads its summary line, and records only a clean pass.
- **Data flow:** clean tree? → run each step with the time left → read the counts → still the same clean tree? → `release-records.sh add`.

## Packages

None in the project. The script needs `bash` 3.2 or later, `jq`, `perl` and `bc`, all part of macOS.

## Details

- **Files:** `scripts/release-check.sh` (new), `Makefile` (changed: `release-check`).
- **Make target:** `@scripts/release-check.sh`
- **Steps, in order, from the repo root:** `make api-test`, `make web-test`, `make web-build`.
- **Environment for the steps:** the caller's, plus `POSTGRES_DB=todo_agent_release` and `NO_COLOR=1`. The separate name stops a builder's test run from deleting this run's databases, and the reverse.
- **Reading the results:**
  - `api_summary` reads pytest's last summary line, such as `628 passed in 15.20s`.
  - `web_summary` reads the `Tests  248 passed (248)` line, not `Test Files`.
  - A clean pass has at least one passed test and nothing failed, errored, skipped or todo. No summary counts as a failure.
- **Time limit:** `LIMIT_SECONDS=30`, shared by all steps. `set -m` gives each step its own process group, and a background watchdog kills the whole group when time runs out, so no `pytest` worker keeps running. macOS has no `timeout` command.
- **Refuses to start when:**
  - `git status --porcelain` prints anything (uncommitted or untracked files);
  - `web/node_modules/.package-lock.json` is missing or older than `web/package-lock.json`. Message: `run: cd web && npm ci`. API packages need no check, because `uv run` syncs them.
- **Before recording:** checks again that the tree is clean and `HEAD` hasn't moved.
- **Output:** one line per step with its time. On failure, the last 40 lines of that step's output and exit code 1. On success: `✓ Recorded <short commit>: 628 API tests, 248 web tests, 21.4 s`.

## Steps

1. The runner with the shared time limit.
2. The two summary readers.
3. The refusals, the record and the `make` target.

## Tests

No pytest file: the script is infra, and a pytest test would make the suite test its own runner. The failure paths were checked by hand in a temporary repository with a fake `make` (see the log). [BUG-004-release-script-gaps](../archived/bugs/BUG-004-release-script-gaps.md) turns those checks into a shell test under `make infra-test`.

## Acceptance criteria

- [x] On a clean `main`, `make release-check` passes and adds one record whose `tree` equals `git rev-parse "HEAD^{tree}"`
- [x] A failing test and a dirty tree each exit 1 and add no record
- [x] A run over 30 seconds exits 1 and adds no record (checked by the builder, PR #106)
- [x] A stopped database exits 1 and adds no record
- [x] Skipped tests count as a failure
- [ ] It can run while `make api-test` runs in another workspace, and both pass

## How to verify by hand

1. `make release-check`, then `tail -1 .deployreqs`.
2. `touch x && make release-check`: refused. `rm x`.
3. On a scratch branch, commit a test that fails, then run it: exit 1, no new record. Delete the branch.

## Review guide

1. `api_summary` and `web_summary`: can any broken run look like a pass?
2. The time limit: is it shared by all steps, and are child processes stopped?
3. The end of the run: is the tree checked again before the record is written?

Should *not* be in the diff: git hooks, changes to the existing test targets, dropped or skipped tests to save time.

## Out of scope

- Refusing pushes → [BE-127-block-untested-pushes](../archived/backend/BE-127-block-untested-pushes.md).

## Notes / log

2026-12-27: implemented. The runner is `scripts/release-check.sh` (bash),
not Python: the whole release flow is infra, outside the business app,
per review of BE-124. No pytest file exists for it (a Python test would
defeat the point of keeping it out of the app); the failure paths were
verified by hand in a temporary git repository with a fake `make`:
failing step -> exit 1 and no record; skipped tests -> "not a clean
pass"; dirty tree -> refused before any step; a 60-second step is
stopped at the 30-second budget and no child process survives. macOS
notes: no GNU timeout, so a background watchdog kills the step's process
group; `set -m` (job control) gives each background step its own group
on macOS, which is what makes that kill reach every pytest worker and
npm child. The record is written through BE-124's
`scripts/release-records.sh`. Measured on main: 20.0 s total
(17.6 API + 1.5 web tests + 0.9 build); the record's tree equals
`git rev-parse HEAD^{tree}`. This workspace needed `nvm use`
(Node 26.15.1, pinned by BE-123) before `npm ci`.

2026-12-27: ticket text rewritten to describe the merged script (PR #106).
Checked again on `main` at `da4561e`: 628 API and 248 web tests in 20.6 s, and
the recorded tree matches. The stopped database and the parallel run haven't
been checked, so their boxes stay open. Three gaps found → [BUG-004-release-script-gaps](../archived/bugs/BUG-004-release-script-gaps.md).

2026-12-27, sweep up to 3c810e7: not archived. The stopped database adds no record. The parallel run fails: `make release-check` was stopped at 30 s while `make api-test` ran in another clone. On an idle machine it took 28.6 s and 28.7 s, and a third run was stopped at the limit. See [finding 1](../../reviews/2026-12-27-3c810e7.md#findings).

2026-12-30, sweep up to 8a21761: still not archived. The limit is now 60 s (PR #117). Alone it took 48.1 s and 34.0 s. Beside `make api-test` in another clone, one run of three was stopped at 60 s and the others took 53.4 s and 54.5 s.
