# BUG-006: Production accepts direct pushes

- **Status:** done
- **Priority:** 5 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [BUG-005-release-gate-limits-are-hardcoded](BUG-005-release-gate-limits-are-hardcoded.md), but both change `scripts/push-gate.sh`: the second one merged rebases
- **Public endpoint?** no (no endpoints)
- **Review size:** ~70 lines, 2 scripts and their tests, plus documents, ~15 min

## What is wrong

Render deploys every push to `production`, and the main workspace can push there with no test record (`scripts/push-gate.sh`, rule 5 covers `main` only). Untested code can go live, and nothing on GitHub shows whether it was tested.

## Goal

The only way into `production` is a pull request from `main` whose description holds the `make release-check` record for the exact commit being released. The record is a rule for people: GitHub doesn't check it.

Decided by Nacho on 2026-12-29. It replaces `git push origin main:production` and the epic's rule "Never merge a pull request into `production` on GitHub".

## Details

**1. Block the push.** In `scripts/push-gate.sh`, every push to `refs/heads/production` is refused, in every workspace, with or without a record. The message says to open a pull request from `main`. The rules for `main` don't change.

**2. Put the record in the pull request.** The description has one line, with the record exactly as `.deployreqs` stores it:

```
Release-check: {"tree":"…","commit":"…","testedAt":"…","durationSeconds":26.8,"apiTests":637,"webTests":248}
```

Get it after `make release-check` with `scripts/release-records.sh get "$(git rev-parse 'HEAD^{tree}')"`.

**3. Merge only the tested commit.** `gh pr merge <number> --merge --match-head-commit <tested commit>` refuses if `main` moved after the test. An automatic comparison on GitHub was planned here and dropped (see the log).

**4. Human step:** in GitHub, add a ruleset for `production` that requires a pull request, allows only merge commits, and blocks force-pushes and deletion. After this merges, re-run `make hooks-install` in each clone, because the hook is a copy.

**5. Documents:** update EPIC-014 §5.3 and its acceptance criteria, `CLAUDE.md` ("Never send without asking"), and `runbooks/render-production.md`. Nacho or the planner updates "How to release" in Google Docs when this merges.

## Known limit

The record is written by hand, and nothing stops a release that skipped `make release-check`. `--match-head-commit` catches only a `main` that moved after the test.

## Tests

Plain bash in `scripts/tests/`, no new framework:

- `push-gate`: a push to `production` is refused in the main workspace, with a record, and as a new branch; the cases for `main` still pass
- `pre-push`: a real push to `production` is refused even with a record, and nothing reaches the remote

## Acceptance criteria

- [ ] `git push --dry-run origin main:production` is refused in all four workspaces, and the message says what to do
- [ ] The ruleset requires a pull request, allows only merge commits, and blocks force-pushes and deletion (human)
- [ ] "How to release" and the run book describe the pull request
- [ ] Merging the pull request starts a deploy on Render (human)
- [ ] `make infra-test` passes, and `make release-check` still finishes within its limit

## Out of scope

- Running the test suites on GitHub, or checking the test record there.
- Gating merges into `main`.

## Notes / log

- 2026-12-30: Nacho turned on the ruleset `protect production`: a pull request is required, and force-pushes and deletion are blocked. Read back through the API. It still allows squash and rebase merges.
- 2026-12-30: steps 1 and 5 done: the hook refuses every push to `production`, and the documents describe the pull request.
- 2026-12-30: Nacho dropped the GitHub check that compared the record with the released commit: one person releases, and `--match-head-commit` already refuses if `main` moved after the test. Nothing catches a forgotten `make release-check`.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
