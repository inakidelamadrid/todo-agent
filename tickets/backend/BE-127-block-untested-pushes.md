# BE-127: Block untested pushes with a git hook

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BE-125-run-release-check-in-30s](BE-125-run-release-check-in-30s.md), [BE-126-decide-who-can-push](BE-126-decide-who-can-push.md)
- **Can run in parallel with:** [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](BE-129-hide-api-docs-in-production.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~90 lines, 4 files plus tests, ~12 min

## Goal

After `make hooks-install`, git refuses any push to `main` or `production` that breaks the rules, in under a second. Other pushes work as before.

## Why this ticket exists

It joins the rules ([BE-126-decide-who-can-push](BE-126-decide-who-can-push.md)) to the proof ([BE-124-store-last-10-test-runs](BE-124-store-last-10-test-runs.md), [BE-125-run-release-check-in-30s](BE-125-run-release-check-in-30s.md)) and turns the gate on.

## Read first

- `api/scripts/push_gate.py` and `api/scripts/release_records.py`.
- **Why the hook is copied.** Git can point at a folder in the repo (`core.hooksPath`), but that folder changes with the branch you are on. On a branch older than the hook the folder is missing, and git skips the gate silently. Files copied into `.git/hooks` stay on every branch. The cost: run `make hooks-install` again when the hook changes.

## Design

- **Pattern:** thin shell over a pure core. The hook collects facts from git and calls `refusal`.
- **Data flow:** git's stdin → `parse_push_line` → facts from git → `refusal` → stderr and exit code.

## Packages

None new. The hook runs on the system `python3`, 3.9 or later, with the standard library.

## Details

- **Files:**
  - `api/scripts/pre_push.py` (new): first line `#!/usr/bin/env python3`
  - `api/scripts/install_hooks.py` (new)
  - `Makefile` (changed): `hooks-install: ## Install the pre-push gate in this clone`
  - `CLAUDE.md` (changed): the rule below
  - `api/tests/test_pre_push.py` (new)
- **Installing** copies three files into `.git/hooks/`: `pre_push.py` as `pre-push` (executable), `push_gate.py` and `release_records.py`. Python puts a script's own folder on the import path, so `pre_push.py` uses `from push_gate import …` and works in both places.
- **The installer refuses** when `core.hooksPath` is set (git would ignore `.git/hooks`), or when a `pre-push` that isn't ours is already there. It recognises ours by a marker comment, `# todo-agent push gate`. Running it twice is fine.
- **Facts the hook collects**, only for protected branches:
  - `can_release`: `git config --local --type=bool --get todo-agent.release` prints `true`. `--local` means a global setting can't turn it on.
  - `tree`: `git rev-parse <local hash>^{tree}`
  - `is_fast_forward`: `git merge-base --is-ancestor <remote hash> <local hash>`. If the remote commit isn't known locally, treat it as not a fast-forward; the message suggests `git pull`.
  - `tested_trees`: from `.deployreqs` at `git rev-parse --show-toplevel`.
- **Fails closed:** any git error, unreadable line or exception on a protected push refuses it.
- **Exit codes:** 0 allows, 1 refuses. One refused branch refuses the whole push.
- **`CLAUDE.md`**, under "Never send without asking": "Never use `git push --no-verify`. The pre-push hook is the only test gate before production; if it refuses, report why."

## Steps

1. `pre_push.py`, tested against temporary repositories.
2. `install_hooks.py` and the `make` target.
3. The `CLAUDE.md` rule.
4. **Human:** in `todo-agent`, run `make hooks-install`, then `git config --local todo-agent.release true`.
5. **Human:** after pulling `main` in each role workspace, run `make hooks-install` there, without the second command.

## Tests

Each uses a temporary repository with a local bare remote and really runs `git push`.

- `test_feature_branch_push_succeeds_without_proof`
- `test_role_clone_cannot_push_main`
- `test_branch_to_main_refspec_is_refused`
- `test_release_clone_needs_a_record`
- `test_release_clone_pushes_production_with_a_record`
- `test_new_commit_needs_a_new_record`
- `test_force_push_and_delete_are_refused`
- `test_hook_still_works_on_a_branch_without_the_scripts`
- `test_installer_keeps_a_foreign_hook`

## Acceptance criteria

- [ ] All four workspaces have the hook, and only `todo-agent` has `todo-agent.release=true`
- [ ] Each role workspace is refused on `main` and `production`, including `my-branch:main`, and can still push a feature branch
- [ ] `todo-agent` is refused without a matching record and allowed after `make release-check`
- [ ] The hook takes less than a second
- [ ] `CLAUDE.md` forbids `--no-verify`
- [ ] Tests pass (`make api-test`)

## How to verify by hand

`--dry-run` runs the hook without sending anything. The hook only runs when there is something to push, so make a commit on a scratch branch first.

1. In `todo-agent-backend`: `git push --dry-run origin HEAD:main` → refused.
2. In `todo-agent`, on an untested commit: `git push --dry-run origin HEAD:production` → refused, naming `make release-check`.
3. Run `make release-check`, then repeat step 2 → allowed.

## Review guide

1. `pre_push.py`: what happens when a git command fails? It must refuse.
2. `install_hooks.py`: can it overwrite someone else's hook?
3. The tests: do they run a real `git push`?

Should *not* be in the diff: running the test suite from the hook, a change to the rules in `push_gate.py`.

## Out of scope

- Merges made on GitHub. No local hook sees them, which is why Render follows `production` → [BE-130-describe-render-setup-in-code](BE-130-describe-render-setup-in-code.md).

## Notes / log
