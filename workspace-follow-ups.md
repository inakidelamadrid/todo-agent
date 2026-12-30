# Workspace follow-ups: infra steps across the clones

Infra tickets can leave **"still human"** steps that must run inside each
workspace clone — hook installs, git config, local settings. This file
records those steps in one place, newest section last, so nothing depends
on remembering a ticket's fine print.

## How this file works

- **This versioned file holds the instructions.** It is written by
  whatever PR's ticket leaves follow-up work: one section per ticket,
  self-contained (which workspaces, which commands, in what order).
  Checkboxes stay open here so no clone misses a step.
- **Each workspace fills its own gitignored copy**, never this file:
  four clones writing to one versioned checklist would conflict on every
  merge. After pulling a section, create your local copy once:

  ```bash
  cp workspace-follow-ups.md workspace-follow-ups.local.md   # gitignored, see .gitignore
  ```

- **The agent in each workspace** reviews the checklist in its local copy,
  runs the steps in order, and checks the boxes there. Nacho prunes
  finished sections from this file.
- Fail closed, like the rest of infra: a step that can't run (command
  missing, clone without the setting) is left unchecked and reported —
  never ticked off "to be safe".

---

## 2026-12-27 — BE-127: install the pre-push gate

The gate lives in the worktrees, so every clone installs it by copy.
Nothing can run until a branch containing BE-127's `main` merge is
pulled. Rules of the gate (see `scripts/push-gate.sh`): pushing `main`
needs `todo-agent.release=true` **and** a passing `make release-check`
record; pushing `production` is refused everywhere since BUG-006 (it
receives PRs from `main` on GitHub); every other branch pushes freely;
never use `git push --no-verify` (CLAUDE.md).

**Every workspace — todo-agent, todo-agent-backend, todo-agent-frontend,
todo-agent-reviewer:**

- [ ] `git checkout main && git pull` (pull a `main` that includes the BE-127 merge)
- [ ] `make hooks-install` → prints `install-hooks: …/pre-push installed`
- [ ] Re-run `make hooks-install` whenever `scripts/pre-push.sh` changes (it tells you: the hook is a copy, not a path into the worktree)

**Only in `todo-agent` (the main workspace):**

- [ ] `git config --local todo-agent.release true`

**Verification (dry-run pushes, nothing is sent):**

- [ ] In `todo-agent`, on an untested commit: `git push --dry-run origin HEAD:main` → refused, naming `make release-check`; after `make release-check` → allowed
- [ ] In every workspace: `git push --dry-run origin HEAD:production` → refused, naming the pull request (after BUG-006 merges and `make hooks-install` runs again)
- [ ] In each role workspace: `git push --dry-run origin HEAD:main` → refused ("only the main workspace"); a feature branch push still allowed
- [ ] Never verified and never will be in a role workspace: `todo-agent.release`
