# BE-126: Decide who can push to which branch

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [BE-123-pass-all-tests-in-main](BE-123-pass-all-tests-in-main.md), [BE-124-store-last-10-test-runs](BE-124-store-last-10-test-runs.md), [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](BE-129-hide-api-docs-in-production.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~80 lines, 1 file plus tests, ~10 min

## Goal

One pure function answers "is this push allowed, and if not, why?" for every combination of workspace, branch and test proof.

## Why this ticket exists

The rules are the part of the gate worth reading slowly. Keeping them apart from git and files means each rule is one line and one test. [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md) connects them to git.

## Read first

- EPIC-014 §5.3, "Who may push".
- **What git tells a `pre-push` hook:** one line per branch being pushed, `<local ref> <local hash> <remote ref> <remote hash>`. A hash of 40 zeros means "doesn't exist": as the local hash it is a deletion, as the remote hash it is a new branch. See [githooks](https://git-scm.com/docs/githooks#_pre_push).

## Design

- **Pattern:** specification / predicate. Pure functions over a frozen value; no git, no files, no clock.
- **Data flow:** hook line → `parse_push_line` → `PushRequest` → `refusal` → message or `None`.

## Packages

None new. Standard library only, and Python 3.9 compatible, for the same reason as [BE-124-store-last-10-test-runs](BE-124-store-last-10-test-runs.md).

## Details

- **Files:** `api/scripts/push_gate.py` (new), `api/tests/test_push_gate.py` (new).
- `PROTECTED_REFS = frozenset({"refs/heads/main", "refs/heads/production"})`
- `PushRequest` (frozen dataclass): `local_hash: str`, `remote_ref: str`, `remote_hash: str`.
- `parse_push_line(line: str) -> PushRequest | None`: `None` for a line without exactly four parts.
- `is_deletion(push) -> bool`, `is_new_branch(push) -> bool`
- `refusal(push, *, can_release: bool, is_fast_forward: bool, tree: str | None, tested_trees: frozenset[str]) -> str | None`, checked in this order:

| # | Situation | Result |
|---|---|---|
| 1 | The remote ref isn't protected | allowed |
| 2 | Deletes a protected branch | refused, everywhere |
| 3 | Not the main workspace | refused: "only the main workspace may push to `main` or `production`" |
| 4 | Not a fast-forward, and not a new branch | refused: force-push |
| 5 | `tree` unknown, or not in `tested_trees` | refused: "run `make release-check`" |
| 6 | Otherwise | allowed |

The function looks only at the *remote* ref, so `my-branch:main` is treated as a push to `main`.

## Steps

1. The value and the parser, with tests.
2. `refusal`, one row of the table at a time, each with its test.

## Tests

- `test_feature_branch_is_allowed_in_every_workspace`
- `test_role_workspace_cannot_push_main_or_production` (both branches)
- `test_other_local_branch_to_main_is_refused`
- `test_deleting_a_protected_branch_is_refused_in_main_workspace`
- `test_force_push_is_refused_even_with_proof`
- `test_first_push_of_production_is_allowed_with_proof`
- `test_untested_tree_is_refused_and_names_the_command`
- `test_malformed_line_is_none`

## Acceptance criteria

- [ ] Every row of the table has a test
- [ ] The module imports nothing that reads files, runs commands or knows the time
- [ ] Refusal messages say what to do next
- [ ] Tests pass (`make api-test`)

## How to verify by hand

`cd api && uv run pytest tests/test_push_gate.py -v`: the test names read as the rules.

## Review guide

1. `refusal`, against the table: is the order the same?
2. Is there any input for which a protected push slips through as allowed?

Should *not* be in the diff: `subprocess`, reading `.deployreqs`, a hook file.

## Out of scope

- Running git and installing the hook → [BE-127-block-untested-pushes](BE-127-block-untested-pushes.md).

## Notes / log
