# FE-053: `make web-install` and env-free `web-test` / `web-build`

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** none (infra) · Milestone I1 ([outline](../../outlines/Infra_outline_reviewer-workspace.md))
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** BE-115
- **Review size:** ~50 lines, 3–4 files, ~6 min

## Goal

In a fresh clone (first: `todo-agent-reviewer`), `make web-install && make web-test && make web-build` works with no `web/.env.local`, and reproduces the lockfile exactly.

## Why this ticket exists

The last two Signal reviews skipped `web-test` and `web-build` because `web/node_modules` isn't installed in the reviewer clone (`vitest: command not found`). There's no make target for installing, and it isn't documented whether the build needs `VITE_CLERK_PUBLISHABLE_KEY`.

## Read first

- `web/package.json`, `web/package-lock.json`, `web/src/main.tsx` (`readPublishableKey(import.meta.env)`), `web/.env.example`, the root `Makefile` (`web-*` targets).

## Design

- **Pattern:** Reproducible build: `npm ci` from the lockfile, never `npm install`.

## Packages

None new.

## Details

**Files:** `Makefile` (changed), `web/package.json` (changed: `engines.node`), `web/.nvmrc` (new), `README` or runbook note (changed).

- `make web-install`: `cd web && npm ci`. Fails clearly when Node is older than `engines.node`. Set the minimum to the version the frontend workspace uses today (check `node -v` there; the reviewer machine has v25.9.0 and npm 11.21.0).
- `make web-check`: prints ✓/✗ for "Node version OK", "`node_modules` matches the lockfile" (`npm ls --omit=optional` exit code) and "`.env.local` present (needed only for `web-dev`)". Never prints a value.
- Confirm that `vitest run` and `tsc -b && vite build` succeed without `web/.env.local`. If the build fails without `VITE_CLERK_PUBLISHABLE_KEY`, make `readPublishableKey` fail at runtime with the existing sign-in error screen instead of at build time. Don't put a fake key in the repo.
- `make web-test` and `make web-build` print a hint to run `make web-install` when `web/node_modules` is missing, instead of `command not found`.

## Steps

1. `web-install` plus the Node engine pin.
2. `web-check` plus the missing-modules hint.
3. Prove test and build work without `.env.local` in a fresh clone.

## Tests

- Existing Vitest suite. If `readPublishableKey` changes, add `readPublishableKey_returns_null_without_key` (or extend its existing tests).

## Acceptance criteria

- [ ] In `todo-agent-reviewer` (no `web/.env.local`): `make web-install && make web-test && make web-build` all succeed
- [ ] `make web-check` is all ✓ except the `.env.local` line, which is marked "only for web-dev"
- [ ] `git status` is clean after `make web-install` (the lockfile isn't rewritten)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
cd ../todo-agent-reviewer && make web-install && make web-check && make web-test && make web-build
```

## Review guide

1. `npm ci`, not `npm install`.
2. No key, real or fake, is committed.

## Out of scope

- Running `web-dev` with a signed-in session in the reviewer workspace (needs the Clerk publishable key plus BE-116; a human step).

## Notes / log
