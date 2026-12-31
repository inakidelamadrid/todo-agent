# BE-166: Describe the Netlify site in code

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.1
- **Assigned agent / harness / model:**
- **Depends on:** [BE-163-write-netlify-build-script](BE-163-write-netlify-build-script.md), [BE-164-skip-api-only-web-builds](BE-164-skip-api-only-web-builds.md)
- **Can run in parallel with:** [BE-165-add-web-security-headers](BE-165-add-web-security-headers.md)
- **Public endpoint?** no (no endpoints)
- **Review size:** ~20 lines of settings and ~60 of test, 2 files, ~10 min

## Goal

`netlify.toml` tells Netlify how to build the site, and a test keeps addresses and secrets out of it.

## Why this ticket exists

The scripts exist after [BE-163-write-netlify-build-script](BE-163-write-netlify-build-script.md) and [BE-164-skip-api-only-web-builds](BE-164-skip-api-only-web-builds.md). This file connects them. Settings in it win over the dashboard, so the build can't be changed there by accident.

## Read first

- `render.yaml` and `scripts/tests/render-blueprint.test.sh`: the same idea for the API.
- [Netlify: file-based configuration](https://docs.netlify.com/build/configure-builds/file-based-configuration/).

## Design

- **Pattern:** declarative configuration, guarded by a test with a list of what is allowed.

## Packages

None new. `yq` reads TOML (`yq -p toml -o json`), and the infra checks already need it.

## Details

**`netlify.toml`** (new), at the repo root:

```toml
[build]
  command = "scripts/netlify-build.sh"
  publish = "web/dist"
  ignore = "scripts/netlify-ignore.sh"
```

Comments at the top say:

- The repo is public, so no address, key or user ID goes in this file. The values live in Netlify's dashboard: `API_URL` and `VITE_CLERK_PUBLISHABLE_KEY`.
- There is no `base`: Netlify looks for `.nvmrc` in the base directory, which is the repo root by default.
- The redirects and the headers are written by the build script.
- The production branch, Deploy Previews and branch deploys can only be set in the dashboard. `production`, off and off.

**`scripts/tests/netlify-site.test.sh`** (new), one line per rule, like the Render test. `make infra-test` finds it by itself.

## Tests

- the file is valid TOML
- the only section is `build`, with exactly `command`, `publish` and `ignore`
- `publish` is `web/dist`
- both scripts exist and are executable
- no `://` anywhere in the file, comments included
- `yq` missing → a failure, not a skip

Try each rule on a broken copy, as the Render test allows with its path argument.

## Acceptance criteria

- [x] Every rule above is checked, and each fails on a broken copy
- [x] `NODE_VERSION` isn't set anywhere: `.nvmrc` is the only source
- [x] `make infra-test` passes, and `make release-check` still finishes within its limit
- [x] Nothing is added under `api/`
- [x] The diff stays within the review size above

## How to verify by hand

`make infra-test`. Then add `[build.environment]` to the file: the test fails. Undo it.

## Review guide

1. `netlify.toml`: nothing that belongs in the dashboard?
2. The test: does it allow only what is listed, rather than forbid what we thought of?

Should *not* be in the diff: `[[redirects]]`, `[[headers]]` or `[context.…]`.

## Out of scope

- Creating the site → [BE-168-launch-web-app-on-netlify](../../backend/BE-168-launch-web-app-on-netlify.md).

## Notes / log

- 2026-12-30: `netlify.toml` and `scripts/tests/netlify-site.test.sh` (10 rules), `make infra-test` passes. Each rule was run against a broken copy and failed: bad TOML, an extra section (`[build.environment]`), a missing key, a wrong `publish`, a renamed command, an address in a comment, a word about node versions in a comment, and a `[context.…]` section.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
