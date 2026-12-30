# BUG-006: Production accepts direct pushes

- **Status:** todo
- **Priority:** 5 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [BUG-005-release-gate-limits-are-hardcoded](BUG-005-release-gate-limits-are-hardcoded.md), but both change `scripts/push-gate.sh`: the second one merged rebases
- **Public endpoint?** no (no endpoints)
- **Review size:** ~120 lines, 2 scripts, 1 workflow and tests, ~20 min

## What is wrong

Render deploys every push to `production`, and the main workspace can push there with no test record (`scripts/push-gate.sh`, rule 5 covers `main` only). Untested code can go live, and nothing on GitHub shows whether it was tested.

## Goal

The only way into `production` is a pull request from `main` whose description holds the `make release-check` record for the exact commit being released.

Decided by Nacho on 2026-12-29. It replaces `git push origin main:production` and the epic's rule "Never merge a pull request into `production` on GitHub".

## Details

**1. Block the push.** In `scripts/push-gate.sh`, every push to `refs/heads/production` is refused, in every workspace, with or without a record. The message says to open a pull request from `main`. The rules for `main` don't change.

**2. Put the record in the pull request.** The description has one line, with the record exactly as `.deployreqs` stores it:

```
Release-check: {"tree":"…","commit":"…","testedAt":"…","durationSeconds":26.8,"apiTests":637,"webTests":248}
```

Get it after `make release-check` with `scripts/release-records.sh get "$(git rev-parse 'HEAD^{tree}')"`.

**3. Compare the hashes on GitHub.** New `scripts/check-release-pr.sh`, run by new `.github/workflows/release-pr.yml` in a job named `release-record`. It passes only if:

- the pull request comes from `main` of this repository, not from a fork
- the description has exactly one `Release-check:` line, and it is a valid record (reuse the rules in `release-records.sh`)
- the record's `commit` equals the pull request's head commit (`github.event.pull_request.head.sha`)

Anything missing or unreadable fails.

- **Runs on:** `pull_request` into `production`, types `opened`, `edited`, `synchronize` and `reopened`. If `main` moves, the check fails until the new commit is tested and the line replaced.
- **Safety:** `permissions: contents: read`. Pass the description to the script as an environment variable, never inside a `run:` line, because anyone can write a pull request description in a public repo.
- It runs no tests, so the epic's "no test workflow on GitHub" still holds.

**4. Human step, after the merge:** in GitHub, add a ruleset for `production` that requires a pull request and the `release-record` check, allows only merge commits, and blocks force-pushes and deletion. **Without it, the check only warns:** GitHub would still allow the merge. The local hook also covers only clones where it is installed, so re-run `make hooks-install` in each one.

**5. Documents:** update EPIC-014 §5.3 and its acceptance criteria, `CLAUDE.md` ("Never send without asking"), and `runbooks/render-production.md`. Nacho or the planner updates "How to release" in Google Docs when this merges.

## Known limit

The line is written by hand, so it documents the test run but doesn't prove it. The hash comparison catches a forgotten or outdated run, not a made-up record.

## Tests

Plain bash in `scripts/tests/`, no new framework:

- `push-gate`: a push to `production` is refused in the main workspace, with a record, and as a new branch; the cases for `main` still pass
- `check-release-pr`: a matching record passes; no line, two lines, a damaged record, another commit, another source branch and a fork each fail
- a description containing `$(…)`, backticks and quotes is never executed

## Acceptance criteria

- [ ] `git push --dry-run origin main:production` is refused in all four workspaces, and the message says what to do
- [ ] A `main` → `production` pull request with the matching record passes the check
- [ ] The same pull request fails without the line, with another commit's record, and after `main` moves
- [ ] GitHub refuses the merge while the check fails (human, after step 4)
- [ ] Merging the pull request starts a deploy on Render (human)
- [ ] `make infra-test` passes, and `make release-check` still finishes within its limit

## Out of scope

- Running the test suites on GitHub.
- Gating merges into `main`.

## Notes / log
