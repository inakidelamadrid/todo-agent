# BUG-005: The release gate's time limit is hardcoded

- **Status:** done
- **Priority:** 5 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** other infra tickets that do not change the release check or record store
- **Public endpoint?** no (no endpoints)
- **Review size:** ~200 lines, 2 scripts plus Makefile and tests, ~30 min

## What is wrong

Found on 2026-12-27 while releasing PR #109: `make release-check` passed at **29.8 s** inside its former 30-second budget. BE-130 later raised the fixed limit to 60 seconds after checks took 34–48 seconds alone, but `scripts/release-check.sh` still has a hardcoded `LIMIT_SECONDS=60`.

More tests, CI hardware, or parallel load can still flip releases red even when every suite passes. The only recourse is editing a versioned script, so a cautious machine-specific adjustment also changes the rule for everyone.

## Goal

Make the total release budget configurable in one obvious place, with a cautious 60-second default. Nothing changes unless someone deliberately sets a value, and a nonsense value refuses to start.

## Design

An override must be explicitly set; an invalid override is a refusal, never a fallback; and the setting is visible in the proof record or refusal message, so a pass cannot hide a silently changed limit.

**Where the value lives.** No extra tooling or secrets are needed:

- **One-off:** prefix the command — `RELEASE_BUDGET_SECONDS=90 make release-check`.
- **Standing per-machine value:** an untracked `.env` at the **repo root**. It is already in `.gitignore`, so it stays local and is never committed. `release-check.sh` sources `$ROOT/.env` only when `RELEASE_BUDGET_SECONDS` is unset. A plain `KEY=value` file works with bash 3.2.

An explicitly passed variable therefore always wins over the file, including an explicitly empty value, which is rejected rather than replaced by the file or default.

**Budget validation.** `LIMIT_SECONDS="${RELEASE_BUDGET_SECONDS-60}"` preserves 60 when the variable is unset and rejects an empty value. Accept only a canonical decimal integer from 1 to 600; anything nonnumeric, zero-padded, empty, or outside that range refuses with a message naming the allowed range. An unreadable `.env` also refuses before any suite starts. The budget remains one total shared by all suites.

**Proof records.** `release-records.sh add` accepts a required `budgetSeconds` argument after `webTests`, validates it as an integer from 1 to 600, and stores it in the JSON record. `deployreqs-list` then shows the budget that produced each new proof. `make deployreqs-add` takes `budget=<seconds>` and passes it explicitly; there is no silent default at the add call site.

Records written before this field existed remain valid for `list`, `get`, and the push gate. Only newly added records must have a valid `budgetSeconds`.

## Steps

1. Add the environment override, `.env` loading, precedence, and range validation to `release-check.sh`.
2. Pass the chosen limit into `release-records.sh add`; store and display `budgetSeconds` without invalidating older records.
3. Update `make deployreqs-add` and its help text.
4. Extend the plain-bash tests; add no framework and nothing under `api/`.

## Tests

- Default with no `.env` or environment value is 60.
- A one-off override is used and recorded.
- A `.env` value applies when the variable is unset; an explicit value wins over it.
- `0`, `abc`, `601`, `060`, empty, and an invalid `.env` value refuse to start, name the range, and write no record.
- A short override changes the actual watchdog deadline; a timed-out run writes no record.
- New records store `budgetSeconds`; records without it still read.
- Invalid budgets cannot be added directly to the record store.

## Acceptance criteria

- [ ] The limit can be overridden, and a bad value refuses to start with a message saying what to do.
- [ ] The default run behaves exactly as today: 60 seconds, with no `.env` present.
- [ ] A standing override may live in the untracked repo-root `.env`; an explicitly passed variable wins over it.
- [ ] A passing new record records its budget, while older records remain readable.
- [ ] `make infra-test` passes, and `make release-check` still finishes within its budget.
- [ ] Nothing is added under `api/`.

## How to verify by hand

`RELEASE_BUDGET_SECONDS=90 make release-check` — same suites, 90-second ceiling, record shows `budgetSeconds: 90`. Then `RELEASE_BUDGET_SECONDS=potato make release-check` — refused with the allowed range. With no override, a passing record shows `budgetSeconds: 60`.

## Review guide

1. Can behavior change without an operator setting the variable or adding `.env`?
2. Does every invalid value fail closed, including an explicitly empty one?
3. Does `budgetSeconds` travel from `release-check.sh` into the record with no silent default at the `add` call site?
4. Do pre-BUG-005 records without `budgetSeconds` still pass `list` and `get`?

## Out of scope

- **Hash-length configuration:** removed after the 2026-12-30 review. BE-127 made `push-gate.sh` accept both 40-hex SHA-1 and 64-hex SHA-256 shapes without a fixed-length gate, so the ticket's original hash half is obsolete.
- Automatic detection of the clone's object format.
- Per-step budgets; the budget stays one total.
- Running git and installing the hook; see BE-127.

## Notes / log

- 2026-12-30 reviewer correction: use the current 60-second default, not the original 30, and drop the obsolete hash-length half. Restoring 30 would block releases whose checks already take 34–48 seconds.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
