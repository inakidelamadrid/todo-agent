# BUG-005: The release gate's two limits are hardcoded

- **Status:** todo
- **Priority:** 5 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BE-126-decide-who-can-push](../archived/backend/BE-126-decide-who-can-push.md) (in review, PR #109 — the hash-length half touches `push-gate.sh`)
- **Can run in parallel with:** [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~60 lines, 3 scripts plus tests, ~30 min

## What is wrong

Found on 2026-12-27 while releasing PR #109: `make release-check` passed at **29.8 s** inside a 30-second budget, and `push-gate.sh` shipped with a second hardcoded constant next to two older ones.

| # | Where | Hardcoded limit | Risk | Seen |
|---|---|---|---|---|
| 1 | `scripts/release-check.sh:22` | `LIMIT_SECONDS=30` | The suite measured 24.4–29.8 s on the main machine. Any slowdown — more tests, CI hardware, parallel load — flips releases red, and the only recourse is editing a versioned script per machine | 3 release runs, 2026-12-27 |
| 2 | `scripts/release-records.sh:57`, its `VALID_RECORD` jq filter, `scripts/push-gate.sh` (`_HEX40_RE`), `Makefile` (`deployreqs-add` help) | object hashes are exactly 40 hex | Git's SHA-256 object format writes 64-hex names. If this repo ever switches, every gate refuses valid proofs and pushes: fail closed, but wrongly, and in four places at once | Code inspection |

## Goal

Both limits configurable in one obvious place each, with cautious defaults: nothing changes unless someone deliberately sets a value, and a nonsense value refuses to start.

## Design

**Caution rules, both halves:** the default is the current behavior; an override must be explicitly set; an invalid override is a refusal, never a fallback; and the setting is visible in the proof record or the refusal message, so a pass can't hide behind a silently changed limit.

**Where the values live.** Two homes, both without extra tooling (no direnv, no secrets — the gate needs none):

- **One-off:** prefix the command — `RELEASE_BUDGET_SECONDS=60 make release-check`.
- **Standing per-machine value:** an untracked `.env` at the **repo root**. It is already in `.gitignore` (same slot as `api/.env`, which holds the Clerk keys), so it stays local forever and is never committed. Each infra script sources `$ROOT/.env` when it exists; the file may set `RELEASE_BUDGET_SECONDS` and `HASH_HEX_LEN`. A `KEY=value` file sourced by plain bash is all bash 3.2 needs.

Precedence rule: an explicitly passed variable always wins over the file. The scripts honor that by applying a file value only when the variable is still unset (`${VAR:=}`-style after sourcing), never by letting the file overwrite the environment. `push-gate.sh` keeps its BE-126 promise and reads no file: it takes `HASH_HEX_LEN` from its environment (BE-127's hook, which may source the same `.env`, or the caller's exported value).

1. **Test-time budget.** `LIMIT_SECONDS="${RELEASE_BUDGET_SECONDS:-30}"` in `release-check.sh`, after it sources `.env`. Accept only an integer from 1 to 600 (1 keeps the gate strict forever; 600 catches a fat-fingered `3000`); anything else — empty, non-numeric, out of range — refuses with a message naming the allowed range. `release-records.sh add` accepts a new `budgetSeconds` argument, stored in the record, shown by `deployreqs-list`; a proof then says which budget produced it. Default stays 30, so nothing moves until someone sets the variable in the environment or in `.env`.
2. **Hash length.** One `HASH_HEX_LEN=40` constant at the top of each of the three scripts, with the regexes built from it (`^[0-9a-f]{${HASH_HEX_LEN}}$`); `VALID_RECORD` takes the length via `jq --arg`. All three must agree — a mismatch is a startup refusal in `release-check.sh`, which sources nothing today, so it compares its own constant against `release-records.sh`'s with a quick parse or a shared check. Accepted values: 40 (SHA-1) and 64 (SHA-256); anything else refuses. `make deployreqs-add` help text says "40 or 64 hex".

**Records are proof for this machine only,** so switching `HASH_HEX_LEN` to 64 invalidates older 40-hex records — that is the existing fail-closed rule working as intended; note it in the script comment, nobody should be surprised when old records stop counting.

**Rejected alternative:** deriving the hash length from the clone itself (`git rev-parse --show-object-format`). Tempting, but `push-gate.sh` runs no git by design (BE-126), and an automatic value defeats "configurable, cautiously". Revisit only if the repo actually switches object format.

## Steps

1. Budget: env override, range validation, `budgetSeconds` in the record and `deployreqs-list`, tests for each.
2. Hash length: constants, built regexes, jq `--arg`, cross-check in `release-check.sh`, tests for 40 and 64, refusals for garbage.

## Tests

Extend the plain-bash files, no new framework:

- budget: default 30 unchanged; `RELEASE_BUDGET_SECONDS=45` changes the deadline; `0`, `abc`, `601`, and empty refuse to start and say the range
- budget: a `.env` value applies when the variable is unset; an explicitly passed variable wins over the same key in `.env`; a missing `.env` changes nothing
- budget: a record stores `budgetSeconds`; a record written under the default still reads
- hash: 40-hex accepted, 64-hex accepted when `HASH_HEX_LEN=64`; 39, 41, uppercase hex refused for both lengths
- hash: the three scripts agreeing is checked; a mismatched constant refuses `release-check.sh` to start

## Acceptance criteria

- [ ] Both limits can be overridden, and a bad value refuses to start with a message saying what to do
- [ ] The default run behaves exactly as today (30 s, 40 hex) — and with no `.env` present
- [ ] A standing override may live in the untracked repo-root `.env`; an explicitly passed variable wins over it
- [ ] A passing record records the budget it was made under
- [ ] `make infra-test` passes, and `make release-check` still finishes within its budget
- [ ] Nothing is added under `api/`

## How to verify by hand

`RELEASE_BUDGET_SECONDS=60 make release-check` — same result, 60 s ceiling, record shows `budgetSeconds: 60`. Then `RELEASE_BUDGET_SECONDS=potato make release-check` — refused with the range. Break one regex constant to 41 digits in `push-gate.sh` and run `make infra-test`: the length tests fail. Undo it.

## Review guide

1. Is any refusal reachable now that used to pass, or any pass that used to refuse, without the operator setting a variable?
2. `budgetSeconds` travels from `release-check.sh` into the record whole — no silent default at the `add` call site.

## Out of scope

- Running git and installing the hook → [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md).
- Automatic detection of the clone's object format (rejected alternative above).
- Per-step budgets; the budget stays the total.

## Notes / log
