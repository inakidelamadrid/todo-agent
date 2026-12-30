# BE-127: Block untested pushes with a git hook

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BE-125-run-release-check-in-30s](../../backend/BE-125-run-release-check-in-30s.md), [BE-126-decide-who-can-push](BE-126-decide-who-can-push.md)
- **Can run in parallel with:** [BE-128-add-ready-database-check](BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](BE-129-hide-api-docs-in-production.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~100 lines, 2 scripts plus a test, `Makefile` and `CLAUDE.md`, ~12 min

## Goal

After `make hooks-install`, git refuses any push to `main` or `production` that breaks the rules, in under a second. Other pushes work as before.

## Why this ticket exists

It joins the rules ([BE-126-decide-who-can-push](BE-126-decide-who-can-push.md)) to the proof ([BE-124-store-last-10-test-runs](BE-124-store-last-10-test-runs.md), [BE-125-run-release-check-in-30s](../../backend/BE-125-run-release-check-in-30s.md)) and turns the gate on.

## Read first

- `scripts/push-gate.sh` and `scripts/release-records.sh`. Note that `get` exits 0 even when it finds nothing.
- **Why the hook is copied.** Git can point at a folder in the repo (`core.hooksPath`), but that folder changes with the branch you are on. On a branch older than the hook the folder is missing, and git skips the gate silently. Files copied into `.git/hooks` stay on every branch. The cost: run `make hooks-install` again when the hook changes.

## Design

- **Pattern:** thin shell over a pure core. The hook collects facts from git and calls `push_refusal`.
- **Data flow:** git's stdin → `read` four words per line → facts from git → `push_refusal` → stderr and exit code.

## Packages

None. `bash` 3.2 or later, `git` and `jq`. No Python and no virtualenv.

## Details

- **Files:**
  - `scripts/pre-push.sh` (new): first line `#!/usr/bin/env bash`
  - `scripts/install-hooks.sh` (new)
  - `Makefile` (changed): `hooks-install: ## Install the pre-push gate in this clone`
  - `CLAUDE.md` (changed): the rule below
  - `scripts/tests/pre-push.test.sh` (new), run by `make infra-test`
- **Installing** copies three files into the folder `git rev-parse --git-path hooks` names: `pre-push.sh` as `pre-push`, `push-gate.sh` and `release-records.sh`, all executable. The hook finds the other two beside itself, with `$(dirname "$0")`.
- **Always pass the store's path.** `release-records.sh` looks for `.deployreqs` in the folder above itself, and for the installed copy that is `.git/`, where there is no store. The hook calls `release-records.sh get "$tree" "$(git rev-parse --show-toplevel)/.deployreqs"`.
- **The installer refuses** when `core.hooksPath` is set (git would ignore `.git/hooks`), or when a `pre-push` that isn't ours is already there. It recognises ours by a marker comment, `# todo-agent push gate`. Running it twice is fine.
- **Facts the hook collects**, only for protected branches:
  - `can_release`: `yes` when `git config --local --type=bool --get todo-agent.release` prints `true`. `--local` means a global setting can't turn it on.
  - `tree`: `git rev-parse <local hash>^{tree}`
  - `is_fast_forward`: `git merge-base --is-ancestor <remote hash> <local hash>`. If the remote commit isn't known locally, treat it as not a fast-forward; the message suggests `git pull`.
  - `is_tested`: `yes` only when `get` exits 0 **and** prints a record. Weighed by `push_refusal` for pushes to `main` only: production receives PRs from `main` on GitHub and is never test-gated.
- **Fails closed:** any git error, a line without exactly four words, a missing `jq` or a missing script beside the hook refuses a protected push. Don't rely on `set -e` for this: it is ignored inside `if` and `||`. Start each fact as `no` and set `yes` only after its command succeeds.
- **Exit codes:** 0 allows, 1 refuses. One refused branch refuses the whole push.
- **`CLAUDE.md`**, under "Never send without asking": "Never use `git push --no-verify`. The pre-push hook is the only test gate before production; if it refuses, report why."

## Steps

1. `pre-push.sh`, tested against temporary repositories.
2. `install-hooks.sh` and the `make` target.
3. The `CLAUDE.md` rule.
4. **Human:** in `todo-agent`, run `make hooks-install`, then `git config --local todo-agent.release true`.
5. **Human:** after pulling `main` in each role workspace, run `make hooks-install` there, without the second command.

## Tests

`scripts/tests/pre-push.test.sh` is plain bash. Each case uses a temporary repository with a local bare remote and really runs `git push`. Records are written with `release-records.sh add`, never by running the suites.

- a feature branch push succeeds without proof
- a role clone can't push `main`
- `my-branch:main` is refused
- a release clone pushing `main` needs a record
- a release clone pushes `production` without a record
- a new commit needs a new record (`main`)
- a force-push and a delete are refused
- a push is refused when `jq` isn't on the `PATH`
- the hook still works on a branch without the scripts
- the installer keeps a foreign hook, and refuses when `core.hooksPath` is set

## Acceptance criteria

- [ ] All four workspaces have the hook, and only `todo-agent` has `todo-agent.release=true`
- [ ] Each role workspace is refused on `main` and `production`, including `my-branch:main`, and can still push a feature branch
- [ ] `todo-agent` is refused on `main` without a matching record and allowed after `make release-check`
- [ ] A push to `production` needs no record (the test gate covers `main` only)
- [ ] The hook takes less than a second
- [ ] `CLAUDE.md` forbids `--no-verify`
- [ ] `make infra-test` passes, and `make release-check` still finishes within 30 seconds
- [ ] Nothing is added under `api/`

## How to verify by hand

`--dry-run` runs the hook without sending anything. The hook only runs when there is something to push, so make a commit on a scratch branch first.

1. In `todo-agent-backend`: `git push --dry-run origin HEAD:main` → refused.
2. In `todo-agent`, on an untested commit: `git push --dry-run origin HEAD:main` → refused, naming `make release-check`.
3. Run `make release-check`, then repeat step 2 → allowed.
4. In `todo-agent`: `git push --dry-run origin HEAD:production` → allowed without a record.

## Review guide

1. `pre-push.sh`: what happens when a git command fails? It must refuse.
2. `install-hooks.sh`: can it overwrite someone else's hook?
3. The tests: do they run a real `git push`?

Should *not* be in the diff: running the test suite from the hook, a change to the rules in `push-gate.sh`, Python.

## Out of scope

- Merges made on GitHub. No local hook sees them, which is why Render follows `production` → [BE-130-describe-render-setup-in-code](BE-130-describe-render-setup-in-code.md).

## Notes / log

## Notes / log


- 2026-12-27: the human steps below are tracked, workspace by workspace, in `workspace-follow-ups.md` (each clone checks its own gitignored `workspace-follow-ups.local.md`).
- 2026-12-27, from Nacho, before implementation finished: the SHA size gate is removed for all workspaces — `push-gate.sh` accepts hashes in the shape git sends them (40 hex SHA-1, 64 SHA-256) and detects "does not exist" as all zeros at any length. The test record gate covers pushes to `main` only: `production` receives PRs from `main` on GitHub, so a local push to `production` is not test-gated (and releases no longer need `git push origin main:production`). Role workspaces' only restriction is unchanged: they can't push to `main` or `production`. This supersedes BE-126's refusal rows 2 (malformed hash) and 6 (untested, both branches); BUG-005's hash-length half is obsolete.
- 2026-12-27, sweep up to 3c810e7: the code is reviewed. Installed and checked by dry run in `todo-agent-reviewer`; `todo-agent` has the hook and `todo-agent.release=true`; `todo-agent-backend` and `todo-agent-frontend` don't have the hook yet. See findings 2 to 4 in [the report](../../../reviews/2026-12-27-3c810e7.md#findings).
- 2026-12-30: Reviewed in the sweep up to 8a21761 (PR #111). The hook is installed in all four clones, and each one refuses or allows the sample pushes as described. The 30-second criterion is now 60 (PR #117).
