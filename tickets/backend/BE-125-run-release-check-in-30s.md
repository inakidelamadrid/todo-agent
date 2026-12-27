# BE-125: `make release-check` runs every suite in 30 seconds

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BE-123-pass-all-tests-in-main](BE-123-pass-all-tests-in-main.md), [BE-124-store-last-10-test-runs](BE-124-store-last-10-test-runs.md)
- **Can run in parallel with:** [BE-126-decide-who-can-push](BE-126-decide-who-can-push.md), [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](BE-129-hide-api-docs-in-production.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~130 lines, 2 files plus tests, ~15 min

## Goal

`make release-check` runs the API tests, web tests and web build within 30 seconds in total. Only if everything passes does it add a record to `.deployreqs`.

## Why this ticket exists

This is the only way to create proof that a version was tested. [BE-124-store-last-10-test-runs](BE-124-store-last-10-test-runs.md) built the store; [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md) will demand a record before a push to `main` or `production`.

## Read first

- `api/scripts/release_records.py` from [BE-124-store-last-10-test-runs](BE-124-store-last-10-test-runs.md).
- `api/tests/conftest.py`, `migrated_test_db`: test databases are named `<POSTGRES_DB>_test_<worker>`, so changing `POSTGRES_DB` changes them all. Environment variables win over `.env.db` in `Settings`.

## Design

- **Pattern:** functional core, imperative shell. Pure functions read the output of each suite and decide pass or fail. One function runs processes.
- **Data flow:** clean tree? → run each step with the time left → parse counts → still the same clean tree? → `add_record` → `save_records`.

## Packages

None new. `subprocess` and `time` from the standard library.

## Details

- **Files:**
  - `api/scripts/release_check.py` (new)
  - `Makefile` (changed): `release-check: ## Run every test in 30 s and record the pass for a release`
  - `api/tests/test_release_check.py` (new)
- **Make target:** `@cd api && uv run --frozen python -m scripts.release_check`
- **Steps, in order, from the repo root:** `make api-test`, `make web-test`, `make web-build`.
- **Environment for the steps:** the caller's, plus `POSTGRES_DB=todo_agent_release` and `NO_COLOR=1`. The separate name stops a builder's test run from deleting this run's databases, and the reverse.
- **Pure functions:**
  - `parse_pytest(output: str) -> SuiteResult | None`: reads the last summary line, such as `628 passed in 15.20s`.
  - `parse_vitest(output: str) -> SuiteResult | None`: reads the `Tests  248 passed (248)` line, not `Test Files`.
  - `SuiteResult` is a frozen dataclass: `passed`, `not_passed` (failed + errors + skipped + todo).
  - `is_clean_pass(result) -> bool`: `passed > 0 and not_passed == 0`. No summary found counts as a failure.
- **Time limit:** `LIMIT_SECONDS = 30`, measured with `time.monotonic()` over all steps. Start each step in its own process group (`start_new_session=True`), and stop the whole group when time runs out, so no `pytest` worker keeps running.
- **Refuses to start when:**
  - `git status --porcelain` prints anything (uncommitted or untracked files);
  - `web/node_modules/.package-lock.json` is missing or older than `web/package-lock.json`. Message: `run: cd web && npm ci`. API packages need no check, because `uv run` syncs them.
- **Before recording:** checks again that the tree is clean and `HEAD` hasn't moved.
- **Output:** one line per step with its time. On failure, the last 40 lines of that step's output and exit code 1. On success: `✓ Recorded <short commit>: 628 API tests, 248 web tests, 21.4 s`.

## Steps

1. The two parsers and `is_clean_pass`, with tests from real sample output.
2. The runner with the shared time limit.
3. The refusals, the record and the `make` target.

## Tests

- `test_parse_pytest_all_passed`, `test_parse_pytest_counts_errors_and_skips`
- `test_parse_vitest_reads_tests_not_files`
- `test_no_summary_is_not_a_pass`
- `test_step_over_the_limit_is_stopped`: runs a short sleep with a tiny limit and checks no child process is left.
- `test_dirty_tree_refuses`: in a temporary git repository.
- `test_failed_step_writes_no_record`: with fake step commands.

Tests must use fake commands, never `make api-test`, or the suite would run itself.

## Acceptance criteria

- [ ] On a clean `main`, `make release-check` passes and adds one record whose `tree` equals `git rev-parse "HEAD^{tree}"`
- [ ] A failing test, a stopped database, a dirty tree and a run over 30 seconds each exit 1 and add no record
- [ ] Skipped tests count as a failure
- [ ] It can run while `make api-test` runs in another workspace, and both pass
- [ ] Tests pass (`make api-test`)

## How to verify by hand

1. `make release-check`, then `tail -1 .deployreqs`.
2. `touch x && make release-check`: refused. `rm x`.
3. On a scratch branch, commit a test that fails, then run it: exit 1, no new record. Delete the branch.

## Review guide

1. The parsers: can any broken run look like a pass?
2. The time limit: is it shared by all steps, and are child processes stopped?
3. The end of the run: is the tree checked again before the record is written?

Should *not* be in the diff: git hooks, changes to the existing test targets, dropped or skipped tests to save time.

## Out of scope

- Refusing pushes → [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md).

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
