# BE-123: Get the main workspace passing every test

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-014: Deploy the backend to Render](../../../Epics/EPIC-014-deploy-backend-render.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [BE-124-store-last-10-test-runs](BE-124-store-last-10-test-runs.md), [BE-126-decide-who-can-push](BE-126-decide-who-can-push.md), [BE-128-add-ready-database-check](../../backend/BE-128-add-ready-database-check.md), [BE-129-hide-api-docs-in-production](../../backend/BE-129-hide-api-docs-in-production.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** no code; ~20 min of human steps

## Goal

`/Users/ignacio/todo-agent` passes `make api-test`, `make web-test` and `make web-build` with no failures or errors, in under 30 seconds together.

**This is a human ticket.** It handles a password file, so an agent doesn't run it.

## Why this ticket exists

The main workspace is the only one that may release, and it must prove the tests pass first. On 2026-12-27 it could not: 210 API tests errored because `.env.db` is missing, and the web build failed because `@clerk/react` isn't installed. Everything else in the test gate needs this fixed.

## Read first

- EPIC-014 §5.3, "Setting up the main workspace".
- All clones on this machine share one Postgres, started from `todo-agent-backend`. That is why the password file is copied, not created.

## Design

- **Pattern:** none. This is setup.

## Packages

None new. `uv sync` and `npm ci` install what the lockfiles already name.

## Steps

Run everything from `/Users/ignacio/todo-agent`, and stop any API test run in the other workspaces first.

1. `git switch main && git pull`
2. `cp ../todo-agent-backend/.env.db .env.db`
3. `make db-status`: Postgres should be healthy. If it isn't running, run `make db-up` in `todo-agent-backend`.
4. `(cd api && uv sync --frozen)`
5. `(cd web && npm ci)`
6. `make api-test`, then `make web-test`, then `make web-build`
7. `time (make api-test && make web-test && make web-build)`
8. Write the three results and the total time in the log below.

## Acceptance criteria

- [x] `make api-test` finishes with no failures, errors or skipped tests
- [x] `make web-test` finishes with no failures
- [x] `make web-build` succeeds
- [x] The three together take less than 30 seconds; the measured time is in the log
- [x] `git status` doesn't list `.env.db`

## If something goes wrong

- **`InvalidPasswordError`:** `.env.db` doesn't match the running Postgres. Copy it again from `todo-agent-backend`; don't invent a new password.
- **A test needs `api/.env` or `web/.env.local`:** write the test's name in the log. That is a bug in the test, not something to fix with a settings file.
- **Over 30 seconds:** stop and decide what to do before [BE-125-run-release-check-in-30s](../../backend/BE-125-run-release-check-in-30s.md) starts.

## Out of scope

- Running the app in this workspace, which would need `api/.env` and `web/.env.local`.
- Turning on the push gate → [BE-127-block-untested-pushes](../../backend/BE-127-block-untested-pushes.md).

## Notes / log

- 2026-12-27: Ignacio did the setup steps. Claude Code then ran the three commands together in this workspace, on `main` at `dcd22b5`, to record the results:
  - `make api-test`: 628 passed, no failures, errors or skipped tests
  - `make web-test`: 248 passed in 41 files
  - `make web-build`: succeeded, with only Vite's chunk size warning
  - Total time: **20.5 seconds** (limit: 30)
- `git status` doesn't list `.env.db`.
- `web/package.json` gained an `allowScripts` entry for `fsevents@2.3.3`. npm 11 blocks install scripts that aren't approved there, and this is the approval. `fsevents` is an optional, macOS-only package. The entry is committed with this ticket so every clone shares it and the workspace is clean, which `make release-check` (BE-125) will require.
- Node is pinned to **26.15.1** (active LTS), because the workspace was on 25.9.0, which has been out of support since June 2026. `.nvmrc` selects the version for nvm, `engines` in `web/package.json` requires it, and `engine-strict=true` in `web/.npmrc` makes `npm ci` and `npm install` fail on any other version. `npm run` doesn't check it. After `npm ci` on 26.15.1, the same 628 API tests, 248 web tests and the web build pass again.
- 2026-12-27: Reviewed in the sweep up to 3c810e7 (PRs #104, #105, #108, #109).
