# BE-126: Decide who can push to which branch

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BUG-004-release-script-gaps](../bugs/BUG-004-release-script-gaps.md) (for `make infra-test`)
- **Can run in parallel with:** [BE-128-add-ready-database-check](../../backend/BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](../../backend/BE-129-hide-api-docs-in-production.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~80 lines, 1 script plus a test, ~10 min

## Goal

One shell function answers "is this push allowed, and if not, why?" for every combination of workspace, branch and test proof.

## Why this ticket exists

The rules are the part of the gate worth reading slowly. Keeping them apart from git and files means each rule is one line and one test. [BE-127-block-untested-pushes](../../backend/BE-127-block-untested-pushes.md) connects them to git.

## Read first

- EPIC-014 §5.3, "Who may push".
- **What git tells a `pre-push` hook:** one line per branch being pushed, `<local ref> <local hash> <remote ref> <remote hash>`. A hash of 40 zeros means "doesn't exist": as the local hash it is a deletion, as the remote hash it is a new branch. See [githooks](https://git-scm.com/docs/githooks#_pre_push).

## Design

- **Pattern:** specification / predicate, in shell. The function decides from its arguments alone; it runs no git and reads no files.
- **Data flow:** facts as arguments → `push_refusal` → a message and exit code 1, or silence and 0.

## Packages

None. `bash` 3.2 or later, which is what macOS has: no associative arrays, no `${x,,}`, no `mapfile`.

## Details

- **Files:**
  - `scripts/push-gate.sh` (new): only functions. Loading it with `source` prints and runs nothing.
  - `scripts/tests/push-gate.test.sh` (new), run by `make infra-test`
- `is_protected_ref <remote_ref>`: true for exactly `refs/heads/main` and `refs/heads/production`.
- `is_hash <text>`: true for exactly 40 lowercase hex characters.
- `push_refusal <remote_ref> <local_hash> <remote_hash> <can_release> <is_fast_forward> <is_tested>`: the last three are the words `yes` or `no`. **Anything other than `yes` counts as no**, so an empty or missing fact refuses. Checked in this order:

| # | Situation | Result |
|---|---|---|
| 1 | The remote ref isn't protected | allowed |
| 2 | A hash isn't 40 hex characters | refused: "can't read this push" |
| 3 | Deletes a protected branch | refused, everywhere |
| 4 | Not the main workspace | refused: "only the main workspace may push to `main` or `production`" |
| 5 | Not a fast-forward, and not a new branch | refused: force-push |
| 6 | Not tested | refused: "run `make release-check`" |
| 7 | Otherwise | allowed |

The function looks only at the *remote* ref, so `my-branch:main` is treated as a push to `main`.

## Steps

1. `is_protected_ref` and `is_hash`, with tests.
2. `push_refusal`, one row of the table at a time, each with its test.

## Tests

`scripts/tests/push-gate.test.sh` is plain bash: it loads `push-gate.sh`, prints one line per case and exits 1 if any case fails. No test framework.

- a feature branch is allowed in every workspace
- a role workspace can't push `main` or `production` (both branches)
- deleting a protected branch is refused in the main workspace
- a force-push is refused even with proof
- the first push of `production` is allowed with proof
- an untested push is refused, and the message names `make release-check`
- a malformed hash is refused
- an empty fact is refused, for each of the three facts
- `refs/heads/main2` and `refs/tags/main` aren't protected

## Acceptance criteria

- [ ] Every row of the table has a test
- [ ] `push-gate.sh` runs no git command, reads no file and prints nothing when loaded
- [ ] Refusal messages say what to do next
- [ ] `make infra-test` passes, and `make release-check` still finishes within 30 seconds
- [ ] Nothing is added under `api/`

## How to verify by hand

`make infra-test`: the case names read as the rules. Break one rule in `push-gate.sh` and run it again: it fails. Undo it.

## Review guide

1. `push_refusal`, against the table: is the order the same?
2. Is there any input for which a protected push slips through as allowed?

Should *not* be in the diff: Python, git commands, reading `.deployreqs`, a hook file.

## Out of scope

- Running git and installing the hook → [BE-127-block-untested-pushes](../../backend/BE-127-block-untested-pushes.md).

## Notes / log
- 2026-12-27: Reviewed in the sweep up to 3c810e7 (PRs #104, #105, #108, #109).
