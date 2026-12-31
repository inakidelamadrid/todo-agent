# BE-164: Skip web builds when only the API changed

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [BE-161-stop-caching-api-answers](BE-161-stop-caching-api-answers.md), [BE-163-write-netlify-build-script](BE-163-write-netlify-build-script.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~35 lines, 1 script and a test, ~8 min

## Goal

A release that doesn't change the web app costs no Netlify build, and one that might have changed it always builds.

## Why this ticket exists

A production deploy costs 15 of the 300 monthly credits, and Netlify pauses the site when they run out. By default every release would build.

## Read first

- [Netlify: ignore builds](https://docs.netlify.com/build/configure-builds/ignore-builds/). **The exit codes are the reverse of what you expect:** `0` skips the build and `1` builds.
- **The trap:** Netlify compares with `CACHED_COMMIT_REF`, the last commit it built. Without a build cache, as on the first deploy, that equals the current commit. A plain `git diff` then finds no change and would skip the first deploy.

## Design

- **Pattern:** a predicate, "is it certain that nothing changed?". Any doubt means no.

## Packages

None. `bash` and `git`.

## Details

**`scripts/netlify-ignore.sh`** (new). It exits `0` (skip) only if **all** of these hold, and `1` (build) otherwise:

1. `CACHED_COMMIT_REF` and `COMMIT_REF` are both set, and different.
2. Both commits exist in the clone.
3. `git diff --quiet` finds no change between them in: `web/`, `.nvmrc`, `netlify.toml` and `scripts/netlify-*.sh`.

- Any `git` error counts as "build". `git` can fail with other codes than `1`, so the script always ends with its own `exit 0` or `exit 1`.
- It prints one line saying what it decided and why.

**`scripts/tests/netlify-ignore.test.sh`** (new): makes a small git repository in a temporary folder.

## Tests

- only `api/` changed → skips
- `web/`, `.nvmrc`, `netlify.toml` or a Netlify script changed → builds, one case each
- two commits, the first changing `web/` and the last only `api/` → builds
- both variables equal → builds
- a variable missing, or a commit that doesn't exist → builds
- the exit code is always `0` or `1`

## Acceptance criteria

- [x] Every case above is tested
- [x] The comment at the top explains the reversed exit codes
- [x] `make infra-test` passes, and `make release-check` still finishes within its limit
- [x] Nothing is added under `api/`
- [x] The diff stays within the review size above

## How to verify by hand

`CACHED_COMMIT_REF=$(git rev-parse HEAD) COMMIT_REF=$(git rev-parse HEAD) scripts/netlify-ignore.sh; echo $?` → `1`, build.

## Review guide

1. Is there any path to `exit 0` that isn't "certainly nothing changed"?

Should *not* be in the diff: a list of paths kept in a second place.

## Out of scope

- **A known limit:** if a build *fails*, Netlify may still count that commit as built, and a later API-only release would skip. The run book says how to force a build → [BE-167-write-netlify-run-book](BE-167-write-netlify-run-book.md).

## Notes / log

- 2026-12-30: `scripts/netlify-ignore.sh` and `scripts/tests/netlify-ignore.test.sh` written, 11 test cases in a throwaway git repository, `make infra-test` passes. Hand check passes: equal commit hashes answer build (exit 1).
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
